import {
  SECTION_KEYS,
  createId,
  validateCvContentSemantics,
  type CVContent,
  type ParsedCv,
  type ParserUsed,
  type SectionKey,
  type SectionReviewFlag,
} from '@cv/contracts';
import { getLlmConfig, parseCvWithLlm } from './llm/parser';
import { normalizeLlmContent } from './llm/normalize';
import { parseCvWithRules } from './fallback/parse';
import { classifyHeading, detectExplicitSections, foldText } from './fallback/sections';
import { isContactLine } from './fallback/text';
import { sanitizeLlmContent } from './fallback/sanitize';
import { isNameInSource } from './contact-recovery';
import { linkLabelFor } from './fallback/link-label';
import { DEFAULT_PARSER_TUNING, type ParserTuning } from '../tuning';
import { logEvent } from '../logging';

export interface ParseCvResult {
  content: CVContent;
  method: ParserUsed;
  warnings: string[];
  sectionReview: SectionReviewFlag[];
}

export const LLM_FALLBACK_WARNING =
  'AI-assisted parsing was unavailable, so the built-in rule-based parser was used. Please review the sections carefully.';

export const COVERAGE_WARNING =
  'Some content from the original CV may not have been extracted. Please review the sections carefully.';

export const UNGROUNDED_NAME_WARNING =
  'The extracted name could not be verified against the source text. Please review the contact details.';

export const UNGROUNDED_CONTENT_WARNING =
  'Some extracted content could not be verified against the original CV. Please review the highlighted sections carefully.';

const UNGROUNDED_SECTION_REASON =
  'Some text in this section could not be verified against the original CV.';
const EMPTY_SECTION_SET: ReadonlySet<SectionKey> = new Set();

const SECTION_LABELS: Record<Exclude<SectionKey, 'contact'>, string> = {
  summary: 'Summary',
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  additional: 'Additional sections',
};

/** Token ngắn hơn không đủ tin cậy để đếm coverage. */
const COVERAGE_MIN_TOKEN_CHARS = 4;
/** Dòng có ít token nội dung hơn ngưỡng này không đủ căn cứ để báo thiếu. */
const COVERAGE_MIN_LINE_TOKENS = 6;

/**
 * Kiểm tra CV có tiêu đề phần bổ sung hoặc tiêu đề chưa biết hay không.
 * Chỉ dùng cho rules path; LLM path không dựa vào heading cứng.
 * @param text - Văn bản CV.
 * @returns true nếu phát hiện tiêu đề bổ sung.
 */
function detectExplicitAdditional(text: string): boolean {
  return text.split(/\r?\n/).some((line) => {
    const heading = classifyHeading(line);
    return heading?.kind === 'skipped' || heading?.kind === 'unknown';
  });
}

/**
 * Tách văn bản thành các token đủ dài để đếm độ phủ nội dung.
 * @param text - Văn bản cần tách token.
 * @returns Danh sách token đã chuẩn hoá.
 */
function tokenizeForCoverage(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= COVERAGE_MIN_TOKEN_CHARS);
}

/**
 * Đếm số dòng nội dung dài mà phần lớn token không xuất hiện trong output.
 * Dùng để cảnh báo LLM có thể bỏ sót nội dung, không tự sửa dữ liệu.
 * @param sourceText - Văn bản CV gốc.
 * @param outputText - Nội dung output đã serialize.
 * @param tuning - Ngưỡng coverage lấy từ cấu hình.
 * @returns Số dòng nội dung thiếu trong output.
 */
function countMissingContentLines(
  sourceText: string,
  outputText: string,
  tuning: Readonly<ParserTuning> = DEFAULT_PARSER_TUNING,
): number {
  const outputTokens = new Set(tokenizeForCoverage(outputText));
  let missing = 0;
  for (const rawLine of sourceText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length < tuning.coverageMinLineChars) continue;
    // Heading và dòng contact không phản ánh nội dung ngữ nghĩa cần coverage.
    if (classifyHeading(line) || isContactLine(line)) continue;
    const tokens = tokenizeForCoverage(line);
    if (tokens.length < COVERAGE_MIN_LINE_TOKENS) continue;
    const present = tokens.filter((token) => outputTokens.has(token)).length;
    if (tokens.length - present > tokens.length * tuning.coverageGapRatio) missing += 1;
  }
  return missing;
}

const GROUNDING_MIN_TOKEN_CHARS = 3;

/**
 * Tách token chữ/số đã bỏ dấu để đối chiếu nội dung LLM với văn bản nguồn.
 * @param value - Văn bản cần tách token.
 * @returns Danh sách token đã chuẩn hoá.
 */
function tokenizeForGrounding(value: string): string[] {
  return foldText(value)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= GROUNDING_MIN_TOKEN_CHARS);
}

/**
 * Gom các chuỗi hiển thị của một section (trừ contact đã được sanitize riêng).
 * @param content - Nội dung CV.
 * @param section - Section cần kiểm tra.
 * @returns Các chuỗi người dùng nhìn thấy trong section.
 */
function sectionTexts(content: CVContent, section: Exclude<SectionKey, 'contact'>): string[] {
  switch (section) {
    case 'summary':
      return [content.summary];
    case 'experience':
      return content.experience.flatMap((item) => [
        item.company,
        item.role,
        item.location,
        item.startDate,
        item.endDate,
        ...item.highlights,
      ]);
    case 'education':
      return content.education.flatMap((item) => [
        item.institution,
        item.degree,
        item.fieldOfStudy,
        item.location,
        item.startDate,
        item.endDate,
        item.gpa,
        ...item.details,
      ]);
    case 'skills':
      return content.skills.flatMap((group) => [
        ...(group.category && group.category !== 'General' ? [group.category] : []),
        ...group.items,
      ]);
    case 'projects':
      return content.projects.flatMap((item) => [
        item.name,
        item.role,
        item.description,
        item.url,
        item.startDate,
        item.endDate,
        ...item.technologies,
        ...item.highlights,
      ]);
    case 'additional':
      return content.additionalSections.flatMap((item) => [item.title, ...item.items]);
  }
}

/**
 * Tìm các section không-contact có token không xuất hiện trong văn bản CV gốc.
 * Đây là kiểm tra cảnh báo thận trọng, không sửa hay trộn dữ liệu rules vào output LLM.
 * @param content - Nội dung LLM đã chuẩn hoá và sanitize.
 * @param sourceText - Văn bản CV gốc.
 * @returns Tập section cần người dùng rà soát.
 */
function findUngroundedSections(
  content: CVContent,
  sourceText: string,
): Set<SectionKey> {
  const sourceTokens = new Set(tokenizeForGrounding(sourceText));
  const sourceCompact = foldText(sourceText).replace(/[^\p{L}\p{N}]+/gu, '');
  const ungrounded = new Set<SectionKey>();

  for (const section of SECTION_KEYS) {
    if (section === 'contact') continue;
    const tokens = sectionTexts(content, section).flatMap(tokenizeForGrounding);
    const hasUnknownToken = tokens.some(
      (token) => !sourceTokens.has(token) && !sourceCompact.includes(token),
    );
    if (hasUnknownToken) ungrounded.add(section);
  }
  return ungrounded;
}

/**
 * Phân loại lỗi LLM thành mã an toàn để log, không log message/body/nội dung.
 * @param error - Lỗi do provider hoặc parser ném ra.
 * @returns Mã lý do ngắn.
 */
function classifyLlmFailure(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (message === 'Groq request timed out.') return 'timeout';
  if (message === 'Groq request was cancelled.') return 'cancelled';
  if (message === 'Could not connect to Groq.') return 'network';
  if (message === 'Groq returned invalid JSON.') return 'invalid_json';
  if (message === 'Groq output failed CV schema validation.') return 'schema_validation';
  if (message === 'Groq returned an unreadable response.') return 'unreadable_response';
  if (message === 'Groq returned an unexpected response shape.') return 'unexpected_response_shape';
  if (message === 'Groq returned an empty response.') return 'empty_response';
  const httpMatch = /^Groq request failed \(HTTP (\d{3})\)\.$/.exec(message);
  if (httpMatch) return `http_${httpMatch[1]}`;
  return 'unknown';
}

/**
 * Tạo cờ rà soát cho từng phần dựa trên dữ liệu và cảnh báo.
 * @param content - Nội dung CV đã parse.
 * @param text - Văn bản CV gốc.
 * @param method - Phương pháp parse đã dùng.
 * @param semanticWarnings - Cảnh báo ngữ nghĩa theo phần.
 * @param useHeadingDetection - Có dùng heading alias cứng không; LLM path không dùng.
 * @param ungroundedSections - Các section có nội dung LLM không đối chiếu được nguồn.
 * @returns Danh sách cờ rà soát.
 */
function createSectionReview(
  content: CVContent,
  text: string,
  method: ParserUsed,
  semanticWarnings: Array<{ section: SectionKey; message: string }>,
  useHeadingDetection = true,
  ungroundedSections: ReadonlySet<SectionKey> = EMPTY_SECTION_SET,
): SectionReviewFlag[] {
  const explicit = useHeadingDetection
    ? detectExplicitSections(text).sections
    : new Set<SectionKey>();
  const hasAdditionalHeading = useHeadingDetection && detectExplicitAdditional(text);
  return SECTION_KEYS.map((section) => {
    const reasons: string[] = [];
    const contact = content.contact;
    const exists =
      section === 'contact'
        ? Boolean(
            contact.fullName.trim() ||
            contact.headline.trim() ||
            contact.email.trim() ||
            contact.phone.trim() ||
            contact.location.trim() ||
            contact.links.length ||
            contact.otherDetails.length,
          )
        : section === 'summary'
          ? Boolean(content.summary.trim())
          : section === 'additional'
            ? content.additionalSections.length > 0
            : content[section].length > 0;
    const wasExplicit = section === 'additional' ? hasAdditionalHeading : explicit.has(section);
    if (wasExplicit && !exists) {
      reasons.push('The CV has a matching heading, but no content was extracted.');
    }
    if (!exists && section !== 'additional') {
      const label = section === 'contact' ? 'contact' : SECTION_LABELS[section];
      reasons.push(`No ${label.toLowerCase()} details were identified.`);
    }
    for (const issue of semanticWarnings.filter((item) => item.section === section)) {
      reasons.push(issue.message);
    }
    if (ungroundedSections.has(section)) {
      reasons.push(UNGROUNDED_SECTION_REASON);
    }
    if (method === 'rules-fallback' && section !== 'additional') {
      reasons.push('The rule-based fallback was used; check this section against the original CV.');
    }
    return { section, needsReview: reasons.length > 0, reasons: [...new Set(reasons)] };
  });
}

/**
 * Hoàn tất kết quả parse bằng kiểm tra ngữ nghĩa và cảnh báo.
 * @param content - Nội dung CV.
 * @param text - Văn bản nguồn.
 * @param method - Phương pháp parse.
 * @param warnings - Cảnh báo ban đầu.
 * @param useHeadingDetection - Có dùng heading alias cứng cho review flags không.
 * @param ungroundedSections - Các section có nội dung LLM không đối chiếu được nguồn.
 * @returns Kết quả parse hoàn chỉnh.
 */
function finish(
  content: CVContent,
  text: string,
  method: ParserUsed,
  warnings: string[],
  useHeadingDetection = true,
  ungroundedSections: ReadonlySet<SectionKey> = EMPTY_SECTION_SET,
): ParseCvResult {
  const issues = validateCvContentSemantics(content, 'parse');
  const allWarnings = [
    ...new Set([...warnings, ...issues.map((issue) => `${issue.section}: ${issue.message}`)]),
  ];
  return {
    content,
    method,
    warnings: allWarnings,
    sectionReview: createSectionReview(
      content,
      text,
      method,
      issues,
      useHeadingDetection,
      ungroundedSections,
    ),
  };
}

/**
 * Tạo kết quả rules kèm các link annotation PDF.
 * @param text - Văn bản CV.
 * @param visualHeadingHints - Gợi ý tiêu đề từ bố cục.
 * @param annotatedLinks - Link từ chú thích PDF.
 * @returns Nội dung CV theo rules parser.
 */
function buildRulesContent(
  text: string,
  visualHeadingHints: string[],
  annotatedLinks: string[],
  tuning: Readonly<ParserTuning> = DEFAULT_PARSER_TUNING,
): CVContent {
  const rules = parseCvWithRules(text, visualHeadingHints, tuning);
  for (const url of annotatedLinks) {
    if (!rules.content.contact.links.some((link) => link.url === url)) {
      rules.content.contact.links.push({ id: createId(), label: linkLabelFor(url), url });
    }
  }
  return rules.content;
}

/**
 * Phân tích văn bản CV bằng LLM hoặc parser luật khi LLM không khả dụng.
 * @param text - Văn bản CV.
 * @param env - Biến môi trường dùng để lấy cấu hình LLM.
 * @param annotatedLinks - Các liên kết đã nhận diện từ tài liệu.
 * @param visualHeadingHints - Gợi ý tiêu đề từ bố cục trực quan.
 * @param signal - Signal hủy request tùy chọn.
 * @returns Kết quả CV, phương pháp parse và cờ rà soát.
 */
export async function parseCvText(
  text: string,
  env: Record<string, string | undefined> = process.env,
  annotatedLinks: string[] = [],
  visualHeadingHints: string[] = [],
  signal?: AbortSignal,
): Promise<ParseCvResult> {
  const tuning = DEFAULT_PARSER_TUNING;
  const config = getLlmConfig(env);

  // Rules parser chỉ chạy khi không có LLM hoặc LLM thất bại (fallback).
  if (!config) {
    return finish(
      buildRulesContent(text, visualHeadingHints, annotatedLinks, tuning),
      text,
      'rules',
      [],
    );
  }

  let llmOutput: ParsedCv;
  const llmStartedAt = Date.now();
  try {
    llmOutput = await parseCvWithLlm(text, config, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    logEvent('warn', 'parse.llm_fallback', {
      reason: classifyLlmFailure(error),
      durationMs: Date.now() - llmStartedAt,
    });
    return finish(
      buildRulesContent(text, visualHeadingHints, annotatedLinks, tuning),
      text,
      'rules-fallback',
      [LLM_FALLBACK_WARNING],
    );
  }

  const parsed = normalizeLlmContent(llmOutput);
  const warnings: string[] = [];
  // Tên LLM trả về phải đối chiếu được với nguồn; nếu không, cảnh báo để người
  // dùng rà soát (sanitize sẽ thay bằng ứng viên grounded hoặc để rỗng).
  if (parsed.contact.fullName.trim() && !isNameInSource(parsed.contact.fullName, text)) {
    warnings.push(UNGROUNDED_NAME_WARNING);
  }
  const content = sanitizeLlmContent(parsed, text, annotatedLinks, tuning);
  const missingLines = countMissingContentLines(text, JSON.stringify(content), tuning);
  if (missingLines > 0) {
    warnings.push(COVERAGE_WARNING);
  }
  const ungroundedSections = findUngroundedSections(content, text);
  if (ungroundedSections.size > 0) {
    warnings.push(UNGROUNDED_CONTENT_WARNING);
  }

  return finish(content, text, 'groq', warnings, false, ungroundedSections);
}
