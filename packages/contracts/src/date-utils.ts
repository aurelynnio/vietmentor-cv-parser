export interface ParsedDate {
  year: number;
  month: number;
  precision: 'year' | 'month';
}

export interface DateRangeMatch {
  start: string;
  end: string;
  index: number;
  length: number;
  raw: string;
}

const MIN_YEAR = 1950;
const MAX_YEAR = 2100;
const PRESENT_MARKERS = new Set(['present', 'current', 'now', 'hiện tại', 'đến nay', 'nay']);
const EN_MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export const DATE_FORMAT_HINT = 'Use formats like 03/2023, 2023-03, Jan 2023, or 2023';
export const END_BEFORE_START_MESSAGE = 'End date cannot be earlier than start date.';

function cleanDateInput(value: string): string {
  return value.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isValidYear(year: number): boolean {
  return Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR;
}

export function isPresentMarker(value: string): boolean {
  return PRESENT_MARKERS.has(
    cleanDateInput(value)
      .replace(/[.!]+$/g, '')
      .trim(),
  );
}

export function parseDate(value: string): ParsedDate | null {
  const input = cleanDateInput(value);
  if (!input || isPresentMarker(input)) return null;

  const yearOnly = /^(\d{4})$/.exec(input);
  if (yearOnly) {
    const year = Number(yearOnly[1]);
    return isValidYear(year) ? { year, month: 1, precision: 'year' } : null;
  }

  const monthFirst = /^(\d{1,2})\s*[/.-]\s*(\d{4})$/.exec(input);
  if (monthFirst) {
    const month = Number(monthFirst[1]);
    const year = Number(monthFirst[2]);
    return month >= 1 && month <= 12 && isValidYear(year)
      ? { year, month, precision: 'month' }
      : null;
  }

  const yearFirst = /^(\d{4})\s*[/.-]\s*(\d{1,2})$/.exec(input);
  if (yearFirst) {
    const year = Number(yearFirst[1]);
    const month = Number(yearFirst[2]);
    return month >= 1 && month <= 12 && isValidYear(year)
      ? { year, month, precision: 'month' }
      : null;
  }

  const englishMonth = /^([a-z]+)\.?,?\s+(\d{4})$/.exec(input);
  if (englishMonth) {
    const month = EN_MONTHS[englishMonth[1]];
    const year = Number(englishMonth[2]);
    return month && isValidYear(year) ? { year, month, precision: 'month' } : null;
  }

  const vietnameseMonth = /^(?:tháng|thg)\s*(\d{1,2})\s*[,/.-\s]\s*(\d{4})$/.exec(input);
  if (vietnameseMonth) {
    const month = Number(vietnameseMonth[1]);
    const year = Number(vietnameseMonth[2]);
    return month >= 1 && month <= 12 && isValidYear(year)
      ? { year, month, precision: 'month' }
      : null;
  }

  const shortVietnameseMonth = /^t(\d{1,2})\s*[/.-]\s*(\d{4})$/.exec(input);
  if (shortVietnameseMonth) {
    const month = Number(shortVietnameseMonth[1]);
    const year = Number(shortVietnameseMonth[2]);
    return month >= 1 && month <= 12 && isValidYear(year)
      ? { year, month, precision: 'month' }
      : null;
  }

  return null;
}

function startComparable(date: ParsedDate): number {
  return date.year * 12 + date.month;
}

function endComparable(date: ParsedDate): number {
  return date.year * 12 + (date.precision === 'year' ? 12 : date.month);
}

export function isDateRangeValid(
  startDate: string,
  endDate: string,
  isCurrent = false,
): string | null {
  const start = startDate.trim();
  const end = endDate.trim();
  const parsedStart = start ? parseDate(start) : null;
  if (start && !parsedStart) return DATE_FORMAT_HINT;
  const endIsPresent = isPresentMarker(end);
  const parsedEnd = end && !endIsPresent ? parseDate(end) : null;
  if (end && !endIsPresent && !parsedEnd) return DATE_FORMAT_HINT;
  if (!start || !end || isCurrent || endIsPresent) return null;
  if (!parsedStart || !parsedEnd) return DATE_FORMAT_HINT;
  return endComparable(parsedEnd) < startComparable(parsedStart) ? END_BEFORE_START_MESSAGE : null;
}

const MONTH_EN_PATTERN =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const PRESENT_PATTERN = '(?:present|current|now|hiện\\s+tại|đến\\s+nay|nay)';
const DATE_TOKEN_PATTERN = [
  `(?:${PRESENT_PATTERN})`,
  '(?:tháng|thg)\\s*\\d{1,2}\\s*[,/ .\\-]\\s*\\d{4}',
  't\\d{1,2}\\s*[/.\\-]\\s*\\d{4}',
  `${MONTH_EN_PATTERN}\\s*,?\\s*\\d{4}`,
  '\\d{1,2}[/.\\-]\\d{4}',
  '\\d{4}[/.\\-]\\d{1,2}',
  '(?:19|20)\\d{2}',
].join('|');
const DATE_RANGE_PATTERN = `(?<![\\p{L}\\d])(${DATE_TOKEN_PATTERN})\\s*(?:[-–—]|to|đến|until)\\s*(${DATE_TOKEN_PATTERN})(?![\\p{L}\\d])`;

export function findDateRanges(line: string): DateRangeMatch[] {
  const normalized = line.normalize('NFC');
  const regex = new RegExp(DATE_RANGE_PATTERN, 'giu');
  const matches: DateRangeMatch[] = [];
  for (const match of normalized.matchAll(regex)) {
    const start = (match[1] ?? '').trim();
    const end = (match[2] ?? '').trim();
    if (isPresentMarker(start)) continue;
    if (!isPresentMarker(start) && !parseDate(start)) continue;
    if (!isPresentMarker(end) && !parseDate(end)) continue;
    const raw = match[0];
    matches.push({ start, end, index: match.index ?? 0, length: raw.length, raw });
  }
  return matches;
}
