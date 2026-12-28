/**
 * Chuẩn hoá văn bản thành các dòng sạch cho mọi tầng parser (rules, grounding,
 * contact recovery). Thay cho chuỗi `.normalize('NFC').replace(/\r\n?/g,'\n')
 * .split('\n').map(...).filter(Boolean)` từng lặp 7 lần.
 */

const ZERO_WIDTH_PATTERN = /[\u200B-\u200D\uFEFF]/g;

/** Chuẩn hoá một dòng: bỏ ký tự zero-width, trim. */
export function stripZeroWidth(raw: string): string {
  return raw.replace(ZERO_WIDTH_PATTERN, '').trim();
}

/**
 * Tách văn bản thành dòng không rỗng: NFC, CRLF/CR → LF, bỏ zero-width, trim.
 * @param text - Văn bản gốc.
 * @returns Các dòng đã chuẩn hoá, không chứa dòng rỗng.
 */
export function normalizeLines(text: string): string[] {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(stripZeroWidth)
    .filter(Boolean);
}
