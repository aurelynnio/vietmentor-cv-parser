import type { SectionKey } from '@cv/contracts';

export type HeadingClassification =
  | { kind: 'section'; section: SectionKey }
  | { kind: 'skipped'; title: string }
  | { kind: 'unknown'; title: string; visualCue?: true };

const SECTION_ALIASES: Record<SectionKey, string[]> = {
  additional: [],
  contact: [
    'contact',
    'contact details',
    'contact information',
    'personal details',
    'personal information',
    'thong tin',
    'thong tin ca nhan',
    'thong tin lien he',
    'thong tin chung',
  ],
  summary: [
    'summary',
    'professional summary',
    'career summary',
    'profile',
    'professional profile',
    'objective',
    'career objective',
    'about',
    'about me',
    'muc tieu',
    'muc tieu nghe nghiep',
    'tom tat',
    'tom tat ban than',
    'tom tat ho so',
    'gioi thieu',
    'gioi thieu ban than',
    'nguyen vong',
  ],
  experience: [
    'experience',
    'work experience',
    'professional experience',
    'relevant experience',
    'clinical experience',
    'leadership experience',
    'additional experience',
    'involvement experience',
    'customer service experience',
    'engineering project experience',
    'research experience',
    'teaching experience',
    'other experience',
    'policy experience',
    'kinh nghiem',
    'kinh nghiem lam viec',
    'kinh nghiem chuyen mon',
    'qua trinh lam viec',
    'thuc tap',
  ],
  education: [
    'education',
    'education and training',
    'education training',
    'academic background',
    'hoc van',
    'trinh do hoc van',
    'qua trinh hoc tap',
  ],
  skills: [
    'skills',
    'technical skills',
    'skills and interests',
    'skills interests',
    'skills or laboratory skills',
    'laboratory skills',
    'computer skills',
    'professional skills',
    'key skills',
    'ky nang',
    'ky nang chuyen mon',
    'ky nang mem',
    'ky nang khac',
    'cac ky nang',
    'ky nang tin hoc',
  ],
  projects: [
    'projects',
    'project',
    'project experience',
    'personal projects',
    'selected projects',
    'technical projects',
    'open source projects',
    'academic projects',
    'du an',
    'du an ca nhan',
    'du an tham gia',
    'du an da thuc hien',
    'du an tieu bieu',
  ],
};

const SECTION_ALIAS_MAP = new Map<string, SectionKey>();
const SECTION_ALIAS_NOSPACE_MAP = new Map<string, SectionKey>();
for (const [section, aliases] of Object.entries(SECTION_ALIASES) as Array<
  [SectionKey, string[]]
>) {
  for (const alias of aliases) {
    const key = normalizeKey(alias);
    SECTION_ALIAS_MAP.set(key, section);
    SECTION_ALIAS_NOSPACE_MAP.set(key.replace(/\s+/g, ''), section);
  }
}

// Sections that are intentionally outside the six-section CV schema.
const SKIPPED_HEADINGS = new Set([
  'awards',
  'honors',
  'honours',
  'khen thuong',
  'giai thuong',
  'certifications',
  'certification',
  'certificates',
  'chung chi',
  'publications',
  'presentations',
  'references',
  'nguoi tham chieu',
  'tham chieu',
  'activities',
  'hoat dong',
  'volunteer',
  'volunteering',
  'languages',
  'ngoai ngu',
  'interests',
  'hobbies',
  'so thich',
  'achievements',
  'training',
  'courses',
  'relevant coursework',
]);

const SKIPPED_KEYWORDS: RegExp[] = [
  /\b(awards?|honors?|honours?|scholarships?)\b/,
  /\b(certifications?|certificates?|licenses?)\b/,
  /\b(publications?|presentations?)\b/,
  /\b(references?)\b/,
  /\b(activities|volunteer(?:ing)?|involvement)\b/,
  /\b(languages?|interests?|hobbies)\b/,
  /\b(coursework|courses|training)\b/,
  /\b(chung chi|chung nhan|ngoai ngu|giai thuong|khen thuong|thanh tich|hoat dong|tinh nguyen|so thich|nguoi tham chieu|tham chieu|khoa hoc)\b/,
];

export function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

export function normalizeKey(value: string): string {
  return foldText(collapseSpacedLetters(value))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Joins headings whose letters were spaced out for visual styling
 * (for example "G I Ớ I T H I Ệ U" -> "GIỚI THIỆU").
 */
export function collapseSpacedLetters(value: string): string {
  return value.replace(
    /(?<![\p{L}\p{N}])(?:\p{L}\s+){2,}\p{L}(?![\p{L}\p{N}])/gu,
    (match) => match.replace(/\s+/g, ''),
  );
}

function stripHeadingHints(line: string): string {
  return line
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s[-–—]\s*optional\b.*$/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isHeadingLike(line: string): boolean {
  const stripped = collapseSpacedLetters(stripHeadingHints(line));
  if (!stripped || stripped.length > 64) return false;
  if (stripped.split(/\s+/).length > 9) return false;
  if (/[.!?]$/.test(stripped)) return false;
  if (/@|https?:\/\/|www\.|\d{3,}/i.test(stripped)) return false;
  if (/^[\p{Lu}\s&/()\-–—,:0-9]+$/u.test(stripped) && /\p{L}/u.test(stripped)) {
    return true;
  }
  // Title-case headings such as "Kinh nghiệm làm việc" are short lines with
  // no sentence punctuation, handled by the exact alias table.
  return stripped.split(/\s+/).length <= 6;
}

/**
 * Classifies a single line as a known CV section, a skipped section, an
 * unknown uppercase block, or ordinary content (null).
 */
export function classifyHeading(rawLine: string, hasVisualHeadingCue = false): HeadingClassification | null {
  const trimmed = rawLine
    .trim()
    .replace(/^[•▪◦●○‣⁃➢➣➤→*·+\-–—]\s*/, '')
    .replace(/[:：]\s*$/, '')
    .trim();
  if (!trimmed) return null;
  if (!isHeadingLike(trimmed)) return null;

  const stripped = collapseSpacedLetters(stripHeadingHints(trimmed));
  const key = normalizeKey(stripped);
  if (!key || key.length > 60) return null;

  const exact =
    SECTION_ALIAS_MAP.get(key) ??
    SECTION_ALIAS_NOSPACE_MAP.get(key.replace(/\s+/g, ''));
  if (exact) return { kind: 'section', section: exact };

  const skippedKey = SKIPPED_HEADINGS.has(key.replace(/\s+/g, ''))
    ? stripped
    : SKIPPED_HEADINGS.has(key)
      ? stripped
      : null;
  if (skippedKey) {
    return { kind: 'skipped', title: stripped };
  }

  const uppercaseLike =
    /^[\p{Lu}\s&/()\-–—,:0-9]+$/u.test(stripped) && /\p{L}/u.test(stripped);

  if (uppercaseLike) {
    for (const pattern of SKIPPED_KEYWORDS) {
      if (pattern.test(key)) return { kind: 'skipped', title: stripped };
    }

    if (/\b(summary|objective|profile)\b/.test(key)) {
      return { kind: 'section', section: 'summary' };
    }
    if (/\bskills?\b/.test(key)) {
      return { kind: 'section', section: 'skills' };
    }
    if (/\beducation\b/.test(key)) {
      return { kind: 'section', section: 'education' };
    }
    if (/\bexperience\b/.test(key) || /\bexperiences\b/.test(key)) {
      return { kind: 'section', section: 'experience' };
    }
    if (/\bprojects?\b/.test(key)) {
      return { kind: 'section', section: 'projects' };
    }
    if (/\b(contact|personal information)\b/.test(key)) {
      return { kind: 'section', section: 'contact' };
    }
    if (/\bkinh nghiem\b/.test(key)) return { kind: 'section', section: 'experience' };
    if (/\bky nang\b/.test(key)) return { kind: 'section', section: 'skills' };
    if (/\bhoc van\b/.test(key)) return { kind: 'section', section: 'education' };
    if (/\bdu an\b/.test(key)) return { kind: 'section', section: 'projects' };
    if (/\b(muc tieu|tom tat|gioi thieu|nguyen vong)\b/.test(key)) {
      return { kind: 'section', section: 'summary' };
    }
    if (/\bthong tin\b/.test(key)) return { kind: 'section', section: 'contact' };

    // Very short uppercase tokens (CSS, PHP, SQL, AWS...) are usually skill
    // items or acronyms, not section headings.
    if (stripped.replace(/[^\p{L}]/gu, '').length <= 3) return null;

    return { kind: 'unknown', title: stripped };
  }

  return hasVisualHeadingCue ? { kind: 'unknown', title: stripped, visualCue: true } : null;
}

export function looksLikePersonName(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 2 || trimmed.length > 60) return false;
  if (/[@|•/\d:]/.test(trimmed)) return false;
  const words = trimmed.split(/\s+/);
  if (words.length < 1 || words.length > 6) return false;
  return /^[\p{L}\p{M}.'’()-]+(?:\s+[\p{L}\p{M}.'’()-]+)*$/u.test(trimmed);
}

export interface ExplicitSectionInfo {
  sections: Set<SectionKey>;
  headings: Array<{ section: SectionKey; title: string }>;
}

export function detectExplicitSections(text: string): ExplicitSectionInfo {
  const sections = new Set<SectionKey>();
  const headings: Array<{ section: SectionKey; title: string }> = [];
  for (const raw of text.normalize('NFC').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    if (!line) continue;
    const classification = classifyHeading(line);
    if (classification?.kind === 'section') {
      if (!sections.has(classification.section)) {
        sections.add(classification.section);
        headings.push({ section: classification.section, title: line });
      }
    }
  }
  return { sections, headings };
}

function compactText(value: string): string {
  return normalizeKey(value).replace(/[^\p{L}\p{N}]/gu, '');
}

export interface ContactZone {
  text: string;
  compact: string;
  lines: string[];
}

/**
 * Collects the header/contact area of a CV: the first 30 non-empty lines plus
 * any content under an explicit Contact section. LLM contact fields are later
 * checked against this zone so URLs from project/experience bodies do not leak
 * into website/linkedin/github or otherDetails.
 */
export function extractContactZone(text: string): ContactZone {
  const lines = text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[\u200B-\u200D\uFEFF]/g, '').trim())
    .filter(Boolean);

  const zoneLines: string[] = [];
  let seenNonEmpty = 0;
  let inContactSection = false;
  let insideOtherSection = false;

  const looksLikeContactDetail = (line: string): boolean => {
    if (line.length > 90) return false;
    if (/^[•▪◦●○‣⁃➢➣➤→*·+\-–—]\s*/.test(line)) return false;
    if (/@|https?:\/\/|www\.|linkedin|github/i.test(line)) return true;
    if (line.replace(/\D/g, '').length >= 7) return true;
    return /^(?:phone|mobile|tel|address|location|date of birth|zalo|skype|telegram|điện thoại|địa chỉ|ngày sinh)\b/i.test(
      line,
    );
  };

  for (const line of lines) {
    const lineIndex = seenNonEmpty;
    seenNonEmpty += 1;

    const classification = classifyHeading(line);
    if (classification) {
      if (classification.kind === 'section' && classification.section === 'contact') {
        inContactSection = true;
        insideOtherSection = false;
      } else {
        inContactSection = false;
        insideOtherSection = true;
      }
      continue;
    }

    if (inContactSection) {
      zoneLines.push(line);
      continue;
    }

    // Header lines before the first section heading always belong to the
    // contact zone. For multi-column PDFs whose text order is jumbled, also
    // keep a few clearly contact-like lines near the top of the document.
    if (!insideOtherSection || (lineIndex < 12 && looksLikeContactDetail(line))) {
      zoneLines.push(line);
    }
  }

  const zoneText = zoneLines.join('\n');
  return { text: zoneText, compact: compactText(zoneText), lines: zoneLines };
}

export { compactText };

const REFERENCE_HEADING_KEYS = new Set([
  'references',
  'reference',
  'nguoi tham chieu',
  'tham chieu',
]);

function countEmailsOutsideReferences(text: string): number {
  const lines = text.normalize('NFC').replace(/\r\n?/g, '\n').split('\n');
  let cutoff = lines.length;
  for (let index = 0; index < lines.length; index += 1) {
    const classification = classifyHeading(lines[index]);
    if (
      classification?.kind === 'skipped' &&
      REFERENCE_HEADING_KEYS.has(normalizeKey(classification.title))
    ) {
      cutoff = index;
      break;
    }
  }

  const emails = new Set<string>();
  for (const line of lines.slice(0, cutoff)) {
    for (const email of line.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g) ?? []) {
      emails.add(email.toLowerCase());
    }
  }
  return emails.size;
}

function countRepeatedHeadings(text: string): { experience: number; education: number } {
  let experience = 0;
  let education = 0;
  for (const raw of text.normalize('NFC').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    if (!line) continue;
    const classification = classifyHeading(line);
    if (classification?.kind !== 'section') continue;
    if (classification.section === 'experience') experience += 1;
    if (classification.section === 'education') education += 1;
  }
  return { experience, education };
}

/**
 * Detects documents that bundle several CVs (for example a 30-page sample
 * pack). Those cannot be parsed reliably as a single CV.
 */
export function isLikelyMultiCvDocument(text: string): boolean {
  if (text.length <= 12000) return false;

  const { experience, education } = countRepeatedHeadings(text);
  if (experience >= 3 && education >= 2) return true;

  // Referee emails under a References heading are common in a single CV, so
  // only emails outside that section count as separate contact blocks.
  return countEmailsOutsideReferences(text) >= 3;
}

/**
 * Finds the most likely person-name line near the top of the CV. Used when the
 * LLM or the rules parser picks an address, slogan, or header line instead.
 */
export function findLikelyPersonName(text: string): string {
  const lines = text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[\u200B-\u200D\uFEFF]/g, '').trim())
    .filter(Boolean)
    .slice(0, 45);

  const roleKeywords =
    /\b(developer|engineer|manager|designer|specialist|intern|analyst|consultant|director|teacher|nurse|marketing|sales|fullstack|full-stack|software|frontend|backend|student|university|college|academy|school|polytechnic|company|corporation|technologies|solutions|ltd|llc|inc|group|bank|hospital|center|centre|curriculum|vitae|resume|summary|experience|education|skills|projects|home|about|product|menu|contact|associate|assistant|coordinator|representative|technician|administrator|officer)\b/i;

  const titleCaseWord = /^[\p{Lu}][\p{L}\p{M}'’.-]*$/u;

  const placeholderNamePattern =
    /^(?:full name|name|your name|first name last name|ho va ten|ho ten|phone(?: number)?|email(?: address)?|address|location|city,? state.*|linkedin|github|website|portfolio|professional email address|postal address)$/i;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.length > 50) continue;
    if (placeholderNamePattern.test(line.trim())) continue;
    if (/[@|•\d/:]/.test(line)) continue;
    const classification = classifyHeading(line);
    if (classification && classification.kind !== 'unknown') continue;
    const words = line.split(/\s+/);
    if (words.length < 2 || words.length > 6) continue;
    if (!looksLikePersonName(line)) continue;
    if (roleKeywords.test(foldText(line))) continue;

    const uppercase = line === line.toUpperCase() && /\p{L}/u.test(line);
    const titleCase = words.every((word) =>
      titleCaseWord.test(word.replace(/^[('"]+|[)'",]+$/g, '')),
    );
    if (uppercase && words.length <= 5) return line;
    if (titleCase && index < 6) return line;
  }

  return '';
}
