export type LogLevel = 'info' | 'warn' | 'error';

/**
 * Ghi log dạng JSON một dòng với metadata an toàn.
 * Chỉ truyền mã lỗi, thời lượng, trạng thái... vào `fields`; không bao giờ
 * truyền nội dung CV, prompt, khóa API hay body từ nhà cung cấp.
 * @param level - Mức log.
 * @param event - Tên sự kiện ổn định để lọc log.
 * @param fields - Metadata an toàn dạng cặp khóa/giá trị.
 */
export function logEvent(
  level: LogLevel,
  event: string,
  fields: Record<string, string | number | boolean | null | undefined> = {},
): void {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    event,
    ...fields,
  });
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}
