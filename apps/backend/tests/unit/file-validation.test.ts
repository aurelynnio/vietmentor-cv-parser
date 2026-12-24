import { describe, expect, it } from 'vitest';
import { validateFileMeta } from '../../src/lib/file-validation';
import {
  FILE_ERROR_MESSAGES,
  hasPdfMagicBytes,
  MAX_FILE_SIZE,
} from '@cv/contracts';

describe('API file validation', () => {
  it('accepts a PDF at the configured upload limit', () => {
    expect(
      validateFileMeta({
        name: 'cv.pdf',
        type: 'application/pdf',
        size: MAX_FILE_SIZE,
      }),
    ).toEqual({ ok: true });
  });

  it('accepts uppercase extensions and mobile PDF MIME fallbacks', () => {
    for (const type of ['application/pdf', '', 'application/octet-stream']) {
      expect(
        validateFileMeta({ name: 'CV_SAMPLE.PDF', type, size: 100 }),
      ).toEqual({ ok: true });
    }
  });

  it('rejects files larger than 5 MiB with a 413 result', () => {
    expect(
      validateFileMeta({
        name: 'large.pdf',
        type: 'application/pdf',
        size: MAX_FILE_SIZE + 1,
      }),
    ).toMatchObject({
      ok: false,
      code: 'FILE_TOO_LARGE',
      status: 413,
      message: FILE_ERROR_MESSAGES.FILE_TOO_LARGE,
    });
  });

  it('rejects a non-PDF filename or MIME type', () => {
    expect(
      validateFileMeta({
        name: 'cv.txt',
        type: 'text/plain',
        size: 100,
      }),
    ).toMatchObject({
      ok: false,
      code: 'INVALID_FILE_TYPE',
      status: 400,
    });

    expect(
      validateFileMeta({ name: 'cv.pdf', type: 'text/plain', size: 100 }),
    ).toMatchObject({ ok: false, code: 'INVALID_FILE_TYPE', status: 400 });
  });

  it('finds the PDF signature only within the first 1024 bytes', () => {
    const valid = new Uint8Array(2048);
    valid.set(new TextEncoder().encode('%PDF-1.7'), 600);
    expect(hasPdfMagicBytes(valid)).toBe(true);

    const lastValidOffset = new Uint8Array(1024);
    lastValidOffset.set(new TextEncoder().encode('%PDF-'), 1019);
    expect(hasPdfMagicBytes(lastValidOffset)).toBe(true);

    const tooLate = new Uint8Array(2048);
    tooLate.set(new TextEncoder().encode('%PDF-1.7'), 1021);
    expect(hasPdfMagicBytes(tooLate)).toBe(false);
  });
});
