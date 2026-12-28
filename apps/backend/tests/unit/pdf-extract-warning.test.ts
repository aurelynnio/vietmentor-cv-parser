import { describe, expect, it, vi } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { extractPdfText, SEGMENTATION_WARNING } from '../../src/lib/pdf/extract';

// pdf.js tự gộp/chen space trước khi segmenter nhìn thấy (đã probe), nên
// biên mơ hồ không tạo được một cách tin cậy bằng PDF tổng hợp. Test này
// mock segmentLine để kiểm tra đúng phần WIRING: lowConfidence → warnings.
vi.mock('../../src/lib/pdf/segmenting', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/pdf/segmenting')>();
  return {
    ...actual,
    segmentLine: (items: Parameters<typeof actual.segmentLine>[0]) => ({
      ...actual.segmentLine(items),
      lowConfidence: true,
    }),
  };
});

describe('segmentation warning wiring', () => {
  it('surfaces SEGMENTATION_WARNING when a line has uncertain boundaries', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('Jane Doe', { x: 50, y: 700, size: 12, font });

    const result = await extractPdfText(new Uint8Array(await doc.save()));
    expect(result.warnings).toContain(SEGMENTATION_WARNING);
  });
});
