import { extractLinkItems, extractTextItems, getDocumentProxy, inspectPages } from 'unpdf';
import { MAX_EXTRACTED_TEXT_CHARS, MAX_PDF_PAGES } from '@cv/contracts';
import { LOW_TEXT_WARNING_THRESHOLD } from '../constants';
import { PdfExtractionError } from './errors';
import { DEFAULT_SEGMENTATION_TUNING, segmentLine, type SegmentationTuning } from './segmenting';
import type { PdfExtractionResult } from './types';

export { PDF_ERROR_MESSAGES, PdfExtractionError } from './errors';
export type { PdfExtractionErrorCode } from './errors';
export type { PdfExtractionResult } from './types';

export interface PdfExtractionOptions {
  /** Huỷ giữa các bước nếu client ngắt kết nối. */
  signal?: AbortSignal;
  /** Ghi đè ngưỡng segmentation (mặc định lấy từ DEFAULT_SEGMENTATION_TUNING). */
  segmentation?: Partial<SegmentationTuning>;
}

type TextItem = Awaited<ReturnType<typeof extractTextItems>>['items'][number][number];
type RawTextItem = TextItem & { rawStr: string };
type PositionedLine = {
  y: number;
  x: number;
  width: number;
  lane: 'left' | 'right' | 'full';
  text: string;
  fontSize: number;
  fontFamily: string;
  isBold: boolean;
  /** Có ít nhất một ranh giới từ segmentation không quyết định chắc chắn. */
  lowConfidence: boolean;
};
const MAX_IMAGE_PIXELS = 16_777_216;

function groupLines(
  items: TextItem[],
  gutter: number | null,
  pageWidth: number,
  segmentation: Readonly<SegmentationTuning>,
): PositionedLine[] {
  const usable: RawTextItem[] = items
    .filter((item) => item.str.trim().length > 0 || /\s/.test(item.str))
    .map((item) => ({
      ...item,
      rawStr: item.str,
      str: item.str.replace(/\s+/g, ' ').trim(),
    }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Array<{ y: number; lane: PositionedLine['lane']; items: RawTextItem[] }> = [];

  for (const item of usable) {
    const tolerance = Math.max(2, Math.min(item.height, item.fontSize || item.height) * 0.45);
    const lane: PositionedLine['lane'] =
      gutter === null
        ? 'full'
        : item.width > pageWidth * 0.5
          ? 'full'
          : item.x + item.width / 2 < gutter
            ? 'left'
            : 'right';
    let line = lines.find(
      (candidate) => candidate.lane === lane && Math.abs(candidate.y - item.y) <= tolerance,
    );
    if (!line) {
      line = { y: item.y, lane, items: [] };
      lines.push(line);
    }
    line.items.push(item);
  }

  return lines
    .map(({ y, lane, items: row }) => {
      row.sort((a, b) => a.x - b.x);
      // Tín hiệu khoảng trắng TƯỜNG MINH từ PDF: item chỉ chứa space hoặc
      // str có space đầu/cuối = ranh giới từ, segmenting dùng trước hình học.
      const segment = segmentLine(
        row.map((item) => ({
          str: item.str,
          x: item.x,
          width: item.width,
          fontSize: item.fontSize || 0,
          fontFamily: item.fontFamily,
          isSpace: item.str.trim().length === 0,
          edgeSpace: /\s$/.test(item.rawStr) || /^\s/.test(item.rawStr),
        })),
        segmentation,
      );
      const text = segment.text.replace(/\s+/g, ' ').trim();
      return {
        y,
        x: Math.min(...row.map((item) => item.x)),
        width:
          Math.max(...row.map((item) => item.x + item.width)) -
          Math.min(...row.map((item) => item.x)),
        lane,
        text,
        fontSize: Math.max(...row.map((item) => item.fontSize || 0)),
        fontFamily: [...new Set(row.map((item) => item.fontFamily).filter(Boolean))].join(' '),
        isBold: row.some((item) => /(?:bold|semibold|demi|heavy|black)/i.test(item.fontFamily)),
        lowConfidence: segment.lowConfidence,
      };
    })
    .sort((a, b) => b.y - a.y || a.x - b.x);
}

function median(values: number[]): number {
  const sorted = values.filter((value) => value > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
    : (sorted[middle] ?? 0);
}

function getVisualHeadingHints(lines: PositionedLine[]): string[] {
  const bodyFontSize = median(lines.filter((line) => !line.isBold).map((line) => line.fontSize));
  if (bodyFontSize === 0) return [];

  return lines
    .filter((line) => {
      const words = line.text.split(/\s+/);
      if (line.text.length > 64 || words.length > 9 || /[.!?]$/.test(line.text)) return false;
      if (/@|https?:\/\/|www\.|\d{3,}|^[•▪◦●○‣⁃➢➣➤→*·+\-–—]/i.test(line.text)) return false;
      return line.fontSize >= bodyFontSize * (line.isBold ? 1.08 : 1.2);
    })
    .map((line) => line.text);
}

function findColumnGutter(items: TextItem[]): number | null {
  const ordinary = items.filter((item) => item.str.trim() && item.width > 0);
  if (ordinary.length < 8) return null;
  const pageLeft = Math.min(...ordinary.map((item) => item.x));
  const pageRight = Math.max(...ordinary.map((item) => item.x + item.width));
  const pageWidth = pageRight - pageLeft;
  if (!Number.isFinite(pageWidth) || pageWidth <= 0) return null;

  const occupancy = Array.from({ length: 100 }, () => 0);
  for (const item of ordinary) {
    if (item.width > pageWidth * 0.5) continue;
    const left = Math.max(0, Math.floor(((item.x - pageLeft) / pageWidth) * 100));
    const right = Math.min(99, Math.ceil(((item.x + item.width - pageLeft) / pageWidth) * 100));
    for (let bin = left; bin <= right; bin += 1) occupancy[bin] += 1;
  }

  let bestStart = -1;
  let bestEnd = -1;
  for (let index = 0; index < occupancy.length;) {
    if (occupancy[index] !== 0) {
      index += 1;
      continue;
    }
    const start = index;
    while (index < occupancy.length && occupancy[index] === 0) index += 1;
    const end = index - 1;
    if (end - start > bestEnd - bestStart) {
      bestStart = start;
      bestEnd = end;
    }
  }

  if (bestEnd - bestStart < 5) return null;
  const gutter = pageLeft + ((bestStart + bestEnd) / 2 / 100) * pageWidth;
  const leftCount = ordinary.filter((item) => item.x + item.width / 2 < gutter).length;
  const rightCount = ordinary.filter((item) => item.x + item.width / 2 > gutter).length;
  return leftCount >= 3 && rightCount >= 3 ? gutter : null;
}

function reconstructPage(
  items: TextItem[],
  segmentation: Readonly<SegmentationTuning>,
): {
  text: string;
  visualHeadingHints: string[];
  uncertainLines: number;
} {
  const gutter = findColumnGutter(items);
  const pageWidth =
    Math.max(...items.map((item) => item.x + item.width)) -
    Math.min(...items.map((item) => item.x));
  const lines = groupLines(items, gutter, pageWidth, segmentation);
  const visualHeadingHints = getVisualHeadingHints(lines);
  const uncertainLines = lines.filter((line) => line.lowConfidence).length;
  if (gutter === null) {
    return {
      text: lines.map((line) => line.text).join('\n'),
      visualHeadingHints,
      uncertainLines,
    };
  }

  const spanning = lines.filter((line) => line.lane === 'full');
  const boundaries = spanning.map((line) => line.y).sort((a, b) => b - a);
  const segments: Array<{ top: number; bottom: number; heading?: PositionedLine }> = [];
  let top = Number.POSITIVE_INFINITY;
  for (const heading of spanning) {
    segments.push({ top, bottom: heading.y, heading });
    top = heading.y;
  }
  segments.push({ top, bottom: Number.NEGATIVE_INFINITY });
  if (boundaries.length === 0)
    segments.splice(0, segments.length, { top, bottom: Number.NEGATIVE_INFINITY });

  const output: string[] = [];
  for (const segment of segments) {
    const inSegment = lines.filter(
      (line) => line.y < segment.top && line.y > segment.bottom && !spanning.includes(line),
    );
    const left = inSegment.filter((line) => line.lane === 'left').map((line) => line.text);
    const right = inSegment.filter((line) => line.lane === 'right').map((line) => line.text);
    if (left.length) output.push(left.join('\n'));
    if (right.length) output.push(right.join('\n'));
    if (segment.heading) output.push(segment.heading.text);
  }
  return {
    text: output.filter(Boolean).join('\n'),
    visualHeadingHints,
    uncertainLines,
  };
}

function isEncryptedPdf(error: unknown): boolean {
  return error instanceof Error && /password|encrypted/i.test(`${error.name} ${error.message}`);
}

// Ký hiệu UI của web CV (hamburger, bullet trang trí, icon liên hệ, heart...)
// không thuộc nội dung CV; giữ lại chỉ gây nhiễu cho LLM và bộ dò contact.
const UI_JUNK_PATTERN = /[\p{Extended_Pictographic}\u2630\u25B9\u25B8]/gu;

/** Cảnh báo khi segmentation không quyết định chắc chắn được ranh giới từ. */
export const SEGMENTATION_WARNING =
  'Some word boundaries in the extracted text could not be determined with certainty. Please review the parsed CV against the original.';

/**
 * Loại bỏ ký hiệu UI ra khỏi văn bản trích xuất, giữ nguyên cấu trúc dòng.
 * @param value - Văn bản có thể chứa ký hiệu UI.
 * @returns Văn bản đã lọc, khoảng trắng trong mỗi dòng được chuẩn hoá.
 */
export function stripUiJunk(value: string): string {
  UI_JUNK_PATTERN.lastIndex = 0;
  return value
    .replace(UI_JUNK_PATTERN, '')
    .split('\n')
    .map((line) => line.replace(/[^\S\n]{2,}/g, ' ').trim())
    .join('\n');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  const error = new Error('PDF extraction was cancelled.');
  error.name = 'AbortError';
  throw error;
}

export async function extractPdfText(
  data: Uint8Array,
  options: PdfExtractionOptions = {},
): Promise<PdfExtractionResult> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  const segmentation: Readonly<SegmentationTuning> = {
    ...DEFAULT_SEGMENTATION_TUNING,
    ...options.segmentation,
  };
  try {
    throwIfAborted(options.signal);
    pdf = await getDocumentProxy(data, {
      maxImageSize: MAX_IMAGE_PIXELS,
    });
    throwIfAborted(options.signal);
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new PdfExtractionError('TOO_MANY_PAGES');
    }
    const inspection = await inspectPages(pdf);
    throwIfAborted(options.signal);

    const [textResult, linkResult] = await Promise.all([
      extractTextItems(pdf),
      extractLinkItems(pdf),
    ]);
    throwIfAborted(options.signal);
    const pages = textResult.items.map((items) => {
      throwIfAborted(options.signal);
      return reconstructPage(items, segmentation);
    });
    const text = stripUiJunk(
      pages
        .map((page) => page.text)
        .join('\n\n')
        .normalize('NFC'),
    );
    if (text.length > MAX_EXTRACTED_TEXT_CHARS) {
      throw new PdfExtractionError('TEXT_TOO_LONG');
    }

    const visibleChars = inspection.pages.reduce(
      (total, page) => total + page.textLength - page.invisibleTextLength,
      0,
    );
    const scanLikePages = inspection.pages.filter(
      (page) =>
        page.textLength - page.invisibleTextLength < LOW_TEXT_WARNING_THRESHOLD &&
        page.imageCoverage > 0.35,
    );
    if (!/\p{L}|\p{N}/u.test(text) || visibleChars === 0) {
      throw new PdfExtractionError('SCANNED_PDF');
    }

    const warnings: string[] = [];
    if (scanLikePages.length > 0) {
      warnings.push(
        `${scanLikePages.length} page(s) appear to be scanned images and may need review.`,
      );
    }
    if (text.length < LOW_TEXT_WARNING_THRESHOLD) {
      warnings.push(
        `Very little selectable text was found (${text.length} characters). Please review the parsed sections carefully.`,
      );
    }
    const uncertainLines = pages.reduce((total, page) => total + page.uncertainLines, 0);
    if (uncertainLines > 0) {
      warnings.push(SEGMENTATION_WARNING);
    }

    throwIfAborted(options.signal);
    const firstPage = await pdf.getPage(1);
    const firstPageHeight = firstPage.view[3] - firstPage.view[1];
    const links = (linkResult.links[0] ?? [])
      .filter((link) => link.bounds.y + link.bounds.height >= firstPageHeight * 0.6)
      .map((link) => link.url)
      .filter((url): url is string => Boolean(url));
    return {
      text,
      totalPages: inspection.totalPages,
      rawTextLength: text.length,
      warnings,
      links,
      visualHeadingHints: pages
        .flatMap((page) => page.visualHeadingHints)
        .map(stripUiJunk)
        .filter(Boolean),
    };
  } catch (error) {
    if (options.signal?.aborted) throw error;
    if (error instanceof PdfExtractionError) throw error;
    throw new PdfExtractionError(isEncryptedPdf(error) ? 'ENCRYPTED_PDF' : 'CORRUPT_PDF');
  } finally {
    if (pdf) {
      try {
        await pdf.loadingTask.destroy();
      } catch (error) {
        const errorName = error instanceof Error ? error.name : 'UnknownError';
        console.warn(`[pdf] Resource cleanup failed (${errorName}).`);
      }
    }
  }
}
