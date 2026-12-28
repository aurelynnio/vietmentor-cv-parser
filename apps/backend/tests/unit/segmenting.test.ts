import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEGMENTATION_TUNING,
  decideBoundary,
  isLoneVietDiacritic,
  normalizedGaps,
  segmentLine,
  tokenKind,
  type SegmentItem,
} from '../../src/lib/pdf/segmenting';

const WORD_SPACE_EM = DEFAULT_SEGMENTATION_TUNING.wordSpaceEm;
const FONT_SIZE = 12;
const SPACE_REF = WORD_SPACE_EM * FONT_SIZE; // 3.36pt

function item(str: string, x: number, width: number): SegmentItem {
  return { str, x, width, fontSize: FONT_SIZE, fontFamily: 'NotoSans' };
}

describe('isLoneVietDiacritic', () => {
  it('flags single diacritic marks and đ/Đ', () => {
    for (const value of ['ế', 'đ', 'Đ', 'ă', 'ữ', 'ổ', 'ư']) {
      expect(isLoneVietDiacritic(value), value).toBe(true);
    }
  });

  it('accepts NFD decomposed input (e + circumflex + acute = ế)', () => {
    const decomposed = 'e\u0302\u0301'; // ế dạng tổ hợp
    expect(isLoneVietDiacritic(decomposed)).toBe(true);
  });

  it('does not flag real characters or multi-char strings', () => {
    for (const value of ['a', 'A', 'h', 'thi', 'Node', 'ế t', '', '  ']) {
      expect(isLoneVietDiacritic(value), JSON.stringify(value)).toBe(false);
    }
  });
});

describe('tokenKind', () => {
  it('classifies self-contained tokens', () => {
    expect(tokenKind('john@example.com')).toBe('email');
    expect(tokenKind('+84 912 345 678')).toBe('phone');
    expect(tokenKind('example.com/path')).toBe('url');
    expect(tokenKind('47')).toBe('number');
    expect(tokenKind('08/2023')).toBe('date');
  });

  it('leaves normal words unclassified', () => {
    for (const value of ['Media', 'MISA', 'PLUS', 'thiết', 'kế', 'Node']) {
      expect(tokenKind(value), value).toBeNull();
    }
  });

  it('classifies bare domains like Node.js as url-like tokens', () => {
    expect(tokenKind('Node.js')).toBe('url');
    expect(tokenKind('example.com')).toBe('url');
  });
});

describe('normalizedGaps', () => {
  it('normalizes by typographic space width', () => {
    const items = [item('ab', 50, 10), item('cd', 50 + 10 + SPACE_REF, 10)];
    const gaps = normalizedGaps(items);
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toBeCloseTo(1, 2);
  });

  it('returns zero-length array for single item', () => {
    expect(normalizedGaps([item('only', 50, 10)])).toEqual([]);
  });
});

describe('decideBoundary', () => {
  it('joins split Vietnamese diacritic continuations (thi + ế)', () => {
    // gap = 0 → glyph-split, phải dính
    const decision = decideBoundary(item('Nhân viên thi', 50, 104), item('ế', 154, 9), 0);
    expect(decision.join).toBe(true);
    expect(decision.confidence).toBe(1);
  });

  it('respects a real space before a word-initial diacritic (hình + ả)', () => {
    // gNorm ≈ 0.94: đây là space thật, "ả" là đầu từ "ảnh" → tách
    const decision = decideBoundary(item('hình', 190, 28), item('ả', 221, 7), 0.94);
    expect(decision.join).toBe(false);
  });

  it('keeps company and date apart (MISA PLUS + 8/2023)', () => {
    const decision = decideBoundary(
      item('MISA PLUS', 226, 52),
      item('8/2023 - 5/2024', 495, 83),
      60,
    );
    expect(decision.join).toBe(false);
    expect(decision.confidence).toBe(1);
  });

  it('guards number vs word (Media + 47)', () => {
    const decision = decideBoundary(item('Media', 224, 40), item('47', 268, 12), 1.2);
    expect(decision.join).toBe(false);
  });

  it('fuses number vs word only when nearly touching', () => {
    const decision = decideBoundary(item('Media', 224, 40), item('47', 264.5, 12), 0.1);
    expect(decision.join).toBe(true);
  });

  it('keeps email separate at normal spacing', () => {
    const decision = decideBoundary(item('Email:', 50, 30), item('john@example.com', 84, 90), 1.0);
    expect(decision.join).toBe(false);
  });

  it('flags ambiguous zone as low confidence', () => {
    // Vùng mơ hồ [JOIN_GADJ=0.4, SPACE_GADJ=0.65): bảo thủ tách + cờ rà soát.
    const decision = decideBoundary(
      item('word', 50, 30),
      item('next', 50 + 30 + 0.5 * WORD_SPACE_EM * 12, 30),
      0.5,
    );
    expect(decision.join).toBe(false);
    expect(decision.confidence).toBeLessThan(0.6);
  });

  it('treats prev-lone fragment at a real space as a normal word boundary', () => {
    // "ế" kết thúc một từ (ví dụ "kế"), sau đó là space thật → tách, tin cậy cao.
    const decision = decideBoundary(item('ế', 50, 9), item('other', 62, 30), 1.1);
    expect(decision.join).toBe(false);
    expect(decision.confidence).toBe(1);
  });
});

describe('segmentLine', () => {
  it('reconstructs a Vietnamese line split into glyph fragments', () => {
    // Mô phỏng: "Nhân viên thi" + "ế" + "t k" + "ế" + "2D, 3D - Media 47"
    // Các mảnh trong từ sát nhau (gap 0), ranh giới từ cách một space.
    const items = [
      item('Nhân viên thi', 76, 104),
      item('ế', 180, 9),
      item('t k', 189, 15),
      item('ế', 204, 9),
      item('2D, 3D - Media 47', 224, 135),
    ];
    //_boundary 4 (kế → 2D): gap = 224 - (204+9) = 11 ≈ 3.3 spaceRef? Không:
    // 11/3.36 = 3.27 ≥ 0.9 → space. Các biên trong từ gap 0 → join.
    const result = segmentLine(items);
    expect(result.text).toBe('Nhân viên thiết kế 2D, 3D - Media 47');
    expect(result.lowConfidence).toBe(false);
  });

  it('returns single item unchanged', () => {
    expect(segmentLine([item('only', 50, 10)]).text).toBe('only');
  });

  it('returns empty for no items', () => {
    expect(segmentLine([]).text).toBe('');
  });

  it('normalizes NFD input to NFC', () => {
    const nfd = 'e\u0302\u0301'; // ế tổ hợp (e + circumflex + acute)
    const result = segmentLine([item(nfd, 50, 9)]);
    expect(result.text).toBe('\u1EBF');
  });

  it('treats an explicit space-only item as a hard word boundary', () => {
    // Gap ~0 giữa "Dự" và "án" — hình học sẽ join, nhưng item space ép tách.
    const items: SegmentItem[] = [
      { str: 'Dự', x: 50, width: 20, fontSize: 12, fontFamily: 'Noto' },
      { str: ' ', x: 70, width: 0.001, fontSize: 12, fontFamily: 'Noto', isSpace: true },
      { str: 'án', x: 70.001, width: 18, fontSize: 12, fontFamily: 'Noto' },
    ];
    expect(segmentLine(items).text).toBe('Dự án');
  });

  it('treats leading/trailing whitespace in item str as a hard boundary', () => {
    const items: SegmentItem[] = [
      { str: 'Dự ', x: 50, width: 23, fontSize: 12, fontFamily: 'Noto', edgeSpace: true },
      { str: 'án', x: 73, width: 18, fontSize: 12, fontFamily: 'Noto' },
    ];
    expect(segmentLine(items).text).toBe('Dự án');
  });

  it('keeps intra-item spaces intact', () => {
    const result = segmentLine([item('án tiêu bi', 77, 60)]);
    expect(result.text).toBe('án tiêu bi');
  });

  it('aligns gap indices after skipping space-only items', () => {
    // Token đứng sau một item space phải dùng GAP CỦA CHÍNH NÓ với token
    // liền trước (đã lọc space), không phải gap ở vị trí lệch.
    const space = WORD_SPACE_EM * FONT_SIZE;
    const items: SegmentItem[] = [
      item('a', 50, 20),
      { str: ' ', x: 70, width: 0.01, fontSize: FONT_SIZE, fontFamily: 'NotoSans', isSpace: true },
      item('word', 70.01, 24),
      item('wide', 70.01 + 24 + 3 * space, 24),
    ];
    const result = segmentLine(items);
    expect(result.text).toBe('a word wide');
    expect(result.lowConfidence).toBe(false);
  });

  it('uses the right gap for the boundary following a run of space items', () => {
    const space = WORD_SPACE_EM * FONT_SIZE;
    // "tight"+"next" gap = 0 (dính); cặp này đứng sau 2 item space liên tiếp.
    const items: SegmentItem[] = [
      item('lead', 50, 22),
      { str: ' ', x: 72, width: 0.01, fontSize: FONT_SIZE, fontFamily: 'NotoSans', isSpace: true },
      {
        str: ' ',
        x: 72.01,
        width: 0.01,
        fontSize: FONT_SIZE,
        fontFamily: 'NotoSans',
        isSpace: true,
      },
      item('tight', 72.02, 24),
      item('next', 72.02 + 24, 24),
      item('far', 72.02 + 24 + 24 + 2 * space, 24),
    ];
    expect(segmentLine(items).text).toBe('lead tightnext far');
  });
});
