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
import { classifyHeading, detectExplicitSections } from './fallback/sections';
import { isContactLine } from './fallback/text';
import { sanitizeLlmContent } from './fallback/sanitize';
import { isNameInSource } from './contact-recovery';
import { linkLabelFor } from './fallback/link-label';
import { getParserTuning } from '../../config';
import { DEFAULT_PARSER_TUNING, type ParserTuning } from '../tuning';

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

/**
 * Tạo cờ rà soát cho từng phần dựa trên dữ liệu và cảnh báo.
 * @param content - Nội dung CV đã parse.
 * @param text - Văn bản CV gốc.
 * @param method - Phương pháp parse đã dùng.
 * @param semanticWarnings - Cảnh báo ngữ nghĩa theo phần.
 * @param useHeadingDetection - Có dùng heading alias cứng không; LLM path không dùng.
 * @returns Danh sách cờ rà soát.
 */
function createSectionReview(
  content: CVContent,
  text: string,
  method: ParserUsed,
  semanticWarnings: Array<{ section: SectionKey; message: string }>,
  useHeadingDetection = true,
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
 * @returns Kết quả parse hoàn chỉnh.
 */
function finish(
  content: CVContent,
  text: string,
  method: ParserUsed,
  warnings: string[],
  useHeadingDetection = true,
): ParseCvResult {
  const issues = validateCvContentSemantics(content, 'parse');
  const allWarnings = [
    ...new Set([...warnings, ...issues.map((issue) => `${issue.section}: ${issue.message}`)]),
  ];
  return {
    content,
    method,
    warnings: allWarnings,
    sectionReview: createSectionReview(content, text, method, issues, useHeadingDetection),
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
  const tuning = getParserTuning(env);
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
  try {
    llmOutput = await parseCvWithLlm(text, config, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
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

  return finish(content, text, 'groq', warnings, false);
}
