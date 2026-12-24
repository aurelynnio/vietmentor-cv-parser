import { createEmptyContent, createId, type CVContent } from '@cv/contracts';
import { extractFirstValidUrl, isValidUrl } from '../../url-utils';
import { classifyHeading, findLikelyPersonName, foldText, looksLikePersonName, normalizeKey } from '../sections';
import { isPlaceholderValue } from '../sanitize';
import { BULLET_PREFIX, isContactLine, splitHeader } from './text';

const placeholderContactValues = new Set([
  'phone number', 'phone', 'mobile', 'email', 'email address', 'address', 'location',
  'city state', 'city state zip', 'city state zip code', 'linkedin', 'github', 'website', 'portfolio',
]);

function isPlaceholderContactValue(value: string): boolean {
  const trimmed = value.trim();
  return !trimmed || isPlaceholderValue(trimmed) || placeholderContactValues.has(normalizeKey(trimmed));
}

function nameFromHeaderLines(lines: string[]): string {
  for (const line of lines.slice(0, 20)) {
    if (isContactLine(line) || classifyHeading(line) || isPlaceholderValue(line)) continue;
    if (!looksLikePersonName(line)) continue;
    const folded = foldText(line);
    if (/\b(developer|engineer|manager|designer|specialist|intern|analyst|consultant|resume|curriculum|vitae|summary|experience|education|skills|projects)\b/.test(folded)) continue;
    return line;
  }
  return '';
}

function isPlausiblePhone(value: string): boolean {
  if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(value.trim())) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15;
}

function findPhoneInLines(lines: string[]): string {
  for (const line of lines) {
    const matches = line.match(/\+?\d[\d ()-]{7,}\d/g) ?? [];
    for (const match of matches) {
      if (isPlausiblePhone(match)) return match.trim();
    }
  }
  return '';
}

function isUsableWebsite(value: string): boolean {
  const trimmed = value.trim();
  return Boolean(trimmed && !isPlaceholderContactValue(trimmed) && !/^[^a-z]*$/i.test(trimmed) && isValidUrl(trimmed));
}

export function parseContact(lines: string[], fullText: string): CVContent['contact'] {
  const contact = createEmptyContent().contact;
  const rawHeaderLines = fullText
    .normalize('NFC')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 30);
  const firstContentHeading = rawHeaderLines.findIndex((line) => {
    const heading = classifyHeading(line);
    return heading?.kind === 'section' && heading.section !== 'contact' && heading.section !== 'summary';
  });
  const headerLines = firstContentHeading >= 0 ? rawHeaderLines.slice(0, firstContentHeading) : rawHeaderLines.slice(0, 15);
  const isStrongContactLine = (line: string): boolean => {
    if (BULLET_PREFIX.test(line) || line.length > 90) return false;
    if (/@|https?:\/\/|linkedin|github/i.test(line)) return true;
    if (line.replace(/\D/g, '').length >= 9) return true;
    return /^(?:phone|mobile|tel|email|address|location|website|portfolio|điện thoại|địa chỉ)\s*[:：]/i.test(line);
  };
  const contactLikeRawLines = headerLines.filter(isStrongContactLine);
  const useful = [...new Set([...lines.filter(isContactLine), ...contactLikeRawLines])];

  const headerName = nameFromHeaderLines([...lines, ...contactLikeRawLines]);
  const detectedName = findLikelyPersonName(fullText);
  const firstLine = lines.find((line) => !classifyHeading(line) && !isContactLine(line)) ?? '';
  contact.fullName = detectedName || headerName || (isPlaceholderValue(firstLine) ? '' : firstLine);
  contact.headline = lines.find((line) =>
    line !== contact.fullName && !classifyHeading(line) && !isContactLine(line) && line.length <= 120,
  ) ?? '';

  const joined = useful.join(' ');
  const emailMatch = joined.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/i);
  contact.email = emailMatch && !isPlaceholderContactValue(emailMatch[0]) ? emailMatch[0] : '';
  const contactWithoutEmail = joined.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/gi, ' ');
  contact.phone = findPhoneInLines([contactWithoutEmail, ...lines]);

  const locationLabel = useful.find((line) => /^(?:address|location|địa chỉ)\s*[:：]/i.test(line));
  const labeledLocation = locationLabel?.replace(/^[^:：]+[:：]\s*/, '').trim() ?? '';
  const contactLineLocation = splitHeader(
    useful.find((line) => line.includes('@') || /\+?\d[\d ()-]{7,}/.test(line)) ?? '',
  ).find((part) => !/@|https?:\/\/|linkedin|github|www\.|\+?\d[\d ()-]{7,}/i.test(part)) ?? '';
  contact.location = !isPlaceholderContactValue(labeledLocation) && labeledLocation
    ? labeledLocation
    : !isPlaceholderContactValue(contactLineLocation) ? contactLineLocation : '';

  const urls = contactWithoutEmail.match(/(?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)+(?:\/[\w./?%&=+#-]*)?/gi) ?? [];
  const seenUrls = new Set<string>();
  for (const rawUrl of urls) {
    const url = rawUrl.trim();
    if (/^\d+(?:\.\d+)+$/.test(url) || isPlaceholderContactValue(url) || !isUsableWebsite(url)) continue;
    if (contact.location && normalizeKey(url) === normalizeKey(contact.location)) continue;
    const normalizedUrl = extractFirstValidUrl(url) || url;
    if (seenUrls.has(normalizedUrl)) continue;
    seenUrls.add(normalizedUrl);
    const label = /linkedin/i.test(url) ? 'LinkedIn' : /github/i.test(url) ? 'GitHub' : /portfolio/i.test(url) ? 'Portfolio' : 'Website';
    contact.links.push({ id: createId(), label, url: normalizedUrl });
  }

  contact.otherDetails = useful.filter((line) => {
    if (/^https?:\/\//i.test(line) || BULLET_PREFIX.test(line)) return false;
    const label = /^([^:：]+)\s*[:：]/.exec(line)?.[1].trim() ?? '';
    return label && !/^(?:e-?mail|phone|mobile|tel|điện thoại|sđt|address|location|địa chỉ|linkedin|github|website|portfolio|url)$/i.test(label);
  });
  return contact;
}
