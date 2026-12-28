import type { SectionKey } from '@cv/contracts';
import { DEFAULT_PARSER_TUNING, type ParserTuning } from '../../tuning';
import { normalizeLines } from './text-normalize';
import { isPlaceholderValue } from './placeholders';
import { collapseSpacedLetters, foldText, normalizeKey } from './text-utils';

export { collapseSpacedLetters, foldText, normalizeKey };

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
for (const [section, aliases] of Object.entries(SECTION_ALIASES) as Array<[SectionKey, string[]]>) {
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
  'reference',
  'referees',
  'referee',
  'referrals',
  'referral',
  'nguoi tham chieu',
  'tham chieu',
  'nguoi gioi thieu',
  'nguoi tham khao',
  'tham khao',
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
  /\b(references?|referees?|referrals?)\b/,
  /\b(activities|volunteer(?:ing)?|involvement)\b/,
  /\b(languages?|interests?|hobbies)\b/,
  /\b(coursework|courses|training)\b/,
  /\b(chung chi|chung nhan|ngoai ngu|giai thuong|khen thuong|thanh tich|hoat dong|tinh nguyen|so thich|nguoi tham chieu|tham chieu|nguoi gioi thieu|nguoi tham khao|tham khao|khoa hoc)\b/,
];

const SECTION_KEYWORD_RULES: Array<[RegExp, SectionKey]> = [
  [/\b(summary|objective|profile)\b/, 'summary'],
  [/\bskills?\b/, 'skills'],
  [/\beducation\b/, 'education'],
  [/\bexperiences?\b/, 'experience'],
  [/\bprojects?\b/, 'projects'],
  [/\b(contact|personal information)\b/, 'contact'],
  [/\bkinh nghiem\b/, 'experience'],
  [/\bky nang\b/, 'skills'],
  [/\bhoc van\b/, 'education'],
  [/\bdu an\b/, 'projects'],
  [/\b(muc tieu|tom tat|gioi thieu|nguyen vong)\b/, 'summary'],
  [/\bthong tin\b/, 'contact'],
];

export const ROLE_KEYWORD_PATTERN =
  /\b(developer|engineer|manager|designer|specialist|intern|analyst|consultant|director|teacher|nurse|marketing|sales|fullstack|full-stack|software|frontend|backend|student|university|college|academy|school|polytechnic|company|corporation|technologies|solutions|ltd|llc|inc|group|bank|hospital|center|centre|curriculum|vitae|resume|summary|experience|education|skills|projects|home|about|product|menu|contact|associate|assistant|coordinator|representative|technician|administrator|officer)\b|(?:kỹ sư|ky su|phần mềm|phan mem|lập trình|lap trinh|chuyên viên|chuyen vien|sinh viên|sinh vien|giảng viên|giang vien|quản lý|quan ly|thực tập|thuc tap|học viên|hoc vien|nhân viên|nhan vien|trưởng phòng|truong phong)/i;

/**
 * Loại bỏ ghi chú và hậu tố không thuộc tiêu đề.
 * @param line - Dòng tiêu đề thô.
 * @returns Dòng đã làm sạch.
 */
function stripHeadingHints(line: string): string {
  return line
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s[-–—]\s*optional\b.*$/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Kiểm tra dòng có hình thức giống tiêu đề CV hay không.
 * @param line - Dòng cần kiểm tra.
 * @returns true nếu dòng có dạng tiêu đề.
 */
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
 * Phân loại dòng thành section đã biết, section bỏ qua, section lạ hoặc nội dung thường.
 * @param rawLine - Dòng văn bản gốc.
 * @param hasVisualHeadingCue - Cho biết bố cục có gợi ý đây là tiêu đề.
 * @returns Phân loại tiêu đề hoặc null.
 */
export function classifyHeading(
  rawLine: string,
  hasVisualHeadingCue = false,
): HeadingClassification | null {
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
    SECTION_ALIAS_MAP.get(key) ?? SECTION_ALIAS_NOSPACE_MAP.get(key.replace(/\s+/g, ''));
  if (exact) return { kind: 'section', section: exact };

  if (SKIPPED_HEADINGS.has(key.replace(/\s+/g, '')) || SKIPPED_HEADINGS.has(key)) {
    return { kind: 'skipped', title: stripped };
  }

  const uppercaseLike = /^[\p{Lu}\s&/()\-–—,:0-9]+$/u.test(stripped) && /\p{L}/u.test(stripped);

  if (uppercaseLike) {
    for (const pattern of SKIPPED_KEYWORDS) {
      if (pattern.test(key)) return { kind: 'skipped', title: stripped };
    }

    for (const [pattern, section] of SECTION_KEYWORD_RULES) {
      if (pattern.test(key)) return { kind: 'section', section };
    }

    // Very short uppercase tokens (CSS, PHP, SQL, AWS...) are usually skill
    // items or acronyms, not section headings.
    if (stripped.replace(/[^\p{L}]/gu, '').length <= 3) return null;

    return { kind: 'unknown', title: stripped };
  }

  return hasVisualHeadingCue ? { kind: 'unknown', title: stripped, visualCue: true } : null;
}

/**
 * Kiểm tra chuỗi có hình dạng tên người hợp lý hay không.
 * @param value - Chuỗi cần kiểm tra.
 * @returns true nếu phù hợp mẫu tên người.
 */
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

/**
 * Quét văn bản để tìm các tiêu đề section rõ ràng.
 * @param text - Văn bản CV.
 * @returns Tập section và danh sách tiêu đề đã phát hiện.
 */
export function detectExplicitSections(text: string): ExplicitSectionInfo {
  const sections = new Set<SectionKey>();
  const headings: Array<{ section: SectionKey; title: string }> = [];
  for (const line of normalizeLines(text)) {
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

/**
 * Rút gọn văn bản thành chuỗi khóa không dấu để kiểm tra chứa.
 * @param value - Văn bản cần rút gọn.
 * @returns Chuỗi khóa liên tục.
 */
function compactText(value: string): string {
  return normalizeKey(value).replace(/[^\p{L}\p{N}]/gu, '');
}

export interface ContactZone {
  text: string;
  compact: string;
  lines: string[];
}

/**
 * Xác định vùng chứa dữ liệu liên hệ để đối chiếu kết quả trích xuất.
 * @param text - Văn bản CV gốc.
 * @returns Các dòng liên hệ, văn bản ghép và khóa rút gọn.
 */
export function extractContactZone(text: string): ContactZone {
  const lines = normalizeLines(text);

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

const CREDENTIAL_SEGMENT_PATTERN =
  /^(?:(?:[A-Z]\.){2,}[A-Z]*\.?|ph\.?d|mba|bsc|msc|ba|ma|cfa|cpa|pmp|md|rn|eit|pe)$/i;

/**
 * Tách tên khỏi hậu tố chứng chỉ sau dấu phẩy (ví dụ "Erica Engineer, E.I.T.").
 * @param line - Dòng văn bản gốc.
 * @returns Phần tên đã tách hoặc nguyên dòng.
 */
function nameSegmentFromLine(line: string): string {
  const [head, ...rest] = line.split(',');
  if (rest.length > 0 && CREDENTIAL_SEGMENT_PATTERN.test(rest[0].trim())) return head.trim();
  return line.trim();
}

/**
 * Kiểm tra một dòng có nằm trong vài dòng đầu tài liệu hay không.
 * @param line - Dòng cần kiểm tra.
 * @param text - Văn bản CV gốc.
 * @param tuning - Ngưỡng dò tên lấy từ cấu hình.
 * @returns true nếu dòng nằm trong những dòng đầu được phép là tên.
 */
function isEarlyNameLine(line: string, text: string, tuning: Readonly<ParserTuning>): boolean {
  const lines = normalizeLines(text);
  const key = normalizeKey(line);
  const index = lines.findIndex((entry) => normalizeKey(entry) === key);
  return index >= 0 && index < tuning.earlyNameLines;
}

/**
 * Tìm ứng viên tên người từ một dòng văn bản.
 * Loại heading đã biết, placeholder, role keyword và dòng không giống tên.
 * @param rawLine - Dòng văn bản gốc.
 * @param text - Văn bản CV gốc (dùng để kiểm tra vị trí).
 * @param tuning - Ngưỡng dò tên lấy từ cấu hình.
 * @returns Tên đã tinh chỉnh hoặc null.
 */
export function nameCandidateFromLine(
  rawLine: string,
  text: string,
  tuning: Readonly<ParserTuning> = DEFAULT_PARSER_TUNING,
): string | null {
  const line = nameSegmentFromLine(rawLine);
  if (!line || line.length > 60) return null;
  if (!looksLikePersonName(line)) return null;
  const words = line.split(/\s+/);
  if (words.length < 2 || words.length > 6) return null;
  const foldedWords = foldText(line).split(/\s+/);
  const roleCount = foldedWords.filter((word) => ROLE_KEYWORD_PATTERN.test(word)).length;
  // Chức danh chỉ được phép xuất hiện tối đa một lần và không phải từ đầu;
  // nếu không, các dòng như "Senior Software Engineer" sẽ bị nhận nhầm là tên.
  if (roleCount >= 2 || ROLE_KEYWORD_PATTERN.test(foldedWords[0] ?? '')) return null;
  const classification = classifyHeading(line);
  if (classification) {
    // Heading đã biết không bao giờ là tên. Dòng ASCII thuần thường là tiêu đề
    // section tiếng Anh; chỉ dòng có ký tự ngoài ASCII (tên tiếng Việt) hoặc
    // nằm ở vài dòng đầu tài liệu mới được phép là dòng heading unknown.
    if (classification.kind !== 'unknown') return null;
    const hasNonAscii = /[^\p{ASCII}]/u.test(line);
    if (!hasNonAscii && !isEarlyNameLine(line, text, tuning)) return null;
  }
  return line;
}

/**
 * Kiểm tra chuỗi có trùng một dòng tiêu đề trong văn bản gốc hay không.
 * Tiêu đề unknown chỉ coi là tiêu đề khi nằm ngoài vài dòng đầu tài liệu.
 * @param name - Tên cần kiểm tra.
 * @param text - Văn bản CV gốc.
 * @param tuning - Ngưỡng dò tên lấy từ cấu hình.
 * @returns true nếu trùng một dòng tiêu đề trong nguồn.
 */
export function matchesSourceHeading(
  name: string,
  text: string,
  tuning: Readonly<ParserTuning> = DEFAULT_PARSER_TUNING,
): boolean {
  const key = normalizeKey(name);
  if (!key) return false;
  const lines = normalizeLines(text);
  return lines.some((line, index) => {
    const classification = classifyHeading(line);
    if (!classification) return false;
    // Heading section đã biết không mang `title`, nên đối chiếu với chính dòng đó.
    const title = 'title' in classification ? classification.title : line;
    if (normalizeKey(title) !== key) return false;
    if (classification.kind !== 'unknown') return true;
    return index >= tuning.earlyNameLines;
  });
}

/**
 * Tìm dòng có khả năng là tên người ở phần đầu CV.
 * @param text - Văn bản CV.
 * @param tuning - Ngưỡng dò tên lấy từ cấu hình.
 * @returns Tên được suy đoán hoặc chuỗi rỗng.
 */
export function findLikelyPersonName(
  text: string,
  tuning: Readonly<ParserTuning> = DEFAULT_PARSER_TUNING,
): string {
  const lines = normalizeLines(text).slice(0, 45);

  const titleCaseWord = /^[\p{Lu}][\p{L}\p{M}'’.-]*$/u;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.length > 50) continue;
    if (isPlaceholderValue(line)) continue;
    if (/[@|•\d/:]/.test(line)) continue;
    const candidate = nameCandidateFromLine(line, text, tuning);
    if (!candidate) continue;
    const words = candidate.split(/\s+/);
    const uppercase = candidate === candidate.toUpperCase() && /\p{L}/u.test(candidate);
    const titleCase = words.every((word) =>
      titleCaseWord.test(word.replace(/^[('"]+|[)'",]+$/g, '')),
    );
    if (uppercase && words.length <= 5) return candidate;
    if (titleCase && index < 6) return candidate;
  }

  return '';
}
