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
import { classifyHeading, detectExplicitSections, normalizeKey } from './fallback/sections';
import { sanitizeLlmContent } from './fallback/sanitize';

export interface ParseCvResult {
  content: CVContent;
  method: ParserUsed;
  warnings: string[];
  sectionReview: SectionReviewFlag[];
}

export const LLM_FALLBACK_WARNING =
  'AI-assisted parsing was unavailable, so the built-in rule-based parser was used. Please review the sections carefully.';
export const LLM_PARTIAL_WARNING =
  'AI-assisted parsing left some fields empty, so the built-in parser filled in details it could identify. Please review the completed fields.';

const SECTION_LABELS: Record<Exclude<SectionKey, 'contact'>, string> = {
  summary: 'Summary',
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  additional: 'Additional sections',
};

/**
 * Bổ sung mục mới mà không lặp lại nội dung có sẵn.
 * @param left - Danh sách giữ nguyên.
 * @param right - Danh sách cần bổ sung.
 * @returns Danh sách gộp, giữ thứ tự.
 */
function uniqueText(left: string[], right: string[]): string[] {
  const seen = new Set(left.map(normalizeKey));
  return [
    ...left,
    ...right.filter((value) => {
      const key = normalizeKey(value);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
  ];
}

/**
 * Chọn giá trị bên trái nếu có nội dung, nếu không dùng giá trị bên phải.
 * @param left - Giá trị ưu tiên.
 * @param right - Giá trị dự phòng.
 * @returns Giá trị đã chọn.
 */
function fillText(left: string, right: string): string {
  return left.trim() ? left : right;
}

/**
 * Gộp các record cùng khóa giữa dữ liệu chính và dữ liệu fallback.
 * @param primary - Record từ nguồn chính.
 * @param deterministic - Record từ parser luật.
 * @param keyOf - Hàm tạo khóa.
 * @param merge - Hàm hợp nhất hai record trùng khóa.
 * @returns Danh sách record sau khi gộp.
 */
function mergeRecords<T extends { id: string }>(
  primary: T[],
  deterministic: T[],
  keyOf: (item: T) => string,
  merge: (primary: T, deterministic: T) => T,
): T[] {
  const result = [...primary];
  const index = new Map(result.map((item, itemIndex) => [keyOf(item), itemIndex]));
  for (const item of deterministic) {
    const key = keyOf(item);
    if (!key) continue;
    const matched = index.get(key);
    if (matched === undefined) {
      index.set(key, result.length);
      result.push(item);
    } else {
      result[matched] = merge(result[matched], item);
    }
  }
  return result;
}

/**
 * Bổ sung kết quả LLM bằng dữ liệu trích xuất theo quy tắc.
 * @param primary - Nội dung từ LLM.
 * @param rules - Nội dung trích xuất theo quy tắc.
 * @returns CV đã gộp, ưu tiên email và số điện thoại từ quy tắc.
 */
function mergeDeterministicContent(primary: CVContent, rules: CVContent): CVContent {
  const deterministicLinks = rules.contact.links.filter((link) => link.url.trim());
  const links = mergeRecords(
    primary.contact.links,
    deterministicLinks,
    (link) => normalizeKey(link.url),
    (fromModel, fromRules) => ({
      ...fromModel,
      label: fillText(fromRules.label, fromModel.label),
      url: fromRules.url,
    }),
  );

  return {
    ...primary,
    contact: {
      ...primary.contact,
      fullName: fillText(primary.contact.fullName, rules.contact.fullName),
      headline: fillText(primary.contact.headline, rules.contact.headline),
      email: rules.contact.email || primary.contact.email,
      phone: rules.contact.phone || primary.contact.phone,
      location: fillText(primary.contact.location, rules.contact.location),
      links,
      otherDetails: uniqueText(primary.contact.otherDetails, rules.contact.otherDetails),
    },
    summary: fillText(primary.summary, rules.summary),
    experience: mergeRecords(
      primary.experience,
      rules.experience,
      (item) => normalizeKey(`${item.company} ${item.role} ${item.startDate}`),
      (a, b) => ({
        ...a,
        company: fillText(a.company, b.company),
        role: fillText(a.role, b.role),
        location: fillText(a.location, b.location),
        startDate: fillText(a.startDate, b.startDate),
        endDate: fillText(a.endDate, b.endDate),
        isCurrent: a.isCurrent || b.isCurrent,
        highlights: uniqueText(a.highlights, b.highlights),
      }),
    ),
    education: mergeRecords(
      primary.education,
      rules.education,
      (item) => normalizeKey(`${item.institution} ${item.degree} ${item.startDate}`),
      (a, b) => ({
        ...a,
        institution: fillText(a.institution, b.institution),
        degree: fillText(a.degree, b.degree),
        fieldOfStudy: fillText(a.fieldOfStudy, b.fieldOfStudy),
        location: fillText(a.location, b.location),
        startDate: fillText(a.startDate, b.startDate),
        endDate: fillText(a.endDate, b.endDate),
        isCurrent: a.isCurrent || b.isCurrent,
        gpa: fillText(a.gpa, b.gpa),
        details: uniqueText(a.details, b.details),
      }),
    ),
    skills: mergeRecords(
      primary.skills,
      rules.skills,
      (item) => normalizeKey(item.category),
      (a, b) => ({ ...a, items: uniqueText(a.items, b.items) }),
    ),
    projects: mergeRecords(
      primary.projects,
      rules.projects,
      (item) => normalizeKey(`${item.name} ${item.startDate}`),
      (a, b) => ({
        ...a,
        name: fillText(a.name, b.name),
        role: fillText(a.role, b.role),
        description: fillText(a.description, b.description),
        url: fillText(a.url, b.url),
        startDate: fillText(a.startDate, b.startDate),
        endDate: fillText(a.endDate, b.endDate),
        isCurrent: a.isCurrent || b.isCurrent,
        technologies: uniqueText(a.technologies, b.technologies),
        highlights: uniqueText(a.highlights, b.highlights),
      }),
    ),
    additionalSections: mergeRecords(
      primary.additionalSections,
      rules.additionalSections,
      (item) => normalizeKey(item.title),
      (a, b) => ({
        ...a,
        title: fillText(a.title, b.title),
        items: uniqueText(a.items, b.items),
      }),
    ),
  };
}

/**
 * Kiểm tra CV có tiêu đề phần bổ sung hoặc tiêu đề chưa biết hay không.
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
 * Tạo cờ rà soát cho từng phần dựa trên dữ liệu và cảnh báo.
 * @param content - Nội dung CV đã parse.
 * @param text - Văn bản CV gốc.
 * @param method - Phương pháp parse đã dùng.
 * @param semanticWarnings - Cảnh báo ngữ nghĩa theo phần.
 * @returns Danh sách cờ rà soát.
 */
function createSectionReview(
  content: CVContent,
  text: string,
  method: ParserUsed,
  semanticWarnings: Array<{ section: SectionKey; message: string }>,
): SectionReviewFlag[] {
  const explicit = detectExplicitSections(text).sections;
  const hasAdditionalHeading = detectExplicitAdditional(text);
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
 * @returns Kết quả parse hoàn chỉnh.
 */
function finish(
  content: CVContent,
  text: string,
  method: ParserUsed,
  warnings: string[],
): ParseCvResult {
  const issues = validateCvContentSemantics(content, 'parse');
  const allWarnings = [
    ...new Set([...warnings, ...issues.map((issue) => `${issue.section}: ${issue.message}`)]),
  ];
  return {
    content,
    method,
    warnings: allWarnings,
    sectionReview: createSectionReview(content, text, method, issues),
  };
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
  const rules = parseCvWithRules(text, visualHeadingHints);
  for (const url of annotatedLinks) {
    if (!rules.content.contact.links.some((link) => link.url === url)) {
      rules.content.contact.links.push({
        id: createId(),
        label: /linkedin/i.test(url) ? 'LinkedIn' : /github/i.test(url) ? 'GitHub' : 'Website',
        url,
      });
    }
  }
  const config = getLlmConfig(env);
  if (!config) return finish(rules.content, text, 'rules', []);

  let llmOutput: ParsedCv;
  try {
    llmOutput = await parseCvWithLlm(text, config, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    return finish(rules.content, text, 'rules-fallback', [LLM_FALLBACK_WARNING]);
  }

  const parsed = normalizeLlmContent(llmOutput);
  const sanitized = sanitizeLlmContent(parsed, text, annotatedLinks);
  const content = mergeDeterministicContent(sanitized, rules.content);
  const method: ParserUsed =
    JSON.stringify(content) === JSON.stringify(sanitized) ? 'groq' : 'groq+rules';
  const warnings = method === 'groq+rules' ? [LLM_PARTIAL_WARNING] : [];
  return finish(content, text, method, warnings);
}
