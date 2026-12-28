import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { PDFFont, PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { extractPdfText } from '../../src/lib/pdf/extract';

const fontPath = path.join(
  process.cwd(),
  '..',
  'frontend',
  'public',
  'fonts',
  'NotoSans-Regular.ttf',
);

async function docWithVietFont(): Promise<{ doc: PDFDocument; font: PDFFont; page: PDFPage }> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fs.readFileSync(fontPath));
  const page = doc.addPage([600, 800]);
  return { doc, font, page };
}

/** Vẽ từng ký tự thành text item riêng, cursor chạy theo width thật. */
function drawCharByChar(
  page: PDFPage,
  font: PDFFont,
  text: string,
  startX: number,
  y: number,
  intraGap: number,
  wordGap: number,
  size = 12,
): void {
  let cursor = startX;
  for (const char of text) {
    if (char === ' ') {
      cursor += font.widthOfTextAtSize(' ', size) + wordGap;
      continue;
    }
    page.drawText(char, { x: cursor, y, size, font });
    cursor += font.widthOfTextAtSize(char, size) + intraGap;
  }
}

describe('PDF-level segmentation (synthetic fixtures)', () => {
  it('reconstructs a Vietnamese word split into per-character items', async () => {
    const { doc, font, page } = await docWithVietFont();
    // "thiết" các ký tự sát nhau (gap 0), space thật trước "kế".
    drawCharByChar(page, font, 'thiết kế', 50, 700, 0, 0);
    const extracted = await extractPdfText(new Uint8Array(await doc.save()));
    expect(extracted.text).toContain('thiết kế');
    expect(extracted.text).not.toContain('thiế t k ế');
  });

  it('reconstructs a Vietnamese word split with small letter-spacing', async () => {
    const { doc, font, page } = await docWithVietFont();
    // gap 1.2pt trong từ (gNorm≈0.36 → vẫn dính), space 3.2pt giữa từ.
    drawCharByChar(page, font, 'Nguyễn Văn A', 50, 700, 0, 1.2);
    const extracted = await extractPdfText(new Uint8Array(await doc.save()));
    expect(extracted.text).toContain('Nguyễn Văn A');
  });

  it('keeps a real two-word sequence separated', async () => {
    const { doc, font, page } = await docWithVietFont();
    drawCharByChar(page, font, 'Hà Nội', 50, 700, 0, 0);
    const extracted = await extractPdfText(new Uint8Array(await doc.save()));
    expect(extracted.text).toContain('Hà Nội');
  });

  it('joins English fragments but keeps words apart', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('Hel', { x: 50, y: 700, size: 12, font });
    page.drawText('lo', {
      x: 50 + font.widthOfTextAtSize('Hel', 12) + 0.2,
      y: 700,
      size: 12,
      font,
    });
    page.drawText('World', { x: 110, y: 700, size: 12, font });
    const extracted = await extractPdfText(new Uint8Array(await doc.save()));
    expect(extracted.text).toContain('Hello World');
  });

  it('keeps tech tokens like Node.js intact when split into runs', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('Node', { x: 50, y: 700, size: 12, font });
    page.drawText('.', { x: 50 + font.widthOfTextAtSize('Node', 12), y: 700, size: 12, font });
    page.drawText('js', { x: 50 + font.widthOfTextAtSize('Node.', 12), y: 700, size: 12, font });
    page.drawText('Express', { x: 120, y: 700, size: 12, font });
    const extracted = await extractPdfText(new Uint8Array(await doc.save()));
    expect(extracted.text).toContain('Node.js');
    expect(extracted.text).toContain('Express');
  });

  it('keeps company name and right-aligned date on one line with a space', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('MISA PLUS', { x: 50, y: 700, size: 12, font });
    page.drawText('08/2023 - 05/2024', { x: 400, y: 700, size: 12, font });
    const extracted = await extractPdfText(new Uint8Array(await doc.save()));
    expect(extracted.text).toContain('MISA PLUS 08/2023 - 05/2024');
  });

  it('does not fuse numbers and words at normal spacing', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('Media', { x: 50, y: 700, size: 12, font });
    page.drawText('47', {
      x: 50 + font.widthOfTextAtSize('Media ', 12) + 2,
      y: 700,
      size: 12,
      font,
    });
    const extracted = await extractPdfText(new Uint8Array(await doc.save()));
    expect(extracted.text).toContain('Media 47');
    expect(extracted.text).not.toContain('Media47');
  });

  it('keeps email labels and addresses apart', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('Email:', { x: 50, y: 700, size: 12, font });
    page.drawText('john@example.com', { x: 95, y: 700, size: 12, font });
    const extracted = await extractPdfText(new Uint8Array(await doc.save()));
    expect(extracted.text).toContain('Email: john@example.com');
  });
});
