import { describe, expect, it } from 'vitest';
import {
  classifyHeading,
  detectExplicitSections,
  findLikelyPersonName,
  isLikelyMultiCvDocument,
} from '../../src/lib/parser/sections';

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

  it('flags long documents that bundle several CVs', () => {
    const paragraph = 'Experienced engineer building reliable systems and teams. '.repeat(120);
    const bundle = [
      'SUMMARY',
      paragraph,
      'a@example.com',
      'b@example.com',
      'c@example.com',
      paragraph,
    ].join('\n');
    expect(bundle.length).toBeGreaterThan(12000);
    expect(isLikelyMultiCvDocument(bundle)).toBe(true);
    expect(isLikelyMultiCvDocument('Jane Doe\njane@example.com')).toBe(false);
  });
});
