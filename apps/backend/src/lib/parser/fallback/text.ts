export const BULLET_PREFIX = /^[•▪◦●○‣⁃➢➣➤→*·+\-–—]\s*/;
export const TECH_LABEL = /^(?:tech\s*stack|technologies|technology|tech|công nghệ)\s*[:：]\s*/i;

export function cleanLine(value: string): string {
  return value.replace(BULLET_PREFIX, '').trim();
}

export function splitHeader(value: string): string[] {
  return value
    .split(/\s*(?:\||｜|—|–| @ )\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function isContactLine(line: string): boolean {
  return /@|https?:\/\/|www\.|linkedin|github|(?:phone|mobile|tel|điện thoại|sđt|address|location|địa chỉ|zalo|skype)\s*[:：]|\+?\d[\d ()-]{7,}|^[\p{L}][\p{L}\s()./-]{0,24}[:：]\s*\S/u.test(line);
}
