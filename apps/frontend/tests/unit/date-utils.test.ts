import { describe, expect, it } from 'vitest';
import {
  DATE_FORMAT_HINT,
  END_BEFORE_START_MESSAGE,
  findDateRanges,
  isDateRangeValid,
  isPresentMarker,
  parseDate,
} from '@/lib/validation/date-utils';

describe('parseDate', () => {
  it('parses year-only dates', () => {
    expect(parseDate('2023')).toEqual({ year: 2023, month: 1, precision: 'year' });
    expect(parseDate('1950')).toEqual({ year: 1950, month: 1, precision: 'year' });
    expect(parseDate('2100')).toEqual({ year: 2100, month: 1, precision: 'year' });
    expect(parseDate('1949')).toBeNull();
    expect(parseDate('2101')).toBeNull();
  });

  it('parses numeric month/year formats', () => {
    expect(parseDate('03/2023')).toEqual({ year: 2023, month: 3, precision: 'month' });
    expect(parseDate('3/2023')).toEqual({ year: 2023, month: 3, precision: 'month' });
    expect(parseDate('03-2023')).toEqual({ year: 2023, month: 3, precision: 'month' });
    expect(parseDate('03.2023')).toEqual({ year: 2023, month: 3, precision: 'month' });
    expect(parseDate('2023-03')).toEqual({ year: 2023, month: 3, precision: 'month' });
    expect(parseDate('2023/03')).toEqual({ year: 2023, month: 3, precision: 'month' });
    expect(parseDate('13/2023')).toBeNull();
    expect(parseDate('00/2023')).toBeNull();
  });

  it('parses English month names (short and full)', () => {
    expect(parseDate('Jan 2023')).toEqual({ year: 2023, month: 1, precision: 'month' });
    expect(parseDate('Jan. 2023')).toEqual({ year: 2023, month: 1, precision: 'month' });
    expect(parseDate('January 2023')).toEqual({ year: 2023, month: 1, precision: 'month' });
    expect(parseDate('Sept 2023')).toEqual({ year: 2023, month: 9, precision: 'month' });
    expect(parseDate('Sep 2023')).toEqual({ year: 2023, month: 9, precision: 'month' });
    expect(parseDate('December 2024')).toEqual({ year: 2024, month: 12, precision: 'month' });
    expect(parseDate('Smarch 2023')).toBeNull();
  });

  it('parses Vietnamese month labels', () => {
    expect(parseDate('Tháng 3/2023')).toEqual({ year: 2023, month: 3, precision: 'month' });
    expect(parseDate('Tháng 03/2023')).toEqual({ year: 2023, month: 3, precision: 'month' });
    expect(parseDate('Tháng 3, 2023')).toEqual({ year: 2023, month: 3, precision: 'month' });
    expect(parseDate('T03/2023')).toEqual({ year: 2023, month: 3, precision: 'month' });
    expect(parseDate('Thg 3 2023')).toEqual({ year: 2023, month: 3, precision: 'month' });
    expect(parseDate('Tháng 13/2023')).toBeNull();
  });

  it('recognizes present markers and rejects malformed text', () => {
    for (const marker of ['Present', 'Current', 'Now', 'Hiện tại', 'Đến nay', 'Nay']) {
      expect(isPresentMarker(marker)).toBe(true);
      expect(parseDate(marker)).toBeNull();
    }
    expect(parseDate('')).toBeNull();
    expect(parseDate('sometime last year')).toBeNull();
  });
});

describe('isDateRangeValid', () => {
  it('allows empty ranges and ongoing markers', () => {
    expect(isDateRangeValid('', '')).toBeNull();
    expect(isDateRangeValid('2023', '')).toBeNull();
    expect(isDateRangeValid('', '2024')).toBeNull();
    expect(isDateRangeValid('2023', '2024', true)).toBeNull();
    expect(isDateRangeValid('2023', 'Present')).toBeNull();
    expect(isDateRangeValid('2023', 'Hiện tại')).toBeNull();
  });

  it('compares chronologically instead of lexicographically', () => {
    // "09/2023" > "02/2024" as strings, but chronologically it is earlier.
    expect(isDateRangeValid('09/2023', '02/2024')).toBeNull();
    expect(isDateRangeValid('02/2024', '09/2023')).toBe(END_BEFORE_START_MESSAGE);
    expect(isDateRangeValid('Jan 2023', 'Dec 2022')).toBe(END_BEFORE_START_MESSAGE);
    expect(isDateRangeValid('Tháng 3/2024', 'Tháng 2/2024')).toBe(END_BEFORE_START_MESSAGE);
  });

  it('handles year-only precision without false failures', () => {
    expect(isDateRangeValid('2023', '2023')).toBeNull();
    expect(isDateRangeValid('2023', '06/2023')).toBeNull();
    expect(isDateRangeValid('06/2023', '2023')).toBeNull();
    expect(isDateRangeValid('2023', '2022')).toBe(END_BEFORE_START_MESSAGE);
  });

  it('returns a format hint for unparseable values even when the other date is empty or current', () => {
    expect(isDateRangeValid('sometime', '2024')).toBe(DATE_FORMAT_HINT);
    expect(isDateRangeValid('2023', 'next year')).toBe(DATE_FORMAT_HINT);
    expect(isDateRangeValid('sometime', '')).toBe(DATE_FORMAT_HINT);
    expect(isDateRangeValid('', 'next year')).toBe(DATE_FORMAT_HINT);
    expect(isDateRangeValid('2023', 'next year', true)).toBe(DATE_FORMAT_HINT);
    expect(isDateRangeValid('sometime', 'Present')).toBe(DATE_FORMAT_HINT);
  });
});

describe('findDateRanges', () => {
  it('finds English, Vietnamese, numeric, and year-only ranges', () => {
    const cases: Array<[string, string, string]> = [
      ['Jan 2023 - Present', 'Jan 2023', 'Present'],
      ['03/2022 – 08/2024', '03/2022', '08/2024'],
      ['Tháng 6/2024 - Hiện tại', 'Tháng 6/2024', 'Hiện tại'],
      ['2021 - 2023', '2021', '2023'],
      ['Tháng 3/2024 - Hiện tại', 'Tháng 3/2024', 'Hiện tại'],
      ['09/2022 - 02/2024', '09/2022', '02/2024'],
      ['2023-03 - 2024-05', '2023-03', '2024-05'],
    ];

    for (const [line, start, end] of cases) {
      const ranges = findDateRanges(line);
      expect(ranges.length, line).toBeGreaterThan(0);
      expect(ranges[0].start, line).toBe(start);
      expect(ranges[0].end, line).toBe(end);
    }
  });

  it('ignores text that is not a date range', () => {
    expect(findDateRanges('Built dashboards with React and TypeScript')).toEqual([]);
    expect(findDateRanges('Phone: +84 912 345 678')).toEqual([]);
    expect(findDateRanges('GPA: 3.8/4.0')).toEqual([]);
  });
});
