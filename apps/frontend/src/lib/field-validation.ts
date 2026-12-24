export { validateEmail, validateUrl } from '@cv/contracts';

/** Adds a scheme only for link targets; it does not rewrite editor text. */
export function normalizeUrlForHref(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
