import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { PDFDocument } from 'pdf-lib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app';
import { parseRateLimit } from '../../src/middleware/parse-rate-limit';
import { MAX_FILE_SIZE } from '@cv/contracts';
import {
  LLM_FALLBACK_WARNING,
  LLM_PARTIAL_WARNING,
} from '../../src/lib/parser/index';

const fixturesDir = path.join(process.cwd(), 'tests', 'fixtures');
const originalEnv = { ...process.env };
const app = createApp();

interface PdfUpload {
  name: string;
  bytes: Uint8Array;
  type: string;
}

function readFixture(name: string): Uint8Array {
  return new Uint8Array(fs.readFileSync(path.join(fixturesDir, name)));
}

function makeRequest(file?: PdfUpload) {
  const pendingRequest = request(app).post('/api/parse');
  if (!file) return pendingRequest;
  return pendingRequest.attach('file', Buffer.from(file.bytes), {
    filename: file.name,
    contentType: file.type,
  });
}

function pdfFile(
  name: string,
  bytes: Uint8Array,
  type = 'application/pdf',
): PdfUpload {
  return { name, bytes, type };
}

async function send(
  pendingRequest: ReturnType<typeof makeRequest>,
) {
  return await pendingRequest;
}

async function readJson(response: {
  body: unknown;
}): Promise<Record<string, unknown>> {
  return response.body as Record<string, unknown>;
}

beforeEach(() => {
  delete process.env.GROQ_API_KEY;
  delete process.env.GROQ_MODEL;
  delete process.env.LLM_TIMEOUT_MS;
  // The rate limiter store is shared across tests; reset local client keys so
  // the suite never trips the 20-request window.
  for (const key of ['127.0.0.1', '::ffff:127.0.0.1', '::1']) {
    void parseRateLimit.resetKey(key);
  }
});

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/parse integration', () => {
  it('uploads, extracts, and returns parsed CV data for the English fixture', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});
    const providerFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('Unexpected provider request'));
    vi.stubGlobal('fetch', providerFetch);
    const response = await send(
      makeRequest(pdfFile('sample-cv-en.pdf', readFixture('sample-cv-en.pdf'))),
    );
    expect(response.status).toBe(200);
    const json = await readJson(response);
    const data = json.data as {
      contact: { fullName: string; email: string };
      experience: Array<{ role: string; isCurrent: boolean; endDate: string }>;
      meta: {
        fileName: string;
        method: string;
        warnings: string[];
        pageCount: number;
        parsedAt: string;
      };
    };
    const meta = json.meta as { rawTextLength: number };

    expect(data.contact.fullName).toBe('Alex Morgan');
    expect(data.contact.email).toBe('alex.morgan@example.com');
    expect(data.experience[0].role).toBe('Senior Software Engineer');
    expect(data.experience[0].isCurrent).toBe(true);
    expect(data.experience[0].endDate).toBe('');
    expect(data.meta).toMatchObject({
      fileName: 'sample-cv-en.pdf',
      method: 'rules',
      warnings: [],
    });
    expect(data.meta.pageCount).toBe(1);
    expect(Number.isNaN(Date.parse(data.meta.parsedAt))).toBe(false);
    expect(meta.rawTextLength).toBeGreaterThan(500);
    expect(providerFetch).not.toHaveBeenCalled();
    const event = JSON.parse(String(log.mock.calls[0]?.[0]));
    expect(event).toMatchObject({
      event: 'parse.request',
      status: 200,
      parseMethod: 'rules',
      stagesMs: {
        upload: expect.any(Number),
        validation: expect.any(Number),
        extraction: expect.any(Number),
        parsing: expect.any(Number),
      },
    });
    expect(response.headers['x-request-id']).toBe(event.requestId);
    expect(JSON.stringify(event)).not.toContain('sample-cv-en.pdf');
    expect(JSON.stringify(event)).not.toContain('Alex Morgan');
  });

  it('returns parsed Vietnamese content with diacritics intact', async () => {
    const response = await send(
      makeRequest(pdfFile('sample-cv-vi.pdf', readFixture('sample-cv-vi.pdf'))),
    );
    expect(response.status).toBe(200);
    const json = await readJson(response);
    const data = json.data as {
      contact: { fullName: string; location: string };
      summary: string;
      experience: Array<{ startDate: string; isCurrent: boolean }>;
    };

    expect(data.contact.fullName).toBe('Nguyễn Thị Minh Anh');
    expect(data.contact.location).toBe('TP. Hồ Chí Minh, Việt Nam');
    expect(data.summary).toContain('Kỹ sư phần mềm');
    expect(data.experience[0].startDate).toBe('Tháng 3/2022');
    expect(data.experience[0].isCurrent).toBe(true);
  });

  it('accepts a browser PDF MIME fallback after validating its signature', async () => {
    const response = await send(
      makeRequest(
        pdfFile(
          'sample-cv-en.PDF',
          readFixture('sample-cv-en.pdf'),
          'application/octet-stream',
        ),
      ),
    );

    expect(response.status).toBe(200);
    expect(response.body.data.contact.fullName).toBe('Alex Morgan');
  });

  it('preserves Vietnamese filenames in the parse metadata', async () => {
    const response = await send(
      makeRequest(pdfFile('Nguyễn Văn An - CV.pdf', readFixture('sample-cv-en.pdf'))),
    );

    expect(response.status).toBe(200);
    expect(response.body.data.meta.fileName).toBe('Nguyễn Văn An - CV.pdf');
  });

  it('returns 429 RATE_LIMITED after the per-IP window limit', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      for (let requestIndex = 0; requestIndex < 20; requestIndex += 1) {
        const response = await send(makeRequest());
        expect(response.status).toBe(400);
      }
      const limited = await send(makeRequest());
      expect(limited.status).toBe(429);
      expect(limited.body.error).toMatchObject({ code: 'RATE_LIMITED' });
    } finally {
      warn.mockRestore();
    }
  });

  it('imports the Vietnamese two-column fixture with its key sections', async () => {
    const response = await send(
      makeRequest(
        pdfFile('sample-cv-messy.pdf', readFixture('sample-cv-messy.pdf')),
      ),
    );
    expect(response.status).toBe(200);
    const json = await readJson(response);
    const data = json.data as {
      contact: { fullName: string };
      experience: Array<{ role: string; company: string }>;
      education: Array<{ institution: string }>;
      additionalSections: Array<{ title: string; items: string[] }>;
    };

    expect(data.contact.fullName).toBe('Trần Quốc Bảo');
    expect(data.experience).toHaveLength(3);
    expect(data.experience[0]).toMatchObject({
      role: 'Senior Frontend Developer',
      company: 'VNG Cloud',
    });
    expect(data.education[0].institution).toBe(
      'Đại học Công nghệ - Đại học Quốc gia Hà Nội',
    );
    expect(data.additionalSections.flatMap((section) => section.items)).toContain('IELTS 7.0 (2021)');
  });

  it('returns 400 MISSING_FILE when no file is provided', async () => {
    const response = await send(makeRequest());
    expect(response.status).toBe(400);
    expect(await readJson(response)).toEqual({
      error: {
        code: 'MISSING_FILE',
        message: 'Please choose a PDF file to upload.',
      },
    });
  });

  it('returns 400 INVALID_FILE_TYPE for a non-PDF file', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const response = await send(
      makeRequest(
        pdfFile('notes.txt', new TextEncoder().encode('hello'), 'text/plain'),
      ),
    );
    expect(response.status).toBe(400);
    const json = await readJson(response);
    expect(json.error).toMatchObject({
      code: 'INVALID_FILE_TYPE',
      message: 'Only PDF files (.pdf) are supported.',
    });
    const event = JSON.parse(String(log.mock.calls[0]?.[0]));
    expect(event).toMatchObject({
      event: 'parse.request',
      status: 400,
      errorCode: 'INVALID_FILE_TYPE',
      stagesMs: { upload: expect.any(Number), validation: expect.any(Number) },
    });
    expect(JSON.stringify(event)).not.toContain('notes.txt');
  });

  it('returns 400 EMPTY_FILE for an empty PDF upload', async () => {
    const response = await send(makeRequest(pdfFile('empty.pdf', new Uint8Array())));
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'EMPTY_FILE' });
  });

  it('returns 400 INVALID_PDF_CONTENT for a fake .pdf without magic bytes', async () => {
    const response = await send(
      makeRequest(
        pdfFile('fake.pdf', new TextEncoder().encode('not a real pdf')),
      ),
    );
    expect(response.status).toBe(400);
    const json = await readJson(response);
    expect(json.error).toMatchObject({
      code: 'INVALID_PDF_CONTENT',
      message: 'This file does not appear to be a valid PDF.',
    });
  });

  it('returns 413 FILE_TOO_LARGE for a file above 5 MB', async () => {
    const oversized = new Uint8Array(MAX_FILE_SIZE + 1);
    oversized.set(new TextEncoder().encode('%PDF-1.7'));
    const response = await send(
      makeRequest(pdfFile('huge.pdf', oversized)),
    );
    expect(response.status).toBe(413);
    const json = await readJson(response);
    expect(json.error).toMatchObject({
      code: 'FILE_TOO_LARGE',
      message: 'This file is larger than 5 MB. Please upload a smaller PDF.',
    });
  });

  it('returns 422 SCANNED_PDF for an image-only PDF', async () => {
    const response = await send(
      makeRequest(
        pdfFile('sample-scanned.pdf', readFixture('sample-scanned.pdf')),
      ),
    );
    expect(response.status).toBe(422);
    const json = await readJson(response);
    expect(json.error).toMatchObject({
      code: 'SCANNED_PDF',
      message:
        'No selectable text was found. This looks like a scanned or image-only PDF. Please upload a text-based PDF.',
    });
  });

  it('rejects PDFs above the page limit before parsing text', async () => {
    const doc = await PDFDocument.create();
    for (let page = 0; page < 21; page += 1) doc.addPage();
    const response = await send(makeRequest(pdfFile('many-pages.pdf', new Uint8Array(await doc.save()))));
    expect(response.status).toBe(422);
    expect(response.body.error).toMatchObject({ code: 'TOO_MANY_PAGES' });
  });

  it('returns 422 CORRUPT_PDF for an unreadable PDF', async () => {
    const corrupt = new TextEncoder().encode('%PDF-1.7\nnot really a pdf');
    const response = await send(makeRequest(pdfFile('corrupt.pdf', corrupt)));
    expect(response.status).toBe(422);
    const json = await readJson(response);
    expect(json.error).toMatchObject({
      code: 'CORRUPT_PDF',
      message: 'Could not read this PDF. It may be corrupted.',
    });
  });

  it('returns 422 ENCRYPTED_PDF for a password-protected PDF', async () => {
    const response = await send(
      makeRequest(pdfFile('sample-encrypted.pdf', readFixture('sample-encrypted.pdf'))),
    );
    expect(response.status).toBe(422);
    expect(response.body.error).toMatchObject({
      code: 'ENCRYPTED_PDF',
      message: 'This PDF is password-protected. Remove the password and upload it again.',
    });
  });

  it('returns 422 MULTI_CV_DOCUMENT for a PDF that bundles several CVs', async () => {
    const doc = await PDFDocument.create();
    const baseLine =
      'Experienced engineer building reliable systems and leading teams across projects. ';
    for (let pageIndex = 0; pageIndex < 5; pageIndex += 1) {
      const page = doc.addPage();
      let y = 780;
      if (pageIndex === 0) {
        for (const email of [
          'alice@example.com',
          'bob@example.com',
          'carol@example.com',
        ]) {
          page.drawText(email, { x: 30, y, size: 9 });
          y -= 18;
        }
      }
      for (let lineIndex = 0; lineIndex < 28; lineIndex += 1) {
        const line = `${baseLine}${pageIndex}-${lineIndex}`.slice(0, 92);
        page.drawText(line, { x: 30, y, size: 8 });
        y -= 24;
      }
    }
    const bytes = new Uint8Array(await doc.save());

    const response = await send(
      makeRequest(pdfFile('bundle.pdf', bytes)),
    );

    expect(response.status).toBe(422);
    const json = await readJson(response);
    expect(json.error).toMatchObject({
      code: 'MULTI_CV_DOCUMENT',
      message: 'This PDF appears to contain multiple CVs. Please upload one CV per file.',
    });
  });

  it('returns a warning for short selectable text instead of calling it scanned', async () => {
    const doc = await PDFDocument.create();
    doc.addPage().drawText('Hello CV', { x: 50, y: 750, size: 12 });
    const response = await send(
      makeRequest(pdfFile('short.pdf', new Uint8Array(await doc.save()))),
    );

    expect(response.status).toBe(200);
    const json = await readJson(response);
    const data = json.data as { meta: { warnings: string[] } };
    expect(data.meta.warnings.join(' ')).toMatch(/very little selectable text/i);
  });

  it('falls back to the rule-based parser when the configured LLM fails', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});
    process.env.GROQ_API_KEY = 'test-key';
    process.env.GROQ_MODEL = 'test-model';
    process.env.LLM_TIMEOUT_MS = '500';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('private provider output', { status: 401 })),
    );

    const response = await send(
      makeRequest(pdfFile('sample-cv-en.pdf', readFixture('sample-cv-en.pdf'))),
    );
    expect(response.status).toBe(200);
    const json = await readJson(response);
    const data = json.data as {
      contact: { fullName: string };
      meta: { method: string; warnings: string[] };
    };

    expect(data.contact.fullName).toBe('Alex Morgan');
    expect(data.meta.method).toBe('rules-fallback');
    expect(data.meta.warnings).toContain(LLM_FALLBACK_WARNING);
    const event = JSON.parse(String(log.mock.calls[0]?.[0]));
    expect(event).toMatchObject({
      event: 'parse.request',
      status: 200,
      parseMethod: 'rules-fallback',
      fallbackReason: 'auth',
    });
    expect(JSON.stringify(event)).not.toContain('private provider output');
  });

  it('fills empty LLM sections from rules while keeping non-empty LLM output', async () => {
    process.env.GROQ_API_KEY = 'test-key';
    process.env.GROQ_MODEL = 'test-model';

    const llmContent = {
      contact: {
        fullName: 'Lê Minh Khôi',
        headline: 'Kỹ sư phần mềm',
        email: 'khoi@example.com',
        phone: null,
        location: 'Đắk Lắk',
        links: [],
        otherDetails: [],
      },
      summary: 'Kỹ sư phần mềm',
      experience: [],
      education: [],
      skills: [],
      projects: [],
      additionalSections: [],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(llmContent) } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const response = await send(
      makeRequest(pdfFile('sample-cv-en.pdf', readFixture('sample-cv-en.pdf'))),
    );
    expect(response.status).toBe(200);
    const json = await readJson(response);
    const data = json.data as {
      contact: { fullName: string; phone: string };
      skills: Array<{ items: string[] }>;
      projects: Array<{ name: string }>;
      meta: { method: string; warnings: string[] };
    };

    expect(data.contact.fullName).toBe('Lê Minh Khôi');
    expect(data.contact.phone).toBe('+1 415 555 0134');
    expect(data.meta.method).toBe('groq+rules');
    expect(data.skills.length).toBeGreaterThan(0);
    expect(data.projects).toHaveLength(1);
    expect(data.meta.warnings).toContain(LLM_PARTIAL_WARNING);
  });
});
