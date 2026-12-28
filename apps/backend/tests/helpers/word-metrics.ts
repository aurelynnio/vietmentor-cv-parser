/**
 * Helper đo chất lượng văn bản trích xuất so với ground-truth.
 * Dùng cho eval corpus (regression tracking), không phải product code.
 */

/** Chuẩn hoá văn bản để so sánh: NFC, gộp khoảng trắng, bỏ dòng rỗng. */
export function normalizeForMetrics(text: string): string {
  return text
    .normalize('NFC')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** Khoảng cách Levenshtein giữa hai chuỗi (DP, O(n·m)). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const curr = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

/** Character Error Rate = Levenshtein / độ dài chuẩn hoá của reference. */
export function cer(reference: string, hypothesis: string): number {
  const ref = normalizeForMetrics(reference);
  const hyp = normalizeForMetrics(hypothesis);
  if (!ref.length) return hyp.length ? 1 : 0;
  return levenshtein(ref, hyp) / ref.length;
}

/** Tách token sau chuẩn hoá (theo khoảng trắng). */
export function tokenize(text: string): string[] {
  return normalizeForMetrics(text).split(' ').filter(Boolean);
}

/**
 * Word Boundary Precision/Recall/F1: so tập vị trí bắt đầu token
 * (offset tích luỹ trên văn bản đã chuẩn hoá) giữa reference và hypothesis.
 */
export function wordBoundaryMetrics(
  reference: string,
  hypothesis: string,
): { precision: number; recall: number; f1: number } {
  const refNorm = normalizeForMetrics(reference);
  const hypNorm = normalizeForMetrics(hypothesis);
  const boundaries = (text: string): Set<number> => {
    const set = new Set<number>();
    let offset = 0;
    for (const token of text.split('\n')) {
      let index = 0;
      for (const word of token.split(' ')) {
        if (word) {
          set.add(offset + index);
          index += word.length + 1;
        }
      }
      offset += token.length + 1;
    }
    return set;
  };
  const refSet = boundaries(refNorm);
  const hypSet = boundaries(hypNorm);
  let intersect = 0;
  for (const position of hypSet) if (refSet.has(position)) intersect += 1;
  const precision = hypSet.size ? intersect / hypSet.size : 0;
  const recall = refSet.size ? intersect / refSet.size : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  return { precision, recall, f1 };
}

/** Exact Line Match Rate: tỷ lệ dòng (sau chuẩn hoá) khớp theo chỉ số. */
export function exactLineMatchRate(reference: string, hypothesis: string): number {
  const refLines = normalizeForMetrics(reference).split('\n');
  const hypLines = normalizeForMetrics(hypothesis).split('\n');
  const total = Math.max(refLines.length, hypLines.length);
  if (!total) return 1;
  let matched = 0;
  for (let i = 0; i < total; i += 1) if (refLines[i] === hypLines[i]) matched += 1;
  return matched / total;
}

/**
 * Tỷ lệ khôi phục nội dung: chuỗi ground-truth nào xuất hiện nguyên văn
 * trong văn bản trích xuất. So khớp trên toàn văn đã gộp newline thành space
 * nên nội dung bị xuống dòng (wrap) vẫn được tính là khôi phục đúng.
 * Metric chính theo dõi segmentation regression.
 */
export function contentRecoveryRate(
  groundTruthStrings: string[],
  extractedText: string,
): { rate: number; matched: string[]; missed: string[] } {
  const collapse = (value: string): string => value.normalize('NFC').replace(/\s+/g, ' ').trim();
  const hyp = collapse(extractedText);
  const matched: string[] = [];
  const missed: string[] = [];
  for (const value of groundTruthStrings) {
    const needle = collapse(value);
    if (needle && hyp.includes(needle)) matched.push(value);
    else missed.push(value);
  }
  const total = groundTruthStrings.length;
  return { rate: total ? matched.length / total : 1, matched, missed };
}
