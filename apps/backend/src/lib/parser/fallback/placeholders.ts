import { foldText } from './text-utils';

/**
 * Nhận diện giá trị "chữ mẫu chưa điền" bằng QUY TẮC động thay vì bảng từ
 * điển cố định. Dữ liệu người dùng là dynamic nên không thể liệt kê hết; quy
 * tắc dưới đây bắt theo hình dạng chung của placeholder template.
 *
 * Văn bản được fold (bỏ dấu, thường hoá) trước khi so khớp nên regex viết
 * không dấu — tránh phụ thuộc NFC/NFD của từng template.
 *
 * Cheatsheet regex (chỉ áp dụng cho TÊN/LABEL; email/phone/URL đã có
 * isValidEmail/isValidUrl/luật đếm số chặn riêng):
 *  - `[...]`, `{...}`, `<...>`        : ngoặc vuông/nhọn/ngọc góc bao quanh.
 *  - `your/candidate/first/last/full name`, `name`, `ho va ten`
 *                                    : nhãn tên mẫu Anh/việt.
 *  - `enter/type/insert ...`          : lời dẫn "nhập vào đây".
 */

// Nhãn tên mẫu: "[Your Name]", "{{fullname}}", "Full Name", "Ho va ten",
// "Enter your name", "name". Khớp toàn chuỗi (anchored) để không ăn nhầm
// tên người thật như "Nguyen Van A" hay "Jane Doe".
const NAME_PLACEHOLDER_PATTERN =
  /^(?:\[.*\]|\{.*\}|<.*>|(?:please\s+)?(?:enter|type|insert)\s+.*|(?:your|candidate|full|first|last|middle|full)?\s*(?:full\s*)?name)\s*$/i;

// Các nhãn giá trị mẫu không phải tên (email/phone/địa chỉ/chức danh...).
// Chỉ bắt khi TRÙNG KHỚP toàn chuỗi, nên "address" trong "12 Address St"
// hay "city" trong "City Manager" không bị ảnh hưởng. Đã fold nên viết
// không dấu; `ten` bắt cả "Tên" đơn độc.
const LABEL_PLACEHOLDER_PATTERN =
  /^(?:e-?mail(?:\s*address)?|phone(?:\s*(?:number)?)?|mobile(?:\s*phone)?|telephone|tel|address|postal\s*address|location|city|city\s*,?\s*state(?:\s*zip(?:\s*code)?)?|date\s*of\s*birth|website|portfolio|linkedin|github|job\s*title|company|organization|ho\s*va\s*ten|ho\s*ten|ten|so\s*dien\s*thoai|dien\s*thoai|dia\s*chi)$/i;

/**
 * Kiểm tra một giá trị có phải chữ mẫu template chưa điền hay không.
 * Dùng quy tắc hình dạng (regex) thay vì danh sách từ cố định, vì dữ liệu
 * người dùng là dynamic và không thể đoán trước từng từ.
 * @param value - Giá trị cần kiểm tra.
 * @returns true nếu rỗng hoặc khớp mẫu placeholder.
 */
export function isPlaceholderValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  // Ghi chú kỹ thuật trong template, ví dụ "Name (14pt-16pt font)".
  if (/\(.*font.*\)/i.test(trimmed)) return true;
  // Chỉ coi "optional" là placeholder khi là nhãn đánh dấu hoặc chú thích
  // trong ngoặc (ví dụ "Optional", "(optional)", "Portfolio (Optional)"),
  // không loại dữ liệu thật như "Optional Tours Coordinator".
  if (/^[\s([{-]*optional[\s)\]}.-]*$/i.test(trimmed)) return true;
  if (/[([{]\s*optional\s*[)\]}]\s*$/i.test(trimmed)) return true;
  // Fold bỏ dấu để regex không dấu hoạt động với mọi dạng NFC/NFD.
  const folded = foldText(trimmed);
  // Nhãn dính kiểu "ho va ten"/"sodienthoai" cũng phải bị bắt.
  const compact = folded.replace(/\s+/g, '');
  return (
    NAME_PLACEHOLDER_PATTERN.test(folded) ||
    LABEL_PLACEHOLDER_PATTERN.test(folded) ||
    LABEL_PLACEHOLDER_PATTERN.test(compact)
  );
}
