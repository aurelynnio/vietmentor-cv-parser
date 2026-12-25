import {
  SECTION_KEYS,
  createId,
  type CVContent,
  type CvSemanticIssue,
  type ParsedCv,
  type ParserUsed,
  type SectionKey,
  type SectionReviewFlag,
} from '@cv/contracts';
import { validateCvContentSemantics } from '@cv/contracts';
import { LlmParseError, getLlmConfig, parseCvWithLlm } from './llm-parser';
import { normalizeLlmContent } from './llm/normalize';
import { parseCvWithRules } from './fallback-rules';
import { classifyHeading, detectExplicitSections } from './sections';
import { sanitizeLlmContent } from './sanitize';

export interface ParseCvResult {
  content: CVContent;
  method: ParserUsed;
  warnings: string[];
  sectionReview: SectionReviewFlag[];
  fallbackReason?: string;
}

export const LLM_FALLBACK_WARNING =
  'AI-assisted parsing was unavailable, so the built-in rule-based parser was used. Please review the sections carefully.';
export const LLM_PARTIAL_WARNING =
  'AI-assisted parsing left some fields empty, so the built-in parser filled in details it could identify. Please review the completed fields.';
export const LLM_PAYLOAD_WARNING =
  'This CV is too long for AI-assisted parsing, so the built-in rule-based parser was used. Please review the sections carefully.';

const SECTION_LABELS: Record<Exclude<SectionKey, 'contact'>, string> = {
  summary: 'Summary',
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  additional: 'Additional sections',
};

function normalizedKey(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function uniqueText(left: string[], right: string[]): string[] {
  const seen = new Set(left.map(normalizedKey));
  return [...left, ...right.filter((value) => {
    const key = normalizedKey(value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  })];
}

function fillText(left: string, right: string): string {
  return left.trim() ? left : right;
}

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

function mergeDeterministicContent(primary: CVContent, rules: CVContent): CVContent {
  const deterministicLinks = rules.contact.links.filter((link) => link.url.trim());
  const links = mergeRecords(
    primary.contact.links,
    deterministicLinks,
    (link) => normalizedKey(link.url),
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
    experience: mergeRecords(primary.experience, rules.experience,
      (item) => normalizedKey(`${item.company} ${item.role} ${item.startDate}`),
      (a, b) => ({ ...a, company: fillText(a.company, b.company), role: fillText(a.role, b.role), location: fillText(a.location, b.location), startDate: fillText(a.startDate, b.startDate), endDate: fillText(a.endDate, b.endDate), isCurrent: a.isCurrent || b.isCurrent, highlights: uniqueText(a.highlights, b.highlights) })),
    education: mergeRecords(primary.education, rules.education,
      (item) => normalizedKey(`${item.institution} ${item.degree} ${item.startDate}`),
      (a, b) => ({ ...a, institution: fillText(a.institution, b.institution), degree: fillText(a.degree, b.degree), fieldOfStudy: fillText(a.fieldOfStudy, b.fieldOfStudy), location: fillText(a.location, b.location), startDate: fillText(a.startDate, b.startDate), endDate: fillText(a.endDate, b.endDate), isCurrent: a.isCurrent || b.isCurrent, gpa: fillText(a.gpa, b.gpa), details: uniqueText(a.details, b.details) })),
    skills: mergeRecords(primary.skills, rules.skills,
      (item) => normalizedKey(item.category),
      (a, b) => ({ ...a, items: uniqueText(a.items, b.items) })),
    projects: mergeRecords(primary.projects, rules.projects,
      (item) => normalizedKey(`${item.name} ${item.startDate}`),
      (a, b) => ({ ...a, name: fillText(a.name, b.name), role: fillText(a.role, b.role), description: fillText(a.description, b.description), url: fillText(a.url, b.url), startDate: fillText(a.startDate, b.startDate), endDate: fillText(a.endDate, b.endDate), isCurrent: a.isCurrent || b.isCurrent, technologies: uniqueText(a.technologies, b.technologies), highlights: uniqueText(a.highlights, b.highlights) })),
    additionalSections: mergeRecords(primary.additionalSections, rules.additionalSections,
      (item) => normalizedKey(item.title),
      (a, b) => ({ ...a, title: fillText(a.title, b.title), items: uniqueText(a.items, b.items) })),
  };
}

function detectExplicitAdditional(text: string): boolean {
  return text.split(/\r?\n/).some((line) => {
    const heading = classifyHeading(line);
    return heading?.kind === 'skipped' || heading?.kind === 'unknown';
  });
}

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
    const exists = section === 'contact'
      ? Boolean(content.contact.fullName || content.contact.email || content.contact.phone || content.contact.links.length)
      : section === 'summary'
        ? Boolean(content.summary.trim())
        : section === 'additional'
          ? content.additionalSections.length > 0
          : content[section].length > 0;
    const wasExplicit = section === 'additional' ? hasAdditionalHeading : explicit.has(section);
    if (wasExplicit && !exists) reasons.push('The CV has a matching heading, but no content was extracted.');
    if (!exists && section !== 'additional') {
      const label = section === 'contact' ? 'contact' : SECTION_LABELS[section];
      reasons.push(`No ${label.toLowerCase()} details were identified.`);
    }
    for (const issue of semanticWarnings.filter((item) => item.section === section)) reasons.push(issue.message);
    if (method === 'rules-fallback' && section !== 'additional') reasons.push('The rule-based fallback was used; check this section against the original CV.');
    return { section, needsReview: reasons.length > 0, reasons: [...new Set(reasons)] };
  });
}

function finish(
  content: CVContent,
  text: string,
  method: ParserUsed,
  warnings: string[],
  extraIssues: CvSemanticIssue[] = [],
): ParseCvResult {
  const semantics = validateCvContentSemantics(content, 'parse');
  const issues = [...semantics, ...extraIssues];
  const allWarnings = [...new Set([...warnings, ...issues.map((issue) => `${issue.section}: ${issue.message}`)])];
  return {
    content,
    method,
    warnings: allWarnings,
    sectionReview: createSectionReview(content, text, method, issues),
  };
}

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
      rules.content.contact.links.push({ id: createId(), label: /linkedin/i.test(url) ? 'LinkedIn' : /github/i.test(url) ? 'GitHub' : 'Website', url });
    }
  }
  const config = getLlmConfig(env);
  if (!config) return finish(rules.content, text, 'rules', []);

  let llmOutput: ParsedCv;
  try {
    llmOutput = await parseCvWithLlm(text, config, { signal });
  } catch (error) {
    const failure = error instanceof LlmParseError ? error : new LlmParseError('Groq request failed safely.', 'other');
    if (failure.code === 'cancelled') throw failure;
    const warning = failure.code === 'payload_too_large' ? LLM_PAYLOAD_WARNING : LLM_FALLBACK_WARNING;
    return {
      ...finish(rules.content, text, 'rules-fallback', [warning]),
      fallbackReason: failure.code,
    };
  }

  const parsed = normalizeLlmContent(llmOutput);
  const sanitized = sanitizeLlmContent(parsed, text, annotatedLinks);
  const content = mergeDeterministicContent(sanitized, rules.content);
  const method: ParserUsed = JSON.stringify(content) === JSON.stringify(sanitized) ? 'groq' : 'groq+rules';
  const warnings = method === 'groq+rules' ? [LLM_PARTIAL_WARNING] : [];
  const contactMismatches: CvSemanticIssue[] = [];
  if (sanitized.contact.email && rules.content.contact.email && normalizedKey(sanitized.contact.email) !== normalizedKey(rules.content.contact.email)) {
    contactMismatches.push({ section: 'contact', field: 'email', message: 'The email in the extracted contact block differs from the address found in the PDF text.', severity: 'warning' });
  }
  const modelPhone = sanitized.contact.phone.replace(/\D/g, '');
  const rulePhone = rules.content.contact.phone.replace(/\D/g, '');
  if (modelPhone && rulePhone && modelPhone !== rulePhone) {
    contactMismatches.push({ section: 'contact', field: 'phone', message: 'The phone number in the extracted contact block differs from the number found in the PDF text.', severity: 'warning' });
  }
  return finish(content, text, method, warnings, contactMismatches);
}
