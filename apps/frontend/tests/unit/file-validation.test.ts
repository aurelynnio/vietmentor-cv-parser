import { describe, expect, it } from 'vitest';
import {
  FILE_ERROR_MESSAGES,
  MAX_FILE_SIZE,
} from '@cv/contracts';
import { formatFileSize, validatePdfFile } from '@/lib/file-validation';

const encoder = new TextEncoder();
const validHeader = encoder.encode('%PDF-1.7\n');

function makeFile(name: string, type: string, bytes: Uint8Array): File {
  return new File([bytes.slice()], name, { type });
}

describe('file validation', () => {
  it('accepts a valid PDF file', async () => {
    const result = await validatePdfFile(
      makeFile('cv.pdf', 'application/pdf', validHeader),
    );
    expect(result).toEqual({ ok: true });
  });

  it('accepts an uppercase .PDF extension with an empty or generic MIME type', async () => {
    const uppercase = await validatePdfFile(
      makeFile('CV_Sample.PDF', '', validHeader),
    );
    expect(uppercase).toEqual({ ok: true });

    const generic = await validatePdfFile(
      makeFile('CV_Sample.PDF', 'application/octet-stream', validHeader),
    );
    expect(generic).toEqual({ ok: true });
  });

  it('rejects wrong extensions and MIME types', async () => {
    const wrongExtension = await validatePdfFile(
      makeFile('cv.txt', 'application/pdf', validHeader),
    );
    expect(wrongExtension).toMatchObject({
      ok: false,
      code: 'INVALID_FILE_TYPE',
      status: 400,
      message: FILE_ERROR_MESSAGES.INVALID_FILE_TYPE,
    });

    const wrongMime = await validatePdfFile(
      makeFile('cv.pdf', 'text/plain', validHeader),
    );
    expect(wrongMime).toMatchObject({
      ok: false,
      code: 'INVALID_FILE_TYPE',
      status: 400,
    });
  });

  it('rejects files larger than 5 MB before upload', async () => {
    const result = await validatePdfFile(
      makeFile('huge.pdf', 'application/pdf', new Uint8Array(MAX_FILE_SIZE + 1)),
    );
    expect(result).toMatchObject({
      ok: false,
      code: 'FILE_TOO_LARGE',
      message: FILE_ERROR_MESSAGES.FILE_TOO_LARGE,
    });
  });

  it('rejects a disguised .pdf without %PDF- magic bytes', async () => {
    const result = await validatePdfFile(
      makeFile('fake.pdf', 'application/pdf', encoder.encode('not a pdf')),
    );
    expect(result).toMatchObject({
      ok: false,
      code: 'INVALID_PDF_CONTENT',
      status: 400,
      message: FILE_ERROR_MESSAGES.INVALID_PDF_CONTENT,
    });
  });

  it('finds %PDF- within the first 1024 bytes, including a leading offset', async () => {
    const bytes = new Uint8Array(2048);
    bytes.set(validHeader, 600);
    const result = await validatePdfFile(
      makeFile('offset.pdf', 'application/pdf', bytes),
    );
    expect(result).toEqual({ ok: true });

    const tooLate = new Uint8Array(2048);
    tooLate.set(validHeader, 1021);
    const tooLateResult = await validatePdfFile(
      makeFile('too-late.pdf', 'application/pdf', tooLate),
    );
    expect(tooLateResult).toMatchObject({
      ok: false,
      code: 'INVALID_PDF_CONTENT',
    });
  });

  it('formats file sizes for display', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(184 * 1024)).toBe('184 KB');
    expect(formatFileSize(1.2 * 1024 * 1024)).toBe('1.2 MB');
  });
});
