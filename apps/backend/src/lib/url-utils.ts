import { isValidUrl } from '@cv/contracts';
export { isValidUrl } from '@cv/contracts';

/**
 * Extracts the first valid URL or bare domain from noisy parser output such as
 * "example.app | Source Code" or "Source Code (https://github.com/user/repo)".
 * Returns "" when no real URL token is present (e.g. bare label "Source Code").
 */
export function extractFirstValidUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (isValidUrl(trimmed)) return trimmed;

  const tokens = trimmed.split(/[\s|,;()<>[\]"']+/);
  for (const rawToken of tokens) {
    const token = rawToken.replace(/^[.,;:!?]+|[.,;:!?]+$/g, '');
    if (!token) continue;
    // Skip bare library names like "Node.js" or "Next.js" that have no scheme or path.
    if (!/^[a-z][a-z0-9+.-]*:/i.test(token) && !token.includes('/') && /\.(?:js|ts|jsx|tsx)$/i.test(token)) {
      continue;
    }
    if (isValidUrl(token)) return token;
  }

  return '';
}
