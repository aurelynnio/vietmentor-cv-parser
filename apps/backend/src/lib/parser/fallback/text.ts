export const BULLET_PREFIX = /^[•▪◦●○‣⁃➢➣➤→*·+\-–—]\s*/;
export const TECH_LABEL = /^(?:tech\s*stack|technologies|technology|tech|công nghệ)\s*[:：]\s*/i;
export const LOCATION_PATTERN =
  /(?:,\s*(?:[A-Z]{2}|Việt Nam|Vietnam|USA|United States|UK|United Kingdom|Canada|Australia|Singapore|Japan|Korea|Germany|France|Remote)\b|TP\.|\b(?:Hà Nội|Hanoi|Đà Nẵng|Da Nang|Cần Thơ|Can Tho|Hồ Chí Minh|Ho Chi Minh|Hải Phòng|Hai Phong)\b|Campus\b)/i;

/**
 * Loại ký hiệu bullet và khoảng trắng thừa khỏi một dòng.
 * @param value - Dòng văn bản.
 * @returns Dòng đã làm sạch.
 */
export function cleanLine(value: string): string {
  return value.replace(BULLET_PREFIX, '').trim();
}

/**
 * Tách header thành các phần theo dấu phân cách phổ biến.
 * @param value - Header cần tách.
 * @returns Các phần header không rỗng.
 */
export function splitHeader(value: string): string[] {
  return value
    .split(/\s*(?:\||｜|—|–| @ )\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Kiểm tra dòng có chứa thông tin liên hệ hay không.
 * @param line - Dòng cần kiểm tra.
 * @returns true nếu dòng giống contact.
 */
export function isContactLine(line: string): boolean {
  return /@|https?:\/\/|www\.|linkedin|github|(?:phone|mobile|tel|điện thoại|sđt|address|location|địa chỉ|zalo|skype)\s*[:：]|\+?\d[\d ()-]{7,}|^[\p{L}][\p{L}\s()./-]{0,24}[:：]\s*\S/u.test(
    line,
  );
}
