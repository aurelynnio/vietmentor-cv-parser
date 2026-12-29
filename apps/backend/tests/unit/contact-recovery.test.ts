import { describe, expect, it } from 'vitest';
import { isNameInSource, recoverContactFromSource } from '../../src/lib/parser/contact-recovery';

describe('recoverContactFromSource', () => {
  const headerText = [
    'Jane Doe',
    'Senior Software Engineer',
    'jane@example.com | +84 912 345 678 | Hanoi, Vietnam',
    'linkedin.com/in/jane-doe | github.com/janedoe',
    'EXPERIENCE',
    'Engineer | Acme | 2020 - 2023',
    'Used internal.example.com inside a project description.',
  ].join('\n');

  it('recovers email and phone from the contact zone', () => {
    const recovered = recoverContactFromSource(headerText);
    expect(recovered.email).toBe('jane@example.com');
    expect(recovered.phone).toBe('+84 912 345 678');
  });

  it('recovers header links but ignores links inside the body', () => {
    const recovered = recoverContactFromSource(headerText);
    const urls = recovered.links.map((link) => link.url);
    expect(urls).toContain('linkedin.com/in/jane-doe');
    expect(urls).toContain('github.com/janedoe');
    expect(urls.some((url) => url.includes('internal.example.com'))).toBe(false);
  });

  it('does not turn the email domain into a link', () => {
    const recovered = recoverContactFromSource(
      ['John Doe', 'john.doe@company.org', 'EXPERIENCE', 'Built internal tooling.'].join('\n'),
    );
    expect(recovered.links.map((link) => link.url)).not.toContain('company.org');
    expect(recovered.email).toBe('john.doe@company.org');
  });

  it('includes annotated PDF links', () => {
    const recovered = recoverContactFromSource('John Doe\nEXPERIENCE\nEngineer at Acme.', [
      'https://jane.example.com/',
    ]);
    expect(recovered.links.map((link) => link.url)).toContain('https://jane.example.com/');
  });

  it('recovers an internationalized email address', () => {
    const recovered = recoverContactFromSource(
      ['Jane Doe', 'nguyễn.văn@exämple.com', 'EXPERIENCE', 'Engineer.'].join('\n'),
    );
    expect(recovered.email).toBe('nguyễn.văn@exämple.com');
  });

  it('returns empty contact for a CV without contact details', () => {
    const recovered = recoverContactFromSource(
      ['EXPERIENCE', 'Engineer at Acme from 2020 to 2023.'].join('\n'),
    );
    expect(recovered.email).toBe('');
    expect(recovered.phone).toBe('');
    expect(recovered.links).toEqual([]);
  });
});

describe('isNameInSource', () => {
  it('matches names ignoring diacritics and case', () => {
    expect(isNameInSource('Nguyễn Văn A', 'NGUYỄN VĂN A\nExperience')).toBe(true);
  });

  it('rejects a name whose tokens are split differently in the source', () => {
    expect(isNameInSource('VŨNG CÔNG', 'VŨ NGỌC CÔNG\nMarketing')).toBe(false);
  });

  it('rejects empty or whitespace-only names', () => {
    expect(isNameInSource('   ', 'VŨ NGỌC CÔNG')).toBe(false);
  });
});
