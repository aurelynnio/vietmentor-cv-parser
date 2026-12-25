import type { CVContent } from '@cv/contracts';
import { createId, isValidEmail } from '@cv/contracts';
import {
  compactText,
  extractContactZone,
  findLikelyPersonName,
  foldText,
  looksLikePersonName,
} from './sections';

const PLACEHOLDER_VALUES = new Set([
  'fullname',
  'name',
  'yourname',
  'firstnamelastname',
  'email',
  'emailaddress',
  'professionalemailaddress',
  'phone',
  'phonenumber',
  'mobile',
  'mobilephone',
  'address',
  'postaladdress',
  'location',
  'city',
  'citystate',
  'citystatezip',
  'citystatezipcode',
  'linkedin',
  'github',
  'website',
  'portfolio',
  'jobtitle',
  'company',
  'organization',
  'dateofbirth',
  'hoten',
  'hovaten',
  'sodienthoai',
  'diachi',
]);

/**
 * Kiểm tra giá trị có phải placeholder thường gặp trong mẫu CV hay không.
 * @param value - Giá trị cần kiểm tra.
 * @returns true nếu là placeholder hoặc rỗng.
 */
export function isPlaceholderValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/\(.*font.*\)/i.test(trimmed)) return true;
  if (/\boptional\b/i.test(trimmed)) return true;
  const compact = compactText(trimmed);
  return !compact || PLACEHOLDER_VALUES.has(compact);
}

/**
 * Kiểm tra tên và địa chỉ có xuất hiện trên cùng một dòng.
 * @param fullName - Tên trích xuất.
 * @param location - Địa chỉ trích xuất.
 * @param rawText - Văn bản CV gốc.
 * @returns `true` nếu có một dòng chứa cả hai.
 */
function isLocationDerivedName(
  fullName: string,
  location: string,
  rawText: string,
): boolean {
  if (!fullName || !location) return false;
  const nameFolded = foldText(fullName).trim();
  const locationFolded = foldText(location).trim();
  if (!nameFolded || !locationFolded) return false;
  return rawText
    .normalize('NFC')
    .split('\n')
    .some((rawLine) => {
      const line = foldText(rawLine);
      return line.includes(nameFolded) && line.includes(locationFolded);
    });
}

/**
 * Giữ lại liên kết nếu liên kết xuất hiện trong vùng contact.
 * @param value - URL cần kiểm tra.
 * @param zoneCompact - Vùng contact dạng rút gọn.
 * @returns URL hợp lệ hoặc chuỗi rỗng.
 */
function sanitizeLinks(value: string, zoneCompact: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (isPlaceholderValue(trimmed)) return '';
  const compact = compactText(trimmed.replace(/^https?:\/\//i, ''));
  if (compact.length < 3) return '';
  return zoneCompact.includes(compact) ? trimmed : '';
}

/**
 * Đối chiếu thông tin liên hệ với CV gốc.
 * @param content - Nội dung đã chuẩn hóa từ LLM.
 * @param rawText - Văn bản CV gốc.
 * @param annotatedLinks - Liên kết lấy từ chú thích PDF.
 * @returns Nội dung CV đã làm sạch.
 */
export function sanitizeLlmContent(
  content: CVContent,
  rawText: string,
  annotatedLinks: string[] = [],
): CVContent {
  const zone = extractContactZone(rawText);
  const rawCompact = compactText(rawText);
  const rawDigits = rawText.replace(/\D/g, '');
  const original = content.contact;

  const candidateName = findLikelyPersonName(rawText);

  let fullName = original.fullName.trim();
  if (!fullName || isPlaceholderValue(fullName) || !looksLikePersonName(fullName)) {
    fullName = candidateName;
  } else if (
    isLocationDerivedName(fullName, original.location, rawText) &&
    candidateName
  ) {
    fullName = candidateName;
  }

  let email = original.email.trim();
  if (
    !email ||
    isPlaceholderValue(email) ||
    !isValidEmail(email) ||
    !rawCompact.includes(compactText(email))
  ) {
    email = '';
  }

  let phone = original.phone.trim();
  const phoneDigits = phone.replace(/\D/g, '');
  if (
    !phone ||
    isPlaceholderValue(phone) ||
    phoneDigits.length < 9 ||
    phoneDigits.length > 15 ||
    !rawDigits.includes(phoneDigits)
  ) {
    phone = '';
  }

  let location = original.location.trim();
  if (location && (isPlaceholderValue(location) || location.length > 140)) {
    location = '';
  }

  const otherDetails = original.otherDetails
    .map((detail) => detail.trim())
    .filter((detail) => {
      if (!detail || detail.length > 180) return false;
      if (/^[•▪◦●○‣⁃\-–—]/.test(detail)) return false;
      const compact = compactText(detail);
      if (!compact) return false;
      return zone.compact.includes(compact);
    });

  const zoneLinks = annotatedLinks.filter((url) => {
    try {
      return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.includes('.');
    } catch {
      return false;
    }
  });
  const links = original.links
    .map((link) => ({
      ...link,
      label: link.label.trim(),
      url: sanitizeLinks(link.url, zone.compact) || (zoneLinks.includes(link.url) ? link.url : ''),
    }))
    .filter((link) => link.url)
    .map((link) => ({ ...link, id: link.id || createId() }));

  return {
    ...content,
    contact: {
      ...original,
      fullName,
      email,
      phone,
      location,
      links,
      otherDetails,
    },
  };
}
