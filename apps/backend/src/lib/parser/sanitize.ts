import type { CVContent, EducationItem } from '@cv/contracts';
import { createId } from '@cv/contracts';
import {
  compactText,
  extractContactZone,
  findLikelyPersonName,
  foldText,
  looksLikePersonName,
} from './sections';

const PLACEHOLDER_VALUES = new Set([
  'fullname',
  'name',
  'yourname',
  'firstnamelastname',
  'email',
  'emailaddress',
  'professionalemailaddress',
  'phone',
  'phonenumber',
  'mobile',
  'mobilephone',
  'address',
  'postaladdress',
  'location',
  'city',
  'citystate',
  'citystatezip',
  'citystatezipcode',
  'linkedin',
  'github',
  'website',
  'portfolio',
  'jobtitle',
  'company',
  'organization',
  'dateofbirth',
  'hoten',
  'hovaten',
  'sodienthoai',
  'diachi',
]);

export function isPlaceholderValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/\(.*font.*\)/i.test(trimmed)) return true;
  if (/\boptional\b/i.test(trimmed)) return true;
  const compact = compactText(trimmed);
  return !compact || PLACEHOLDER_VALUES.has(compact);
}

function isLocationDerivedName(
  fullName: string,
  location: string,
  rawText: string,
): boolean {
  if (!fullName || !location) return false;
  const nameFolded = foldText(fullName).trim();
  const locationFolded = foldText(location).trim();
  if (!nameFolded || !locationFolded) return false;
  return rawText
    .normalize('NFC')
    .split('\n')
    .some((rawLine) => {
      const line = foldText(rawLine);
      return line.includes(nameFolded) && line.includes(locationFolded);
    });
}

function sanitizeLinks(value: string, zoneCompact: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (isPlaceholderValue(trimmed)) return '';
  const compact = compactText(trimmed.replace(/^https?:\/\//i, ''));
  if (compact.length < 3) return '';
  return zoneCompact.includes(compact) ? trimmed : '';
}

function isValidEmail(value: string): boolean {
  return /^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(value.trim());
}

function mergeEducationEntries(education: EducationItem[]): EducationItem[] {
  const groups = new Map<string, EducationItem[]>();
  for (const entry of education) {
    const key = compactText(entry.institution);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(entry);
    groups.set(key, list);
  }

  const mergedKeys = new Set<string>();
  const result: EducationItem[] = [];
  for (const entry of education) {
    const key = compactText(entry.institution);
    if (!key) {
      result.push(entry);
      continue;
    }
    const group = groups.get(key) ?? [entry];
    if (group.length <= 1 || !group.some((item) => !item.degree.trim())) {
      result.push(entry);
      continue;
    }
    if (mergedKeys.has(key)) continue;
    mergedKeys.add(key);

    const base = group.find((item) => item.degree.trim()) ?? group[0];
    const details = [...new Set(group.flatMap((item) => item.details).map((detail) => detail.trim()).filter(Boolean))];
    result.push({
      ...base,
      startDate: group.find((item) => item.startDate.trim())?.startDate ?? base.startDate,
      endDate: group.find((item) => item.endDate.trim())?.endDate ?? base.endDate,
      gpa: group.find((item) => item.gpa.trim())?.gpa ?? base.gpa,
      details,
    });
  }
  return result;
}

/**
 * Cleans LLM output using the raw CV text: removes template placeholders,
 * URLs copied from project bodies, address-derived names, and junk contact
 * details. Also collapses semester-level education rows into one entry.
 */
export function sanitizeLlmContent(
  content: CVContent,
  rawText: string,
  annotatedLinks: string[] = [],
): CVContent {
  const zone = extractContactZone(rawText);
  const rawCompact = compactText(rawText);
  const rawDigits = rawText.replace(/\D/g, '');
  const original = content.contact;

  const candidateName = findLikelyPersonName(rawText);

  let fullName = original.fullName.trim();
  if (!fullName || isPlaceholderValue(fullName) || !looksLikePersonName(fullName)) {
    fullName = candidateName;
  } else if (
    isLocationDerivedName(fullName, original.location, rawText) &&
    candidateName
  ) {
    fullName = candidateName;
  }

  let email = original.email.trim();
  if (
    !email ||
    isPlaceholderValue(email) ||
    !isValidEmail(email) ||
    !rawCompact.includes(compactText(email))
  ) {
    email = '';
  }

  let phone = original.phone.trim();
  const phoneDigits = phone.replace(/\D/g, '');
  if (
    !phone ||
    isPlaceholderValue(phone) ||
    phoneDigits.length < 9 ||
    phoneDigits.length > 15 ||
    !rawDigits.includes(phoneDigits)
  ) {
    phone = '';
  }

  let location = original.location.trim();
  if (location && (isPlaceholderValue(location) || location.length > 140)) {
    location = '';
  }

  const otherDetails = original.otherDetails
    .map((detail) => detail.trim())
    .filter((detail) => {
      if (!detail || detail.length > 180) return false;
      if (/^[•▪◦●○‣⁃\-–—]/.test(detail)) return false;
      const compact = compactText(detail);
      if (!compact) return false;
      return zone.compact.includes(compact);
    });

  const zoneLinks = annotatedLinks.filter((url) => {
    try {
      return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.includes('.');
    } catch {
      return false;
    }
  });
  const links = original.links
    .map((link) => ({
      ...link,
      label: link.label.trim(),
      url: sanitizeLinks(link.url, zone.compact) || (zoneLinks.includes(link.url) ? link.url : ''),
    }))
    .filter((link) => link.url)
    .map((link) => ({ ...link, id: link.id || createId() }));

  return {
    ...content,
    contact: {
      ...original,
      fullName,
      email,
      phone,
      location,
      links,
      otherDetails,
    },
    education: mergeEducationEntries(content.education),
  };
}
