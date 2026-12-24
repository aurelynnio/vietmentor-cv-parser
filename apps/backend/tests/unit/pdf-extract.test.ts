import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { extractPdfText } from '../../src/lib/pdf-extract';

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
    await expect(extractPdfText(readFixture('sample-scanned.pdf')))
      .rejects.toMatchObject({ code: 'SCANNED_PDF' });
  });

  it('identifies a corrupt PDF separately', async () => {
    const bytes = new TextEncoder().encode('%PDF-1.7\nnot a real pdf');
    await expect(extractPdfText(bytes)).rejects.toMatchObject({ code: 'CORRUPT_PDF' });
  });

  it('identifies a password-protected PDF separately', async () => {
    await expect(extractPdfText(readFixture('sample-encrypted.pdf')))
      .rejects.toMatchObject({ code: 'ENCRYPTED_PDF' });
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
