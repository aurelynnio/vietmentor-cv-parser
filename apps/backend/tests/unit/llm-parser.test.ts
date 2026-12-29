import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DATE_FORMAT_HINT,
  ParsedCvSchema,
  createEmptyContent,
  createEmptyExperience,
  validateCvContentSemantics,
} from '@cv/contracts';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { getLlmConfig, parseCvWithLlm, type LlmConfig } from '../../src/lib/parser/llm/parser';
import { sanitizeLlmContent } from '../../src/lib/parser/fallback/sanitize';
import { normalizeLlmContent } from '../../src/lib/parser/llm/normalize';
import {
  LLM_FALLBACK_WARNING,
  UNGROUNDED_NAME_WARNING,
  parseCvText,
} from '../../src/lib/parser/index';
import { extractPdfText } from '../../src/lib/pdf/extract';

const fixturesDir = path.join(process.cwd(), 'tests', 'fixtures');
const config: LlmConfig = {
  apiKey: 'test-key',
  baseUrl: 'https://api.groq.test/v1',
  model: 'openai/gpt-oss-120b',
  timeoutMs: 500,
};
const validParsedCv = ParsedCvSchema.parse({
  contact: {
    fullName: 'Lê Minh Khôi',
    headline: 'Kỹ sư phần mềm',
    email: 'khoi@example.com',
    phone: '+84 900 000 000',
    location: 'Đắk Lắk',
    links: [{ label: 'GitHub', url: 'github.com/leminhkhoi' }],
    otherDetails: ['Zalo: 0900000000'],
  },
  summary: 'Kỹ sư phần mềm.',
  experience: [
    {
      company: 'Công ty Ví Dụ',
      role: 'Kỹ sư phần mềm',
      location: 'TP. Hồ Chí Minh',
      startDate: 'Tháng 3/2024',
      endDate: null,
      isCurrent: true,
      highlights: ['Xây dựng hệ thống web.'],
    },
  ],
  education: [
    {
      institution: 'Đại học Bách khoa',
      degree: 'Kỹ sư',
      fieldOfStudy: 'Công nghệ thông tin',
      location: 'TP. Hồ Chí Minh',
      startDate: '2018',
      endDate: '2022',
      isCurrent: false,
      gpa: '3.6/4.0',
      details: ['Đồ án tốt nghiệp'],
    },
  ],
  skills: [{ category: 'Ngôn ngữ', items: ['TypeScript', 'Python'] }],
  projects: [
    {
      name: 'CV Studio',
      role: 'Developer',
      description: 'Công cụ phân tích CV.',
      technologies: ['Next.js'],
      highlights: ['Tạo bản xem trước.'],
      url: 'github.com/leminhkhoi/cv-studio',
      startDate: '2024',
      endDate: null,
      isCurrent: true,
    },
  ],
  additionalSections: [{ title: 'Certifications', items: ['AWS Cloud Practitioner'] }],
});

function jsonResponse(content: string, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status, headers });
}
const asFetch = (
  fn: (input: string | URL, init?: RequestInit) => Promise<Response>,
): typeof fetch => fn as typeof fetch;

async function readFixture(name: string): Promise<Uint8Array> {
  return new Uint8Array(fs.readFileSync(path.join(fixturesDir, name)));
}

async function makePdfWithContactLink(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  page.drawText('Jane Doe jane@example.com', { x: 50, y: 770, size: 12 });
  const annotation = doc.context.obj({
    Type: PDFName.of('Annot'),
    Subtype: PDFName.of('Link'),
    Rect: [50, 760, 180, 780],
    Border: [0, 0, 0],
    A: {
      Type: PDFName.of('Action'),
      S: PDFName.of('URI'),
      URI: PDFString.of('https://jane.example.com'),
    },
  });
  page.node.addAnnot(doc.context.register(annotation));
  return new Uint8Array(await doc.save());
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Record ids are random UUIDs, so two parses of the same text never match on
// ids. Strip them before comparing parsed content.
function withoutIds(content: unknown): unknown {
  return JSON.parse(JSON.stringify(content).replace(/"id":"[0-9a-f-]{36}"/g, '"id":""'));
}
describe('Groq configuration', () => {
  it('uses only GROQ_API_KEY and a configurable model', () => {
    expect(getLlmConfig({})).toBeNull();
    expect(getLlmConfig({ LLM_API_KEY: 'old-key' })).toBeNull();
    expect(
      getLlmConfig({ GROQ_API_KEY: 'key', GROQ_MODEL: 'model-x', LLM_TIMEOUT_MS: '9000' }),
    ).toMatchObject({
      apiKey: 'key',
      model: 'model-x',
      timeoutMs: 9000,
      baseUrl: 'https://api.groq.com/openai/v1',
    });
  });
  it('uses the strict-schema default model and caps timeout', () => {
    expect(getLlmConfig({ GROQ_API_KEY: 'key', LLM_TIMEOUT_MS: '999999' })).toMatchObject({
      model: 'openai/gpt-oss-120b',
      timeoutMs: 60000,
    });
  });
});

describe('Groq structured extraction', () => {
  it('sends strict JSON Schema and validates the returned document', async () => {
    let request: RequestInit | undefined;
    const fetchImpl = asFetch(async (_input, init) => {
      request = init;
      return jsonResponse(JSON.stringify(validParsedCv));
    });
    const result = await parseCvWithLlm('CV text', config, { fetchImpl });
    expect(result.contact.fullName).toBe('Lê Minh Khôi');
    expect(result.additionalSections[0]?.title).toBe('Certifications');
    const body = JSON.parse(String(request?.body)) as {
      model: string;
      temperature: number;
      response_format: {
        type: string;
        json_schema: { strict: boolean; schema: { additionalProperties?: boolean } };
      };
    };
    expect(body).toMatchObject({
      model: config.model,
      temperature: 0,
      response_format: {
        type: 'json_schema',
        json_schema: { strict: true, schema: { additionalProperties: false } },
      },
    });
    expect(new Headers(request?.headers).get('authorization')).toBe('Bearer test-key');
  });

  it('instructs the model to return flat string arrays in every list field', async () => {
    let request: RequestInit | undefined;
    const fetchImpl = asFetch(async (_input, init) => {
      request = init;
      return jsonResponse(JSON.stringify(validParsedCv));
    });
    await parseCvWithLlm('CV text', config, { fetchImpl });
    const body = JSON.parse(String(request?.body)) as {
      messages: Array<{ role: string; content: string }>;
      response_format: {
        json_schema: {
          schema: {
            properties: {
              additionalSections: {
                items: {
                  properties: { items: { description?: string; items?: { type?: string } } };
                };
              };
              skills: {
                items: { properties: { items: { description?: string } } };
              };
            };
          };
        };
      };
    };
    const prompt = body.messages.find((message) => message.role === 'user')?.content ?? '';
    expect(prompt).toContain('flat array of plain strings');
    expect(prompt).toContain('Never nest an array or object');
    const schema = body.response_format.json_schema.schema;
    expect(schema.properties.additionalSections.items.properties.items.description).toContain(
      'Never put arrays or objects',
    );
    expect(schema.properties.additionalSections.items.properties.items.items?.type).toBe('string');
    expect(schema.properties.skills.items.properties.items.description).toContain(
      'Never put arrays or objects',
    );
  });

  it('rejects invalid schema output without sending a repair request', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse('{"contact":{}}'));

    await expect(
      parseCvWithLlm('Original CV facts', config, { fetchImpl: asFetch(fetchImpl) }),
    ).rejects.toThrow('Groq output failed CV schema validation.');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid JSON syntax without sending a repair request', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse('not JSON'));

    await expect(parseCvWithLlm('CV', config, { fetchImpl: asFetch(fetchImpl) })).rejects.toThrow(
      'Groq returned invalid JSON.',
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('salvages surrounding text while still requiring the shared schema', async () => {
    const fetchImpl = asFetch(async () =>
      jsonResponse(`Here is the result:\n${JSON.stringify(validParsedCv)}\nDone.`),
    );
    await expect(parseCvWithLlm('CV', config, { fetchImpl })).resolves.toMatchObject({
      summary: 'Kỹ sư phần mềm.',
    });
  });

  it('does not retry a 429 or leak provider text', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { message: 'private body' } }), {
          status: 429,
          headers: { 'retry-after': '1' },
        }),
    );

    await expect(parseCvWithLlm('CV', config, { fetchImpl: asFetch(fetchImpl) })).rejects.toThrow(
      'Groq request failed (HTTP 429).',
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('does not retry a 5xx response', async () => {
    const fetchImpl = vi.fn(async () => new Response('unavailable', { status: 503 }));
    await expect(parseCvWithLlm('CV', config, { fetchImpl: asFetch(fetchImpl) })).rejects.toThrow(
      'Groq request failed (HTTP 503).',
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('does not retry a connection failure', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(parseCvWithLlm('CV', config, { fetchImpl: asFetch(fetchImpl) })).rejects.toThrow(
      'Could not connect to Groq.',
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('does not retry an unreadable response body', async () => {
    const fetchImpl = vi.fn(async () => new Response('<html>gateway</html>', { status: 200 }));
    await expect(parseCvWithLlm('CV', config, { fetchImpl: asFetch(fetchImpl) })).rejects.toThrow(
      'Groq returned an unreadable response.',
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('times out a pending provider request', async () => {
    const fetchImpl = asFetch(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
    );

    await expect(parseCvWithLlm('CV', { ...config, timeoutMs: 20 }, { fetchImpl })).rejects.toThrow(
      'Groq request timed out.',
    );
  });

  it('cancels a pending provider request when the client signal aborts', async () => {
    const controller = new AbortController();
    let started!: () => void;
    const requestStarted = new Promise<void>((resolve) => {
      started = resolve;
    });
    const fetchImpl = asFetch(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          started();
          signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
    );
    const pending = parseCvWithLlm('CV', config, {
      fetchImpl,
      signal: controller.signal,
    });

    await requestStarted;
    controller.abort();
    await expect(pending).rejects.toThrow('Groq request was cancelled.');
  });

  it('maps authentication failure to a safe error without retrying', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { message: 'private provider response' } }), {
          status: 401,
        }),
    );
    await expect(
      parseCvWithLlm('Private CV text', config, { fetchImpl: asFetch(fetchImpl) }),
    ).rejects.toThrow('Groq request failed (HTTP 401).');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe('parser orchestration and sanitation', () => {
  it('reports semantic date and current/end-date inconsistencies without rejecting the CV shape', () => {
    const content = createEmptyContent();
    content.experience.push({
      id: 'exp-1',
      role: 'Engineer',
      company: '',
      location: '',
      startDate: '2024',
      endDate: '2022',
      isCurrent: true,
      highlights: [],
    });
    const issues = validateCvContentSemantics(content, 'parse');
    expect(issues.map((issue) => issue.message)).toContain(
      'This entry is marked as current but has an end date.',
    );
    expect(issues.every((issue) => issue.severity === 'warning')).toBe(true);
  });

  it('uses rules offline and keeps certifications and language sections', async () => {
    const text =
      'Nguyễn Minh An\nEMAIL: an@example.com\nGIỚI THIỆU\nKỹ sư phần mềm.\nKINH NGHIỆM\nBackend Engineer | Example | 01/2020 – nay\n• Built APIs\nCHỨNG CHỈ\nAWS Cloud Practitioner\nNGOẠI NGỮ\nTiếng Anh: IELTS 7.5';
    const result = await parseCvText(text, {});
    expect(result.method).toBe('rules');
    expect(result.content.experience[0]?.isCurrent).toBe(true);
    expect(result.content.additionalSections.map((item) => item.title)).toContain('CHỨNG CHỈ');
    expect(result.content.additionalSections.flatMap((item) => item.items)).toContain(
      'Tiếng Anh: IELTS 7.5',
    );
    expect(result.sectionReview).toHaveLength(7);
  });

  it('returns the LLM content without filling empty fields from the rules parser', async () => {
    const text = (await extractPdfText(await readFixture('sample-cv-en.pdf'))).text;
    const sparse = {
      ...validParsedCv,
      contact: { ...validParsedCv.contact, email: null, phone: null },
      projects: [],
      skills: [],
    };
    const fetchImpl = asFetch(async () => jsonResponse(JSON.stringify(sparse)));
    vi.stubGlobal('fetch', fetchImpl);
    const result = await parseCvText(text, { GROQ_API_KEY: 'test-key' });
    expect(result.method).toBe('groq');
    // Contact LLM bỏ sót được cứu từ nguồn bằng recovery deterministic,
    // không phải từ rules parser; tên bịa (không có trong nguồn) bị thay.
    expect(result.content.contact.email).toBe('alex.morgan@example.com');
    expect(result.content.contact.phone).toBe('+1 415 555 0134');
    expect(result.content.projects).toEqual([]);
    expect(result.content.skills).toEqual([]);
    expect(result.content.contact.fullName).toBe('Alex Morgan');
    expect(result.warnings).toContain(UNGROUNDED_NAME_WARNING);
  });

  it('falls back on a provider failure and emits a review warning', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      asFetch(async () => new Response('unavailable', { status: 503 })),
    );
    const text = (await extractPdfText(await readFixture('sample-cv-en.pdf'))).text;
    const result = await parseCvText(text, { GROQ_API_KEY: 'test-key' });
    expect(result.method).toBe('rules-fallback');
    expect(result.warnings).toContain(LLM_FALLBACK_WARNING);
    expect(result.content.experience.length).toBeGreaterThan(0);
  });

  it('returns exactly the rules parser content when the LLM fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const text = (await extractPdfText(await readFixture('sample-cv-en.pdf'))).text;
    const offline = await parseCvText(text, {});
    vi.stubGlobal(
      'fetch',
      asFetch(async () => new Response('unavailable', { status: 503 })),
    );
    const failed = await parseCvText(text, { GROQ_API_KEY: 'test-key' });
    expect(failed.method).toBe('rules-fallback');
    expect(failed.warnings).toContain(LLM_FALLBACK_WARNING);
    expect(withoutIds(failed.content)).toEqual(withoutIds(offline.content));
    const flagged = failed.sectionReview.filter((flag) => flag.needsReview);
    expect(flagged.length).toBeGreaterThan(0);
    for (const flag of flagged) {
      expect(flag.reasons, flag.section).toContain(
        'The rule-based fallback was used; check this section against the original CV.',
      );
    }
  });

  it('does not report the rules fallback for an offline parse', async () => {
    const result = await parseCvText('Nguyễn Minh An\nEMAIL: an@example.com', {});
    expect(result.method).toBe('rules');
    expect(result.warnings).not.toContain(LLM_FALLBACK_WARNING);
    expect(
      result.sectionReview.every(
        (flag) =>
          !flag.reasons.some((reason) => reason.startsWith('The rule-based fallback was used')),
      ),
    ).toBe(true);
  });
  it('drops invalid contact and project URLs instead of retaining raw invalid text', () => {
    const parsed = normalizeLlmContent({
      ...validParsedCv,
      contact: {
        ...validParsedCv.contact,
        links: [
          { label: 'Bad', url: 'javascript:alert(1)' },
          { label: 'GitHub', url: 'github.com/leminhkhoi' },
        ],
      },
      projects: [
        {
          ...validParsedCv.projects[0]!,
          url: 'not a url at all',
        },
      ],
    });
    const safe = sanitizeLlmContent(
      parsed,
      'Lê Minh Khổi\nkhoi@example.com\ngithub.com/leminhkhoi',
      ['javascript:alert(1)', 'https://github.com/leminhkhoi'],
    );

    const linkUrls = safe.contact.links.map((link) => link.url);
    expect(linkUrls).toContain('github.com/leminhkhoi');
    expect(linkUrls).not.toContain('javascript:alert(1)');
    expect(linkUrls.every((url) => !url.toLowerCase().startsWith('javascript:'))).toBe(true);
    expect(safe.projects[0]?.url).toBe('');
  });

  it('filters out ungrounded contact links', () => {
    const parsed = normalizeLlmContent({
      ...validParsedCv,
      contact: { ...validParsedCv.contact, links: [{ label: 'Website', url: 'body.example.com' }] },
      education: [
        {
          institution: 'Example University',
          degree: 'BSc',
          fieldOfStudy: 'CS',
          location: null,
          startDate: '2020',
          endDate: '2022',
          isCurrent: false,
          gpa: null,
          details: ['Thesis'],
        },
        {
          institution: 'Example University',
          degree: null,
          fieldOfStudy: null,
          location: null,
          startDate: null,
          endDate: null,
          isCurrent: false,
          gpa: null,
          details: ['Honors'],
        },
      ],
    });
    const safe = sanitizeLlmContent(
      parsed,
      'Jane Doe\nEmail: jane@example.com\nExperience\nUsed body.example.com in a project.',
    );
    expect(safe.contact.links).toEqual([]);
    expect(safe.education).toHaveLength(2);
    expect(safe.education.map((entry) => entry.details)).toEqual([['Thesis'], ['Honors']]);
  });

  it('reports invalid date formats for each field even when the other date is empty or current', () => {
    const content = createEmptyContent();
    content.experience = [
      {
        ...createEmptyExperience(),
        id: 'exp-1',
        startDate: 'sometime',
        endDate: '',
        isCurrent: false,
      },
      {
        ...createEmptyExperience(),
        id: 'exp-2',
        startDate: 'Jan 2023',
        endDate: 'next year',
        isCurrent: false,
      },
      {
        ...createEmptyExperience(),
        id: 'exp-3',
        startDate: 'Jan 2023',
        endDate: 'next year',
        isCurrent: true,
      },
      {
        ...createEmptyExperience(),
        id: 'exp-4',
        startDate: '',
        endDate: 'next year',
        isCurrent: false,
      },
      {
        ...createEmptyExperience(),
        id: 'exp-5',
        startDate: 'Jan 2023',
        endDate: 'Present',
        isCurrent: false,
      },
    ];

    const parseIssues = validateCvContentSemantics(content, 'parse');
    expect(parseIssues).toContainEqual({
      section: 'experience',
      field: 'startDate',
      entryId: 'exp-1',
      message: DATE_FORMAT_HINT,
      severity: 'warning',
    });
    expect(parseIssues).toContainEqual({
      section: 'experience',
      field: 'endDate',
      entryId: 'exp-2',
      message: DATE_FORMAT_HINT,
      severity: 'warning',
    });
    expect(parseIssues).toContainEqual({
      section: 'experience',
      field: 'endDate',
      entryId: 'exp-3',
      message: DATE_FORMAT_HINT,
      severity: 'warning',
    });
    expect(parseIssues).toContainEqual({
      section: 'experience',
      field: 'endDate',
      entryId: 'exp-4',
      message: DATE_FORMAT_HINT,
      severity: 'warning',
    });
    expect(parseIssues.some((issue) => issue.entryId === 'exp-5')).toBe(false);

    const editIssues = validateCvContentSemantics(content, 'edit');
    expect(editIssues).toContainEqual({
      section: 'experience',
      field: 'startDate',
      entryId: 'exp-1',
      message: DATE_FORMAT_HINT,
      severity: 'error',
    });
    expect(editIssues.some((issue) => issue.entryId === 'exp-5')).toBe(false);

    const future = createEmptyContent();
    future.experience = [
      {
        ...createEmptyExperience(),
        id: 'future-1',
        startDate: '2099',
        endDate: '',
        isCurrent: false,
      },
    ];
    const futureIssues = validateCvContentSemantics(future, 'edit');
    expect(
      futureIssues.find(
        (issue) =>
          issue.entryId === 'future-1' &&
          issue.field === 'dateRange' &&
          issue.message.includes('far in the future'),
      ),
    ).toMatchObject({
      severity: 'warning',
    });
    expect(futureIssues.some((issue) => issue.severity === 'error')).toBe(false);
  });

  it('does not report missing contact details when headline, location, or other details exist', async () => {
    const cases = [
      {
        text: 'Kỹ sư phần mềm',
        verify: (contact: Awaited<ReturnType<typeof parseCvText>>['content']['contact']) =>
          expect(contact.headline).toBe('Kỹ sư phần mềm'),
      },
      {
        text: 'TP. Hồ Chí Minh, Việt Nam',
        verify: (contact: Awaited<ReturnType<typeof parseCvText>>['content']['contact']) =>
          expect(contact.location).toBe('TP. Hồ Chí Minh, Việt Nam'),
      },
      {
        text: 'Telegram: @janedoe',
        verify: (contact: Awaited<ReturnType<typeof parseCvText>>['content']['contact']) =>
          expect(contact.otherDetails).toEqual(['Telegram: @janedoe']),
      },
    ];

    for (const { text, verify } of cases) {
      const result = await parseCvText(text, {});
      expect(result.content.contact.fullName).toBe('');
      expect(result.content.contact.email).toBe('');
      expect(result.content.contact.phone).toBe('');
      expect(result.content.contact.links).toEqual([]);
      verify(result.content.contact);
      const contactReview = result.sectionReview.find((flag) => flag.section === 'contact');
      expect(contactReview?.reasons, text).not.toContain('No contact details were identified.');
    }
  });
});

describe('PDF fixtures', () => {
  it('extracts Vietnamese columns without interleaving the sidebar and main column', async () => {
    const extracted = await extractPdfText(await readFixture('sample-cv-messy.pdf'));
    expect(extracted.text).toContain('CHỨNG CHỈ');
    expect(extracted.text).toContain('KINH NGHIỆM LÀM VIỆC');
    expect(extracted.text.indexOf('CHỨNG CHỈ')).toBeLessThan(
      extracted.text.indexOf('KINH NGHIỆM LÀM VIỆC'),
    );
    expect(extracted.links).toEqual([]);
  });

  it('extracts Vietnamese accents and preserved date text', async () => {
    const extracted = await extractPdfText(await readFixture('sample-cv-vi.pdf'));
    expect(extracted.text).toContain('Nguyễn Thị Minh Anh');
    expect(extracted.text).toContain('Tháng 3/2022 - Hiện tại');
    expect(extracted.text).toContain('CHỨNG CHỈ & NĂNG LỰC KHÁC');
  });

  it('extracts only contact-area link annotations from the first page', async () => {
    const extracted = await extractPdfText(await makePdfWithContactLink());
    expect(extracted.links).toContain('https://jane.example.com/');
  });
});
