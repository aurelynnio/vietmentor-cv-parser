import { createEmptyContent, createId, type CVContent } from '@cv/contracts';
import { extractFirstValidUrl, isValidUrl } from '../../url-utils';
import {
  ROLE_KEYWORD_PATTERN,
  classifyHeading,
  findLikelyPersonName,
  foldText,
  looksLikePersonName,
  normalizeKey,
} from './sections';
import { isPlaceholderValue } from './placeholders';
import { BULLET_PREFIX, LOCATION_PATTERN, isContactLine, splitHeader } from './text';
import { normalizeLines } from './text-normalize';
import { linkLabelFor } from './link-label';
import { DEFAULT_PARSER_TUNING, type ParserTuning } from '../../tuning';

/**
 * Kiểm tra một dòng có giống địa điểm liên hệ độc lập hay không.
 * @param value - Dòng cần kiểm tra.
 * @returns true nếu dòng có dạng địa điểm.
 */
function looksLikeLocationLine(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 100 || BULLET_PREFIX.test(trimmed)) return false;
  if (/@|https?:\/\/|www\./i.test(trimmed)) return false;
  if (trimmed.replace(/\D/g, '').length >= 7) return false;
  const folded = foldText(trimmed);
  if (
    /\b(?:resume|curriculum|vitae|experience|education|skills|projects|summary|references?|referees?)\b/.test(
      folded,
    )
  ) {
    return false;
  }
  if (LOCATION_PATTERN.test(trimmed)) return true;
  return /^[\p{L}][\p{L}\p{M} .'-]{1,40},\s*[\p{L}\p{M}][\p{L}\p{M} .'-]{1,30}$/u.test(trimmed);
}

/**
 * Tìm tên người trong các dòng đầu của header.
 * @param lines - Các dòng header.
 * @returns Tên tìm được hoặc chuỗi rỗng.
 */
function nameFromHeaderLines(lines: string[]): string {
  for (const line of lines.slice(0, 20)) {
    if (isContactLine(line) || classifyHeading(line) || isPlaceholderValue(line)) continue;
    if (!looksLikePersonName(line)) continue;
    if (ROLE_KEYWORD_PATTERN.test(line)) continue;
    if (looksLikeLocationLine(line)) continue;
    return line;
  }
  return '';
}

/**
 * Kiểm tra chuỗi có độ dài số điện thoại hợp lý.
 * @param value - Chuỗi số điện thoại.
 * @returns true nếu có thể là số điện thoại.
 */
function isPlausiblePhone(value: string): boolean {
  if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(value.trim())) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15;
}

/**
 * Tìm số điện thoại đầu tiên hợp lệ trong các dòng.
 * @param lines - Các dòng cần quét.
 * @returns Số điện thoại hoặc chuỗi rỗng.
 */
function findPhoneInLines(lines: string[]): string {
  for (const line of lines) {
    const matches = line.match(/\+?\d[\d ()-]{7,}\d/g) ?? [];
    for (const match of matches) {
      if (isPlausiblePhone(match)) return match.trim();
    }
  }
  return '';
}

/**
 * Kiểm tra URL website có thể dùng trong contact hay không.
 * @param value - URL cần kiểm tra.
 * @returns true nếu URL hợp lệ và không phải placeholder.
 */
function isUsableWebsite(value: string): boolean {
  const trimmed = value.trim();
  return Boolean(
    trimmed && !isPlaceholderValue(trimmed) && !/^[^a-z]*$/i.test(trimmed) && isValidUrl(trimmed),
  );
}

/**
 * Trích xuất thông tin liên hệ ở đầu CV.
 * @param lines - Các dòng phần đầu và mục liên hệ.
 * @param fullText - Toàn văn CV để đối chiếu.
 * @param tuning - Ngưỡng dò tên lấy từ cấu hình.
 * @returns Thông tin liên hệ tìm được.
 */
export function parseContact(
  lines: string[],
  fullText: string,
  tuning: Readonly<ParserTuning> = DEFAULT_PARSER_TUNING,
): CVContent['contact'] {
  const contact = createEmptyContent().contact;
  const rawHeaderLines = normalizeLines(fullText).slice(0, 30);
  const firstContentHeading = rawHeaderLines.findIndex((line) => {
    const heading = classifyHeading(line);
    return (
      heading?.kind === 'section' && heading.section !== 'contact' && heading.section !== 'summary'
    );
  });
  const headerLines =
    firstContentHeading >= 0
      ? rawHeaderLines.slice(0, firstContentHeading)
      : rawHeaderLines.slice(0, 15);
  const isStrongContactLine = (line: string): boolean => {
    if (BULLET_PREFIX.test(line) || line.length > 90) return false;
    if (/@|https?:\/\/|linkedin|github/i.test(line)) return true;
    if (line.replace(/\D/g, '').length >= 9) return true;
    return /^(?:phone|mobile|tel|email|address|location|website|portfolio|điện thoại|địa chỉ)\s*[:：]/i.test(
      line,
    );
  };
  const contactLikeRawLines = headerLines.filter(isStrongContactLine);
  const useful = [...new Set([...lines.filter(isContactLine), ...contactLikeRawLines])];

  const headerName = nameFromHeaderLines([...lines, ...contactLikeRawLines]);
  const detectedName = findLikelyPersonName(fullText, tuning);
  const firstLine = lines.find((line) => !classifyHeading(line) && !isContactLine(line)) ?? '';
  const fallbackName =
    firstLine &&
    !isPlaceholderValue(firstLine) &&
    looksLikePersonName(firstLine) &&
    !ROLE_KEYWORD_PATTERN.test(firstLine) &&
    !looksLikeLocationLine(firstLine)
      ? firstLine
      : '';
  contact.fullName = detectedName || headerName || fallbackName;

  const joined = useful.join(' ');
  const emailMatch = joined.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/i);
  contact.email = emailMatch && !isPlaceholderValue(emailMatch[0]) ? emailMatch[0] : '';
  const contactWithoutEmail = joined.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/gi, ' ');
  contact.phone = findPhoneInLines([contactWithoutEmail, ...lines]);

  const locationLabel = useful.find((line) => /^(?:address|location|địa chỉ)\s*[:：]/i.test(line));
  const labeledLocation = locationLabel?.replace(/^[^:：]+[:：]\s*/, '').trim() ?? '';
  const contactLineLocationCandidate =
    splitHeader(
      useful.find((line) => line.includes('@') || /\+?\d[\d ()-]{7,}/.test(line)) ?? '',
    ).find((part) => !/@|https?:\/\/|linkedin|github|www\.|\+?\d[\d ()-]{7,}/i.test(part)) ?? '';
  const contactLineLocation = looksLikeLocationLine(contactLineLocationCandidate)
    ? contactLineLocationCandidate
    : '';
  const standaloneLocation =
    [...lines, ...headerLines].find(
      (line) =>
        line !== contact.fullName &&
        !classifyHeading(line) &&
        !isContactLine(line) &&
        !/[:：]/.test(line) &&
        !isPlaceholderValue(line) &&
        looksLikeLocationLine(line),
    ) ?? '';
  const usableLocation = (value: string) =>
    !isPlaceholderValue(value) && value.trim() ? value.trim() : '';
  contact.location =
    usableLocation(labeledLocation) ||
    usableLocation(contactLineLocation) ||
    usableLocation(standaloneLocation);

  contact.headline =
    lines.find(
      (line) =>
        line !== contact.fullName &&
        line !== contact.location &&
        !classifyHeading(line) &&
        !isContactLine(line) &&
        !isPlaceholderValue(line) &&
        !looksLikeLocationLine(line) &&
        line.length <= 120,
    ) ?? '';

  const urls =
    contactWithoutEmail.match(
      /(?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)+(?:\/[\w./?%&=+#-]*)?/gi,
    ) ?? [];
  const seenUrls = new Set<string>();
  for (const rawUrl of urls) {
    const url = rawUrl.trim();
    if (/^\d+(?:\.\d+)+$/.test(url) || isPlaceholderValue(url) || !isUsableWebsite(url)) continue;
    if (contact.location && normalizeKey(url) === normalizeKey(contact.location)) continue;
    const normalizedUrl = extractFirstValidUrl(url);
    if (!normalizedUrl) continue;
    if (seenUrls.has(normalizedUrl)) continue;
    seenUrls.add(normalizedUrl);
    contact.links.push({ id: createId(), label: linkLabelFor(url), url: normalizedUrl });
  }

  contact.otherDetails = useful.filter((line) => {
    if (/^https?:\/\//i.test(line) || BULLET_PREFIX.test(line)) return false;
    const label = /^([^:：]+)\s*[:：]/.exec(line)?.[1].trim() ?? '';
    return (
      label &&
      !/^(?:e-?mail|phone|mobile|tel|điện thoại|sđt|address|location|địa chỉ|linkedin|github|website|portfolio|url)$/i.test(
        label,
      )
    );
  });
  return contact;
}
