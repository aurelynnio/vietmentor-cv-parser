import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  COVERAGE_WARNING,
  LLM_FALLBACK_WARNING,
  UNGROUNDED_NAME_WARNING,
  parseCvText,
} from '../../src/lib/parser/index';
import * as fallbackParse from '../../src/lib/parser/fallback/parse';

vi.mock('../../src/lib/parser/fallback/parse', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/parser/fallback/parse')>();
  return { ...actual, parseCvWithRules: vi.fn(actual.parseCvWithRules) };
});

const asFetch = (
  fn: (input: string | URL, init?: RequestInit) => Promise<Response>,
): typeof fetch => fn as typeof fetch;

function groqFetch(content: unknown): typeof fetch {
  return asFetch(
    async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
  );
}

const shortCvText = ['Jane Doe', 'jane@example.com', 'EXPERIENCE', 'Engineer.'].join('\n');

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('LLM orchestration', () => {
  it('does not run the rules parser when the LLM succeeds', async () => {
    const spy = vi.mocked(fallbackParse.parseCvWithRules);
    spy.mockClear();
    vi.stubGlobal(
      'fetch',
      groqFetch({
        contact: {
          fullName: 'Jane Doe',
          headline: null,
          email: 'jane@example.com',
          phone: null,
          location: null,
          links: [],
          otherDetails: [],
        },
        summary: null,
        experience: [],
        education: [],
        skills: [],
        projects: [],
        additionalSections: [],
      }),
    );

    const result = await parseCvText(shortCvText, { GROQ_API_KEY: 'test-key' });
    expect(result.method).toBe('groq');
    expect(spy).not.toHaveBeenCalled();
  });

  it('runs the rules parser only for the fallback path', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const spy = vi.mocked(fallbackParse.parseCvWithRules);
    spy.mockClear();
    vi.stubGlobal(
      'fetch',
      asFetch(async () => new Response('unavailable', { status: 503 })),
    );

    const result = await parseCvText(shortCvText, { GROQ_API_KEY: 'test-key' });
    expect(result.method).toBe('rules-fallback');
    expect(result.warnings).toContain(LLM_FALLBACK_WARNING);
    expect(spy).toHaveBeenCalled();
  });

  it('warns about coverage when the LLM drops whole sections', async () => {
    const sourceText = [
      'Jane Doe',
      'jane@example.com',
      'EXPERIENCE',
      'Senior Software Engineer building distributed services and reliable web platforms.',
      'Designed event-driven pipelines processing millions of background jobs every month.',
      'EDUCATION',
      'Bachelor of Science in Computer Science from a well known technical university.',
    ].join('\n');
    vi.stubGlobal(
      'fetch',
      groqFetch({
        contact: {
          fullName: 'Jane Doe',
          headline: null,
          email: 'jane@example.com',
          phone: null,
          location: null,
          links: [],
          otherDetails: [],
        },
        summary: null,
        experience: [],
        education: [],
        skills: [],
        projects: [],
        additionalSections: [],
      }),
    );

    const result = await parseCvText(sourceText, { GROQ_API_KEY: 'test-key' });
    expect(result.method).toBe('groq');
    expect(result.warnings).toContain(COVERAGE_WARNING);
  });

  it('flags an unverified LLM name and keeps the grounded candidate', async () => {
    const sourceText = ['VŨ NGỌC CÔNG', 'congvu570@gmail.com', 'Tóm tắt hồ sơ'].join('\n');
    vi.stubGlobal(
      'fetch',
      groqFetch({
        contact: {
          fullName: 'VŨNG CÔNG',
          headline: null,
          email: null,
          phone: null,
          location: null,
          links: [],
          otherDetails: [],
        },
        summary: 'Chuyên viên Digital Marketing.',
        experience: [],
        education: [],
        skills: [],
        projects: [],
        additionalSections: [],
      }),
    );

    const result = await parseCvText(sourceText, { GROQ_API_KEY: 'test-key' });
    expect(result.method).toBe('groq');
    expect(result.content.contact.fullName).toBe('VŨ NGỌC CÔNG');
    expect(result.warnings).toContain(UNGROUNDED_NAME_WARNING);
  });

  it('does not create heading-based review flags on the LLM path', async () => {
    const sourceText = [
      'Jane Doe',
      'jane@example.com',
      'SOME RANDOM UPPER CASE LINE IN THE BODY',
      'EXPERIENCE',
      'Engineer at Acme Corporation from 2020 to 2023.',
    ].join('\n');
    vi.stubGlobal(
      'fetch',
      groqFetch({
        contact: {
          fullName: 'Jane Doe',
          headline: null,
          email: 'jane@example.com',
          phone: null,
          location: null,
          links: [],
          otherDetails: [],
        },
        summary: null,
        experience: [],
        education: [],
        skills: [],
        projects: [],
        additionalSections: [],
      }),
    );

    const result = await parseCvText(sourceText, { GROQ_API_KEY: 'test-key' });
    const additional = result.sectionReview.find((flag) => flag.section === 'additional');
    expect(additional?.reasons.join(' ')).not.toContain('matching heading');
  });

  it('applies parser tuning per call without leaking it into the next parse', async () => {
    const sourceText = ['JANE DOE', 'jane@example.com', 'EXPERIENCE', 'Engineer.'].join('\n');
    vi.stubGlobal(
      'fetch',
      groqFetch({
        contact: {
          fullName: null,
          headline: null,
          email: 'jane@example.com',
          phone: null,
          location: null,
          links: [],
          otherDetails: [],
        },
        summary: null,
        experience: [],
        education: [],
        skills: [],
        projects: [],
        additionalSections: [],
      }),
    );

    const strict = await parseCvText(sourceText, {
      GROQ_API_KEY: 'test-key',
      PARSER_EARLY_NAME_LINES: '0',
    });
    expect(strict.content.contact.fullName).toBe('');

    const relaxed = await parseCvText(sourceText, { GROQ_API_KEY: 'test-key' });
    expect(relaxed.content.contact.fullName).toBe('JANE DOE');
  });
});
