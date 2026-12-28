import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { MAX_PDF_PAGES } from '@cv/contracts';
import * as unpdf from 'unpdf';
import { extractPdfText, stripUiJunk } from '../../src/lib/pdf/extract';

vi.mock('unpdf', { spy: true });

const fixturesDir = path.join(process.cwd(), 'tests', 'fixtures');
const readFixture = (name: string) => new Uint8Array(fs.readFileSync(path.join(fixturesDir, name)));

describe('PDF text extraction', () => {
  it('returns selectable text in page order', async () => {
    const result = await extractPdfText(readFixture('sample-cv-en.pdf'));
    expect(result.text).toContain('Alex Morgan');
    expect(result.text).toContain('EXPERIENCE');
    expect(result.text).toBe(result.text.normalize('NFC'));
    expect(result.totalPages).toBe(1);
  });

  it('preserves Vietnamese diacritics in NFC form', async () => {
    const result = await extractPdfText(readFixture('sample-cv-vi.pdf'));
    expect(result.text).toContain('Nguyễn Thị Minh Anh');
    expect(result.text).toContain('Đại học Bách khoa TP. Hồ Chí Minh');
    expect(result.text).toBe(result.text.normalize('NFC'));
  });

  it('identifies a valid image-only PDF as scanned', async () => {
    await expect(extractPdfText(readFixture('sample-scanned.pdf'))).rejects.toMatchObject({
      code: 'SCANNED_PDF',
    });
  });

  it('identifies a corrupt PDF separately', async () => {
    const bytes = new TextEncoder().encode('%PDF-1.7\nnot a real pdf');
    await expect(extractPdfText(bytes)).rejects.toMatchObject({ code: 'CORRUPT_PDF' });
  });

  it('identifies a password-protected PDF separately', async () => {
    await expect(extractPdfText(readFixture('sample-encrypted.pdf'))).rejects.toMatchObject({
      code: 'ENCRYPTED_PDF',
    });
  });

  it('accepts the page limit and rejects oversized PDFs before inspection', async () => {
    const inspect = vi.mocked(unpdf.inspectPages);
    inspect.mockClear();
    const doc = await PDFDocument.create();
    for (let page = 0; page < MAX_PDF_PAGES; page += 1) {
      doc.addPage().drawText(`CV page ${page + 1}`);
    }

    await expect(extractPdfText(new Uint8Array(await doc.save()))).resolves.toMatchObject({
      totalPages: MAX_PDF_PAGES,
    });
    expect(inspect).toHaveBeenCalledTimes(1);

    doc.addPage();
    await expect(extractPdfText(new Uint8Array(await doc.save()))).rejects.toMatchObject({
      code: 'TOO_MANY_PAGES',
    });
    expect(inspect).toHaveBeenCalledTimes(1);
  });

  it('keeps short selectable text and adds a review warning', async () => {
    const doc = await PDFDocument.create();
    doc.addPage().drawText('Hello CV', { x: 50, y: 750, size: 12 });
    const result = await extractPdfText(new Uint8Array(await doc.save()));
    expect(result.text).toContain('Hello CV');
    expect(result.warnings.join(' ')).toMatch(/very little selectable text/i);
  });

  it('preserves a visually prominent heading hint from font metadata', async () => {
    const doc = await PDFDocument.create();
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const page = doc.addPage();
    page.drawText('Selected Contributions', { x: 50, y: 750, size: 16, font: bold });
    page.drawText('Led a local mentoring project.', { x: 50, y: 720, size: 10, font: regular });

    const result = await extractPdfText(new Uint8Array(await doc.save()));
    expect(result.visualHeadingHints).toContain('Selected Contributions');
  });
});

describe('stripUiJunk', () => {
  it('removes UI glyphs while preserving line structure and arrows', () => {
    expect(stripUiJunk('Menu ☰\n✉ a@b.com 📱 +84 900 000 000\n▹ Item ❤')).toBe(
      'Menu\na@b.com +84 900 000 000\nItem',
    );
    expect(stripUiJunk('Lead → Opportunity')).toBe('Lead → Opportunity');
  });
});

describe('line reconstruction from positioned text items', () => {
  async function pdfFromLines(
    lines: Array<{ text: string; x: number; y: number; extra?: string; extraX?: number }>,
  ): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (const line of lines) {
      page.drawText(line.text, { x: line.x, y: line.y, size: 12, font });
      if (line.extra) {
        page.drawText(line.extra, { x: line.extraX ?? line.x, y: line.y, size: 12, font });
      }
    }
    return new Uint8Array(await doc.save());
  }

  it('joins adjacent text runs without inserting a space', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    // "Ng" + "uy" sát nhau (gap ~0.2pt < ngưỡng 1.8pt) phải thành "Nguy".
    const ngWidth = font.widthOfTextAtSize('Ng', 12);
    page.drawText('Ng', { x: 50, y: 700, size: 12, font });
    page.drawText('uy', { x: 50 + ngWidth + 0.2, y: 700, size: 12, font });
    // "Hello" + "World" cách nhau 4pt (> ngưỡng) phải giữ dấu cách.
    const helloWidth = font.widthOfTextAtSize('Hello ', 12);
    page.drawText('Hello', { x: 50, y: 650, size: 12, font });
    page.drawText('World', { x: 50 + helloWidth + 4, y: 650, size: 12, font });
    const pdf = await doc.save();

    const extracted = await extractPdfText(new Uint8Array(pdf));
    expect(extracted.text).toContain('Nguy');
    expect(extracted.text).not.toContain('Ng uy');
    expect(extracted.text).toContain('Hello World');
  });

  it('does not split a single-column CV into fake columns', async () => {
    const lines = Array.from({ length: 10 }, (_, index) => ({
      text: `Short line number ${index} of the cv`,
      x: 50,
      y: 720 - index * 30,
    }));
    const extracted = await extractPdfText(await pdfFromLines(lines));
    const textLines = extracted.text.split('\n').filter(Boolean);
    // Mỗi dòng nguồn phải giữ nguyên một dòng; không bị tách nhầm sang lane khác.
    for (const line of lines) {
      expect(textLines).toContain(line.text);
    }
  });

  it('keeps a role and its right-aligned date on one line', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('Senior Engineer', { x: 50, y: 700, size: 12, font });
    page.drawText('Jan 2023', { x: 400, y: 700, size: 12, font });
    page.drawText('Other role here', { x: 50, y: 660, size: 12, font });
    page.drawText('Feb 2024', { x: 400, y: 660, size: 12, font });
    const pdf = await doc.save();

    const extracted = await extractPdfText(new Uint8Array(pdf));
    expect(extracted.text).toContain('Senior Engineer Jan 2023');
    expect(extracted.text).toContain('Other role here Feb 2024');
  });

  it('separates a real two-column layout into independent lanes', async () => {
    const lines = [];
    for (let index = 0; index < 4; index += 1) {
      lines.push({ text: `Left item number ${index}`, x: 50, y: 700 - index * 40 });
      lines.push({ text: `Right item number ${index}`, x: 350, y: 700 - index * 40 });
    }
    const extracted = await extractPdfText(await pdfFromLines(lines));
    const textLines = extracted.text.split('\n').filter(Boolean);
    for (let index = 0; index < 4; index += 1) {
      expect(textLines).toContain(`Left item number ${index}`);
      expect(textLines).toContain(`Right item number ${index}`);
    }
    expect(
      textLines.some((line) => line.includes('Left item') && line.includes('Right item')),
    ).toBe(false);
  });
});
