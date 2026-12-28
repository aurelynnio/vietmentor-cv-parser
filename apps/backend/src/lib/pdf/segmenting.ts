import { DEFAULT_PARSER_TUNING } from '../tuning';

/**
 * Segmentation: quyết định ranh giới từ khi nối các text item trên cùng dòng.
 *
 * PDF không mã hoá ranh giới từ — nó chỉ là các khối chữ (text run) đặt ở
 * tọa độ, mức độ chia tách do generator quyết định (nguyên từ, theo glyph,
 * hay theo run). Module này thay ngưỡng hình học đoán tay (15% fontSize)
 * bằng các lớp cơ sở:
 *  1. Typography: gap chuẩn hoá theo bề rộng khoảng trắng chuẩn của font
 *     (wordSpaceEm), rồi so với các ngưỡng đã hiệu chỉnh trên corpus.
 *  2. Chính tả tiếng Việt: ký tự đơn mang dấu (ế, đ, ă...) không bao giờ là
 *     từ riêng → dính vào khối trước khi chưa phải ranh giới từ thật.
 *  3. Guard cho token tự chứa (email/URL/phone/số): chỉ dính khi gần như
 *     sát nhau, tránh nối sai "Media 47" hay "Email: a@b.com".
 *
 * Mỗi text item là NGUYÊN TỬ hình học (unpdf không trả tọa độ từng ký tự
 * bên trong item nhiều ký tự) — segmentation chỉ quyết định giữa các biên
 * item, không bịa tọa độ glyph.
 */

export interface SegmentItem {
  str: string;
  x: number;
  width: number;
  fontSize: number;
  fontFamily: string;
  /** Item chỉ chứa khoảng trắng — ranh giới từ được PDF khai báo tường minh. */
  isSpace?: boolean;
  /** str có khoảng trắng đầu/cuối — tín hiệu ranh giới từ từ chính PDF. */
  edgeSpace?: boolean;
}

export interface BoundaryDecision {
  join: boolean;
  /** 1 = dứt khoát; < 0.6 = mơ hồ, nên cảnh báo để rà soát. */
  confidence: number;
}

export interface SegmentResult {
  text: string;
  /** Có ít nhất một biên mơ hồ/đi ngược hình học. */
  lowConfidence: boolean;
}

export interface SegmentationTuning {
  /** Bề rộng khoảng trắng chuẩn theo em (Helvetica 0.278, Noto Sans 0.26). */
  wordSpaceEm: number;
  /** gap < JOIN·spaceRef → chắc chắn không phải ranh giới từ. */
  joinGap: number;
  /** gap ≥ SPACE·spaceRef → coi là khoảng trắng từ thật. */
  spaceGap: number;
  /** Token tự chứa (email/URL/phone): chỉ dính khi gần như sát nhau. */
  tokenFuseGap: number;
  /** Số/ngày ↔ chữ: chỉ dính khi rất sát. */
  numberGuardGap: number;
}

/**
 * Bộ ngưỡng phân đoạn mặc định đã đo trên corpus benchmark (xem fix.md P2-1).
 * `wordSpaceEm` có thể ghi đè từ env PARSER_WORD_SPACE_EM; bốn ngưỡng tỷ lệ
 * còn lại là hằng số thuật toán, đổi phải kèm chạy lại test/eval.
 */
export const DEFAULT_SEGMENTATION_TUNING: Readonly<SegmentationTuning> = Object.freeze({
  wordSpaceEm: DEFAULT_PARSER_TUNING.wordSpaceEm,
  joinGap: 0.4,
  spaceGap: 0.65,
  tokenFuseGap: 0.15,
  numberGuardGap: 0.3,
});

const graphemeSegmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });

const EMAIL_PATTERN = /^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/;
const URL_PATTERN =
  /^(?:https?:\/\/|www\.)\S+|^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}(?:\/\S*)?$/i;
const PHONE_PATTERN = /^\+?\d[\d ()-]{7,}\d$/;
const NUMBER_PATTERN = /^\d+(?:[.,]\d+)*$/;
const DATE_PATTERN = /^\d{1,2}[/\-.](?:\d{1,2}(?:[/\-.]\d{2,4})?|\d{2,4})$/;

type TokenKind = 'email' | 'url' | 'phone' | 'number' | 'date' | null;

/**
 * Phân loại token tự chứa (email/URL/phone/số/ngày) — những chuỗi mà việc
 * dính vào khối bên cạnh thường là sai.
 * @param value - Chuỗi đã trim/NFC.
 * @returns Loại token hoặc null nếu là chữ thông thường.
 */
export function tokenKind(value: string): TokenKind {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (EMAIL_PATTERN.test(trimmed)) return 'email';
  if (PHONE_PATTERN.test(trimmed)) return 'phone';
  if (URL_PATTERN.test(trimmed)) return 'url';
  if (NUMBER_PATTERN.test(trimmed)) return 'number';
  if (DATE_PATTERN.test(trimmed)) return 'date';
  return null;
}

/**
 * Ký tự đơn mang dấu tiếng Việt (ế, ổ, ữ, ă, â, đ...) — không bao giờ đứng
 * một mình như một từ trong chính tả tiếng Việt.
 * @param value - Chuỗi cần kiểm tra.
 * @returns true nếu là một grapheme có dấu thanh/mũ hoặc đ/Đ.
 */
export function isLoneVietDiacritic(value: string): boolean {
  const normalized = value.normalize('NFC').trim();
  if (!normalized) return false;
  if (normalized === 'đ' || normalized === 'Đ') return true;
  const graphemes = [...graphemeSegmenter.segment(normalized)].length;
  if (graphemes !== 1) return false;
  const decomposed = normalized.normalize('NFD');
  return decomposed.length > 1 && /[\u0300-\u036f]/.test(decomposed);
}

/**
 * Khoảng cách chuẩn hoá: gap chia cho bề rộng space chuẩn của font tại biên
 * đó (wordSpaceEm · fontSize). gNorm ≈ 1 là một space chuẩn, gNorm ≈ 0 là
 * glyph-split. spaceRef co giãn theo fontSize cùng với gap nên letter-spacing
 * không làm vỡ cách chuẩn hoá này.
 *
 * (Đã thử hiệu chỉnh theo median gap của dòng nhưng gây regression trên các
 * dòng justified có gap không đều — xem ghi chú trong fix.md P2-1.)
 * @param items - Các item đã sort theo x.
 * @returns Mảng gNorm song song với các biên giữa item (độ dài n-1).
 */
export function normalizedGaps(
  items: SegmentItem[],
  tuning: Readonly<SegmentationTuning> = DEFAULT_SEGMENTATION_TUNING,
): number[] {
  const rawGaps: number[] = [];
  for (let index = 1; index < items.length; index += 1) {
    const prev = items[index - 1];
    const next = items[index];
    const em = Math.max(next.fontSize || prev.fontSize || 12, 1);
    const spaceRef = tuning.wordSpaceEm * em;
    const gap = next.x - (prev.x + prev.width);
    rawGaps.push(spaceRef > 0 ? gap / spaceRef : 0);
  }
  return rawGaps;
}

/**
 * Quyết định dính/cách tại một biên, theo thứ tự ưu tiên: chính tả tiếng
 * Việt → guard token tự chứa → số ↔ chữ → hình học đã chuẩn hoá.
 * @param prev - Item trước.
 * @param next - Item sau.
 * @param gAdj - Gap đã chuẩn hoá tại biên này.
 * @returns Quyết định + độ tin cậy.
 */
export function decideBoundary(
  prev: SegmentItem,
  next: SegmentItem,
  gAdj: number,
  tuning: Readonly<SegmentationTuning> = DEFAULT_SEGMENTATION_TUNING,
): BoundaryDecision {
  const nextLone = isLoneVietDiacritic(next.str);
  const prevLone = isLoneVietDiacritic(prev.str);
  const nextKind = tokenKind(next.str);
  const prevKind = tokenKind(prev.str);
  const selfContained = (kind: TokenKind): boolean =>
    kind === 'email' || kind === 'url' || kind === 'phone';
  const { spaceGap, joinGap, tokenFuseGap, numberGuardGap } = tuning;

  // 1. CHÍNH TẢ: ký tự dấu Việt đơn chỉ dính khi nó là PHẦN TIẾP NỐI của từ
  //    (ví dụ "ế" sau "thi" → "thiết"). Nếu gap đã đạt mức space thật thì ký
  //    tự dấu Việt có thể là ĐẦU của từ mới ("ả" trong "hình ảnh") → tôn trọng
  //    hình học.
  if (nextLone) {
    return { join: gAdj < spaceGap, confidence: 1 };
  }
  // 2. GUARD TOKEN TỰ CHỨA: email/URL/phone chỉ dính khi gần như sát nhau.
  if (selfContained(nextKind) || selfContained(prevKind)) {
    if (gAdj < tokenFuseGap) return { join: true, confidence: 0.55 };
    return { join: false, confidence: gAdj < joinGap ? 0.5 : 1 };
  }
  // 3. GUARD SỐ/NGÀY ↔ CHỮ: tránh nối "47" vào "Media" hay ngược lại.
  const numberVsWord =
    ((prevKind === 'number' || prevKind === 'date') &&
      nextKind === null &&
      /[A-Za-z]/.test(next.str)) ||
    ((nextKind === 'number' || nextKind === 'date') &&
      prevKind === null &&
      /[A-Za-z]/.test(prev.str));
  if (numberVsWord) {
    return { join: gAdj < numberGuardGap, confidence: gAdj < numberGuardGap ? 0.55 : 1 };
  }
  // 4. Mảnh tiếp nối: prev là ký tự dấu Việt → dính nếu chưa phải space thật;
  //    nếu cách xa thì đó là ranh giới từ bình thường → tách, tin cậy cao.
  if (prevLone) {
    return { join: gAdj < spaceGap, confidence: gAdj < spaceGap ? 0.6 : 1 };
  }
  // 5. HÌNH HỌC đã chuẩn hoá.
  if (gAdj < joinGap) return { join: true, confidence: 1 };
  if (gAdj >= spaceGap) return { join: false, confidence: 1 };
  // Vùng mơ hồ: bảo thủ (tách), nhưng đánh dấu để rà soát.
  return { join: false, confidence: 0.3 };
}

/**
 * Nối các text item trên cùng dòng thành một chuỗi.
 *
 * Thứ tự ưu tiên tín hiệu:
 *  1. Ranh giới TƯỜNG MINH từ PDF: item chỉ chứa khoảng trắng (isSpace) hoặc
 *     str có khoảng trắng đầu/cuối (edgeSpace) → luôn là ranh giới từ, thắng
 *     mọi suy đoán hình học/chính tả.
 *  2. Chính tả tiếng Việt (ký tự dấu Việt đơn) + guard token + số ↔ chữ.
 *  3. Hình học đã chuẩn hoá (gNorm).
 * @param items - Các item của một dòng, đã sort theo x, str đã trim.
 * @returns Chuỗi đã nối + cờ có biên mơ hồ hay không.
 */
export function segmentLine(
  items: SegmentItem[],
  tuning: Readonly<SegmentationTuning> = DEFAULT_SEGMENTATION_TUNING,
): SegmentResult {
  if (items.length === 0) return { text: '', lowConfidence: false };
  const normalized = items.map((item) => ({ ...item, str: item.str.normalize('NFC') }));
  const tokens = normalized.filter((item) => !item.isSpace);
  if (tokens.length <= 1) {
    return { text: tokens.map((token) => token.str).join(' '), lowConfidence: false };
  }

  const gaps = normalizedGaps(tokens, tuning);
  let text = '';
  let lowConfidence = false;
  let previous: SegmentItem | undefined;
  let pendingSpace = false;
  let gapIndex = 0;
  for (const item of normalized) {
    if (item.isSpace) {
      pendingSpace = true;
      continue;
    }
    if (!previous) {
      text = item.str;
      previous = item;
      continue;
    }
    let join: boolean;
    let confidence: number;
    if (pendingSpace || previous.edgeSpace || item.edgeSpace) {
      join = false;
      confidence = 1;
    } else {
      const decision = decideBoundary(previous, item, gaps[gapIndex] ?? 0, tuning);
      join = decision.join;
      confidence = decision.confidence;
    }
    if (confidence < 0.6) lowConfidence = true;
    text += (join ? '' : ' ') + item.str;
    previous = item;
    gapIndex += 1;
    pendingSpace = false;
  }
  return { text: text.replace(/ +/g, ' ').trim(), lowConfidence };
}
