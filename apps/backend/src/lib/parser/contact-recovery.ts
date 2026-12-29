import { createId, isValidEmail, type ContactInfo } from '@cv/contracts';
import { extractFirstValidUrl } from '../url-utils';
import { extractContactZone, foldText } from './fallback/sections';
import { linkLabelFor } from './fallback/link-label';

export interface RecoveredContact {
  email: string;
  phone: string;
  links: ContactInfo['links'];
}

const EMAIL_PATTERN = /[\p{L}\p{N}._%+-]+@(?:[\p{L}\p{N}-]+\.)+[\p{L}\p{N}-]{2,}/gu;
const PHONE_PATTERN = /\+?\d[\d ()-]{7,}\d/g;
const URL_PATTERN = /(?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)+(?:\/[\w./?%&=+#-]*)?/gi;

/**
 * Tìm email đầu tiên trong vùng contact.
 * Regex vốn yêu cầu `@` + domain nên giá trị match luôn có dạng email thật;
 * nhãn placeholder ("Email Address") không đủ điều kiện khớp nên không cần
 * kiểm tra placeholder thêm.
 * @param zone - Văn bản vùng contact.
 * @returns Email hoặc chuỗi rỗng.
 */
function recoverEmail(zone: string): string {
  EMAIL_PATTERN.lastIndex = 0;
  for (const match of zone.matchAll(EMAIL_PATTERN)) {
    if (isValidEmail(match[0])) return match[0];
  }
  return '';
}

/**
 * Tìm số điện thoại hợp lệ trong vùng contact.
 * @param zone - Văn bản vùng contact.
 * @returns Số điện thoại hoặc chuỗi rỗng.
 */
function recoverPhone(zone: string): string {
  const candidates = zone.match(PHONE_PATTERN) ?? [];
  PHONE_PATTERN.lastIndex = 0;
  for (const candidate of candidates) {
    const trimmed = candidate.trim();
    if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(trimmed)) continue;
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length >= 9 && digits.length <= 15) return trimmed;
  }
  return '';
}

/**
 * Gộp link từ text và annotation PDF, khử trùng lặp.
 * Email bị loại trước khi quét URL để domain email không thành link rác.
 * @param zone - Văn bản vùng contact.
 * @param annotatedLinks - Link từ chú thích PDF.
 * @returns Danh sách link hợp lệ.
 */
function recoverLinks(zone: string, annotatedLinks: string[]): ContactInfo['links'] {
  const zoneWithoutEmail = zone.replace(EMAIL_PATTERN, ' ');
  EMAIL_PATTERN.lastIndex = 0;
  const zoneMatches = zoneWithoutEmail.match(URL_PATTERN) ?? [];
  URL_PATTERN.lastIndex = 0;
  // URL_PATTERN yêu cầu có dấu `.` nên nhãn placeholder ("LinkedIn",
  // "Website") không bao giờ khớp; chỉ cần lọc số dư kiểu phiên bản ("3.6").
  const candidates = [...zoneMatches, ...annotatedLinks].filter(
    (url) => !/^\d+(?:\.\d+)+$/.test(url),
  );

  const seen = new Set<string>();
  const links: ContactInfo['links'] = [];
  for (const candidate of candidates) {
    const normalized = extractFirstValidUrl(candidate.trim());
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    links.push({ id: createId(), label: linkLabelFor(normalized), url: normalized });
  }
  return links;
}

/**
 * Khôi phục contact deterministic (email, phone, links) từ vùng contact của văn bản gốc.
 * Dùng khi LLM bỏ sót hoặc trả contact không grounded.
 * @param text - Văn bản CV gốc.
 * @param annotatedLinks - Link từ chú thích PDF.
 * @returns Email, phone và links recovered.
 */
export function recoverContactFromSource(
  text: string,
  annotatedLinks: string[] = [],
): RecoveredContact {
  const zone = extractContactZone(text).text;
  return {
    email: recoverEmail(zone),
    phone: recoverPhone(zone),
    links: recoverLinks(zone, annotatedLinks),
  };
}

/**
 * Kiểm tra tên có xuất hiện trong văn bản gốc (sau khi fold dấu, theo ranh giới từ).
 * @param name - Tên cần kiểm tra.
 * @param text - Văn bản CV gốc.
 * @returns true nếu tên khớp nguồn.
 */
export function isNameInSource(name: string, text: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  const foldedName = foldText(trimmed);
  const escaped = foldedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const boundary = '(^|[^\\p{L}\\p{N}])';
  return new RegExp(`${boundary}${escaped}($|[^\\p{L}\\p{N}])`, 'u').test(foldText(text));
}
