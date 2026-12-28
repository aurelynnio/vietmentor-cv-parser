/**
 * Tiện ích chuẩn hoá văn bản dùng chung: bỏ dấu, tạo khoá so sánh, ghép chữ rời.
 * Module cấp thấp — không import từ sections.ts để tránh vòng import.
 */
/**
 * Bỏ dấu tiếng Việt và chuyển về chữ thường.
 * @param value - Văn bản nguồn.
 * @returns Chuỗi chữ thường không dấu.
 */
export function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

/**
 * Tạo khóa chuẩn hóa để so sánh tiêu đề và nội dung.
 * @param value - Văn bản cần chuẩn hóa.
 * @returns Khóa không dấu, chữ thường và cách từ thống nhất.
 */
export function normalizeKey(value: string): string {
  return foldText(collapseSpacedLetters(value))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Ghép các chữ cái bị tách khoảng trắng do định dạng CV.
 * @param value - Văn bản có thể chứa chữ tách rời.
 * @returns Văn bản đã ghép chữ.
 */
export function collapseSpacedLetters(value: string): string {
  return value.replace(/(?<![\p{L}\p{N}])(?:\p{L}\s+){2,}\p{L}(?![\p{L}\p{N}])/gu, (match) =>
    match.replace(/\s+/g, ''),
  );
}
