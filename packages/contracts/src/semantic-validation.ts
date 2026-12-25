import type { CVContent, SectionKey } from './index';
import { DATE_FORMAT_HINT, isDateRangeValid, isPresentMarker, parseDate } from './date-utils';

export interface CvSemanticIssue {
  section: SectionKey;
  field: string;
  message: string;
  entryId?: string;
  severity: 'error' | 'warning';
}

export type CvValidationMode = 'parse' | 'edit';

function isValidHostname(hostname: string): boolean {
  const labels = hostname.split('.');
  if (labels.length < 2) return false;
  if (labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))) return false;
  return (labels[labels.length - 1] ?? '').length >= 2;
}

export function isValidEmail(value: string): boolean {
  const match = /^[\w.+-]+@([\w.-]+\.[A-Za-z]{2,})$/.exec(value.trim());
  return Boolean(match && isValidHostname(match[1] ?? ''));
}

export function isValidUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
    return (url.protocol === 'http:' || url.protocol === 'https:') &&
      isValidHostname(url.hostname);
  } catch {
    return false;
  }
}

export const EMAIL_ERROR_MESSAGE = 'Enter a valid email address, like name@example.com.';
export const URL_ERROR_MESSAGE = 'Enter a valid URL, like https://example.com or github.com/username.';

export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  return trimmed && !isValidEmail(trimmed) ? EMAIL_ERROR_MESSAGE : null;
}

export function validateUrl(value: string): string | null {
  const trimmed = value.trim();
  return trimmed && !isValidUrl(trimmed) ? URL_ERROR_MESSAGE : null;
}

function pushDateIssues(
  issues: CvSemanticIssue[],
  args: {
    section: Exclude<SectionKey, 'contact' | 'summary' | 'skills' | 'additional'>;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
    entryId: string;
    mode: CvValidationMode;
  },
): void {
  const { section, startDate, endDate, isCurrent, entryId, mode } = args;
  const severity = mode === 'edit' ? 'error' : 'warning';
  const start = startDate.trim();
  const end = endDate.trim();
  if (start && !parseDate(start)) {
    issues.push({
      section,
      field: 'startDate',
      entryId,
      message: DATE_FORMAT_HINT,
      severity,
    });
  }
  if (end && !isPresentMarker(end) && !parseDate(end)) {
    issues.push({
      section,
      field: 'endDate',
      entryId,
      message: DATE_FORMAT_HINT,
      severity,
    });
  }
  if (isCurrent && end) {
    issues.push({
      section,
      field: 'endDate',
      entryId,
      message: 'This entry is marked as current but has an end date.',
      severity,
    });
  } else {
    const rangeError = isDateRangeValid(startDate, endDate, isCurrent);
    if (rangeError && rangeError !== DATE_FORMAT_HINT) {
      issues.push({ section, field: 'endDate', entryId, message: rangeError, severity });
    }
  }

  for (const dateValue of [startDate, endDate]) {
    const date = parseDate(dateValue);
    if (date && date.year > new Date().getFullYear() + 1) {
      issues.push({
        section,
        field: 'dateRange',
        entryId,
        message: 'This date is far in the future. Check that it was extracted correctly.',
        severity: 'warning',
      });
      break;
    }
  }
}

export function validateCvContentSemantics(
  content: CVContent,
  mode: CvValidationMode = 'edit',
): CvSemanticIssue[] {
  const issues: CvSemanticIssue[] = [];
  const severity = mode === 'edit' ? 'error' : 'warning';
  if (content.contact.email.trim() && !isValidEmail(content.contact.email)) {
    issues.push({
      section: 'contact',
      field: 'email',
      message: 'Enter a valid email address.',
      severity,
    });
  }
  for (const link of content.contact.links) {
    if (link.url.trim() && !isValidUrl(link.url)) {
      issues.push({
        section: 'contact',
        field: 'links',
        entryId: link.id,
        message: `${link.label || 'Link'} must be a valid URL.`,
        severity,
      });
    }
  }

  for (const item of content.experience) {
    pushDateIssues(issues, {
      section: 'experience',
      startDate: item.startDate,
      endDate: item.endDate,
      isCurrent: item.isCurrent,
      entryId: item.id,
      mode,
    });
  }
  for (const item of content.education) {
    pushDateIssues(issues, {
      section: 'education',
      startDate: item.startDate,
      endDate: item.endDate,
      isCurrent: item.isCurrent,
      entryId: item.id,
      mode,
    });
  }
  for (const item of content.projects) {
    pushDateIssues(issues, {
      section: 'projects',
      startDate: item.startDate,
      endDate: item.endDate,
      isCurrent: item.isCurrent,
      entryId: item.id,
      mode,
    });
    if (item.url.trim() && !isValidUrl(item.url)) {
      issues.push({
        section: 'projects',
        field: 'url',
        entryId: item.id,
        message: 'Project URL must be a valid URL.',
        severity,
      });
    }
  }

  return issues;
}
