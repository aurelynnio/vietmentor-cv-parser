import { describe, expect, it } from 'vitest';
import { isValidEmail, isValidUrl } from '@cv/contracts';
import { extractFirstValidUrl } from '../../src/lib/url-utils';

describe('URL and email validation', () => {
  it('does not treat bare library names as URLs', () => {
    expect(extractFirstValidUrl('Node.js')).toBe('');
    expect(extractFirstValidUrl('Next.js | Source Code')).toBe('');
    expect(extractFirstValidUrl('github.com/user/repo | Demo')).toBe('github.com/user/repo');
    expect(extractFirstValidUrl('https://github.com/user/repo')).toBe(
      'https://github.com/user/repo',
    );
  });

  it('rejects hostnames with empty or malformed labels', () => {
    expect(isValidUrl('.example.com')).toBe(false);
    expect(isValidUrl('example..com')).toBe(false);
    expect(isValidUrl('-example.com')).toBe(false);
    expect(isValidUrl('localhost')).toBe(false);
    expect(isValidUrl('https://github.com/user/repo')).toBe(true);
    expect(isValidEmail('a@.example.com')).toBe(false);
    expect(isValidEmail('alex.morgan@example.com')).toBe(true);
  });

  it('accepts international and punycode email addresses while rejecting garbage', () => {
    expect(isValidEmail('nguyen.van@example.com')).toBe(true);
    expect(isValidEmail('user+tag@example.co.uk')).toBe(true);
    expect(isValidEmail('nguyễn.văn@exämple.com')).toBe(true);
    expect(isValidEmail('user@xn--bcher-kva.example')).toBe(true);

    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail('a@example..com')).toBe(false);
    expect(isValidEmail('a@example.com.')).toBe(false);
    expect(isValidEmail('.a@example.com')).toBe(false);
    expect(isValidEmail('a..b@example.com')).toBe(false);
    expect(isValidEmail('a@b@example.com')).toBe(false);
    expect(isValidEmail('name@example.com ')).toBe(true);
    expect(isValidEmail(' two words@example.com')).toBe(false);
  });
});
