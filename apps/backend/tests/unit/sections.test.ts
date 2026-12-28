import { describe, expect, it } from 'vitest';
import {
  classifyHeading,
  detectExplicitSections,
  findLikelyPersonName,
  matchesSourceHeading,
} from '../../src/lib/parser/fallback/sections';
import { DEFAULT_PARSER_TUNING } from '../../src/lib/tuning';

describe('section heading detection', () => {
  it('maps common English and Vietnamese heading variants', () => {
    expect(classifyHeading('LEADERSHIP EXPERIENCE')).toEqual({
      kind: 'section',
      section: 'experience',
    });
    expect(classifyHeading('SKILLS AND INTERESTS')).toEqual({
      kind: 'section',
      section: 'skills',
    });
    expect(classifyHeading('G I Ớ I T H I Ệ U')).toEqual({
      kind: 'section',
      section: 'summary',
    });
    expect(classifyHeading('Kinh nghiệm làm việc')).toEqual({
      kind: 'section',
      section: 'experience',
    });
    expect(classifyHeading('CHỨNG CHỈ')).toEqual({
      kind: 'skipped',
      title: 'CHỨNG CHỈ',
    });
    expect(classifyHeading('CHỨNG CHỈ & NĂNG LỰC KHÁC')).toEqual({
      kind: 'skipped',
      title: 'CHỨNG CHỈ & NĂNG LỰC KHÁC',
    });
    expect(classifyHeading('NGOẠI NGỮ & TIN HỌC')).toEqual({
      kind: 'skipped',
      title: 'NGOẠI NGỮ & TIN HỌC',
    });
    expect(classifyHeading('REFERENCES')).toEqual({
      kind: 'skipped',
      title: 'REFERENCES',
    });
    expect(classifyHeading('Người tham khảo')).toEqual({
      kind: 'skipped',
      title: 'Người tham khảo',
    });
  });

  it('treats skill acronyms as content, not unknown headings', () => {
    expect(classifyHeading('CSS')).toBeNull();
    expect(classifyHeading('SQL')).toBeNull();
    expect(classifyHeading('ACME ROCKET CLUB')).toEqual({
      kind: 'unknown',
      title: 'ACME ROCKET CLUB',
    });
  });

  it('detects explicit sections and missing section headings', () => {
    const info = detectExplicitSections(
      ['Jane Doe', 'SUMMARY', 'Hello', 'TECHNICAL SKILLS', 'React'].join('\n'),
    );
    expect([...info.sections].sort()).toEqual(['skills', 'summary']);
  });

  it('finds a person name even when the line is classified as an unknown heading', () => {
    const text = [
      'Home About Me My Product Contact',
      'TRẦN HỮU TRƯỜNG',
      'Ngành Công Nghệ Thông Tin',
      'Email: demo@example.com',
    ].join('\n');
    expect(findLikelyPersonName(text)).toBe('TRẦN HỮU TRƯỜNG');
  });

  it('rejects deep English uppercase heading lines as person names', () => {
    const text = [
      'Name (14pt-16pt font)',
      'City, State Zip Code | Phone Number | Email',
      'EDUCATION',
      'University of Georgia | M.F.A. | 2019',
      'SELECTED EXHIBITIONS',
      'Athens GA | 2020',
    ].join('\n');
    expect(findLikelyPersonName(text)).toBe('');
  });

  it('keeps a mid-document Vietnamese uppercase name as a candidate', () => {
    const text = [
      'MỤC TIÊU NGHỀ NGHIỆP',
      'Học hỏi và phát triển trong môi trường công nghệ.',
      'LÊ CÔNG TIẾN',
      'KINH NGHIỆM',
    ].join('\n');
    expect(findLikelyPersonName(text)).toBe('LÊ CÔNG TIẾN');
  });

  it('strips credential suffixes from name candidates', () => {
    const text = ['Erica Engineer, E.I.T.', '555-555-5555', 'SUMMARY'].join('\n');
    expect(findLikelyPersonName(text)).toBe('Erica Engineer');
  });

  it('rejects known section headings even though they carry no title field', () => {
    const text = ['Jane Doe', 'EXPERIENCE', 'Engineer at Acme.'].join('\n');
    expect(matchesSourceHeading('EXPERIENCE', text)).toBe(true);
    expect(matchesSourceHeading('Experience', text)).toBe(true);
    expect(matchesSourceHeading('Jane Doe', text)).toBe(false);
    expect(matchesSourceHeading('Engineer at Acme.', text)).toBe(false);
  });

  it('honors the configured early-name window for unknown uppercase lines', () => {
    const text = ['JANE DOE', 'jane@example.com', 'EXPERIENCE', 'Engineer.'].join('\n');
    expect(findLikelyPersonName(text)).toBe('JANE DOE');
    expect(findLikelyPersonName(text, { ...DEFAULT_PARSER_TUNING, earlyNameLines: 0 })).toBe('');
  });
});
