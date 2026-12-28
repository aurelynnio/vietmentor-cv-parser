/**
 * Ngưỡng mặc định cho các bước deterministic của parser (dựng lại layout PDF,
 * kiểm tra coverage, dò tên). Đây là các giá trị đã hiệu chỉnh trên corpus và
 * được dùng khi biến môi trường không đặt; env chỉ ghi đè khi cần vận hành.
 *
 * Việc phân loại section / trích xuất ngữ nghĩa do LLM đảm nhận (dynamic),
 * còn hình học PDF và các kiểm tra coverage vẫn cần ngưỡng số cố định để
 * deterministic và tái lập được kết quả.
 */
export interface ParserTuning {
  /** Bề rộng khoảng trắng chuẩn theo em, dùng chuẩn hoá gap ranh giới từ. */
  wordSpaceEm: number;
  /** Tỷ lệ token thiếu để tính một dòng nội dung là "bị bỏ sót". */
  coverageGapRatio: number;
  /** Độ dài dòng tối thiểu để đưa vào kiểm tra coverage. */
  coverageMinLineChars: number;
  /** Số dòng đầu tài liệu nơi heading lạ vẫn có thể là tên người. */
  earlyNameLines: number;
}

export const DEFAULT_PARSER_TUNING: Readonly<ParserTuning> = Object.freeze({
  wordSpaceEm: 0.28,
  coverageGapRatio: 0.3,
  coverageMinLineChars: 40,
  earlyNameLines: 3,
});
