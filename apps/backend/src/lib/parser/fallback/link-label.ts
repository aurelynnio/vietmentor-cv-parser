/**
 * Nhãn hiển thị cho link liên hệ, suy từ hostname/URL. Thay cho 3 bảng
 * ternary/if lặp nhau (index.ts, contact-recovery.ts, contact.ts) vốn cho
 * kết quả khác nhau ở "Portfolio" tuỳ nơi.
 */
export function linkLabelFor(url: string): string {
  if (/linkedin/i.test(url)) return 'LinkedIn';
  if (/github/i.test(url)) return 'GitHub';
  if (/portfolio/i.test(url)) return 'Portfolio';
  return 'Website';
}
