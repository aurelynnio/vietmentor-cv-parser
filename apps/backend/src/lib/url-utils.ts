import { isValidUrl } from '@cv/contracts';
export { isValidUrl } from '@cv/contracts';

// Bare library names like "Node.js" or "Next.js" look like domains but are not URLs.
function isBareLibraryName(token: string): boolean {
  return (
    !/^[a-z][a-z0-9+.-]*:/i.test(token) &&
    !token.includes('/') &&
    /\.(?:js|ts|jsx|tsx)$/i.test(token)
  );
}

/**
 * Extracts the first valid URL or bare domain from noisy parser output such as
 * "example.app | Source Code" or "Source Code (https://github.com/user/repo)".
 * Returns "" when no real URL token is present (e.g. bare label "Source Code").
 */
export function extractFirstValidUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!isBareLibraryName(trimmed) && isValidUrl(trimmed)) return trimmed;

  const tokens = trimmed.split(/[\s|,;()<>[\]"']+/);
  for (const rawToken of tokens) {
    const token = rawToken.replace(/^[.,;:!?]+|[.,;:!?]+$/g, '');
    if (!token || isBareLibraryName(token)) continue;
    if (isValidUrl(token)) return token;
  }

  return '';
}
