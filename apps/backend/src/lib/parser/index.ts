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
import { sanitizeLlmContent } from './fallback/sanitize';

export interface ParseCvResult {
  content: CVContent;
  method: ParserUsed;
  warnings: string[];
  sectionReview: SectionReviewFlag[];
}

export const LLM_FALLBACK_WARNING =
  'AI-assisted parsing was unavailable, so the built-in rule-based parser was used. Please review the sections carefully.';

const SECTION_LABELS: Record<Exclude<SectionKey, 'contact'>, string> = {
  summary: 'Summary',
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  additional: 'Additional sections',
};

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
  const content = sanitizeLlmContent(parsed, text, annotatedLinks);
  return finish(content, text, 'groq', []);
}
