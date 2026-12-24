import { describe, expect, it } from 'vitest';
import { findDateRanges, isDateRangeValid, isPresentMarker, parseDate } from '../../src/lib/date-utils';

describe('CV date parsing', () => {
  it.each([
    ['2023', 2023, 1],
    ['09/2023', 2023, 9],
    ['2023-02', 2023, 2],
    ['Jan 2023', 2023, 1],
    ['Tháng 3/2023', 2023, 3],
  ])('parses %s', (value, year, month) => {
    expect(parseDate(value)).toMatchObject({ year, month });
  });

  it.each(['Present', 'Current', 'Now', 'Hiện tại', 'Đến nay'])(
    'recognizes present marker %s',
    (value) => expect(isPresentMarker(value)).toBe(true),
  );

  it('compares dates chronologically and treats a year-only end as December', () => {
    expect(isDateRangeValid('09/2023', '02/2024')).toBeNull();
    expect(isDateRangeValid('06/2023', '2023')).toBeNull();
    expect(isDateRangeValid('2024', '2023')).toBe('End date cannot be earlier than start date.');
  });

  it('finds common English and Vietnamese date ranges', () => {
    expect(findDateRanges('Engineer | Tháng 3/2022 - Hiện tại')[0]).toMatchObject({
      start: 'Tháng 3/2022',
      end: 'Hiện tại',
    });
    expect(findDateRanges('Developer | 09/2023 – 02/2024')[0]).toMatchObject({
      start: '09/2023',
      end: '02/2024',
    });
  });
});
