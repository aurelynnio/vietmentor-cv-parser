import { describe, expect, it } from 'vitest';
import { isPlaceholderValue } from '../../src/lib/parser/fallback/placeholders';

describe('isPlaceholderValue (rule-based)', () => {
  it('flags template name placeholders of many shapes', () => {
    for (const value of [
      'Full Name',
      '[Your Name]',
      '{{fullname}}',
      'Your Name',
      'Candidate Name',
      'Enter your name',
      'Type your full name here',
      'Họ và tên',
      'name',
    ]) {
      expect(isPlaceholderValue(value), value).toBe(true);
    }
  });

  it('flags value/label placeholders but not real values containing them', () => {
    for (const value of [
      'Email Address',
      'Phone Number',
      'Mobile',
      'Address',
      'City, State ZIP',
      'Website',
      'Số điện thoại',
      'Địa chỉ',
    ]) {
      expect(isPlaceholderValue(value), value).toBe(true);
    }
    // Anchor: nhãn bên trong câu thật không bị bắt.
    expect(isPlaceholderValue('12 Address Street')).toBe(false);
    expect(isPlaceholderValue('City Manager')).toBe(false);
  });

  it('does not flag real person names or locations', () => {
    for (const value of [
      'Nguyễn Văn A',
      'Jane Doe',
      'LÊ CÔNG TIẾN',
      'Erica Engineer',
      'San Francisco, CA',
      'TP. Hồ Chí Minh',
      'VŨ NGỌC CÔNG',
      'Trần Quốc Bảo',
    ]) {
      expect(isPlaceholderValue(value), value).toBe(false);
    }
  });

  it('flags template technical notes and empties', () => {
    expect(isPlaceholderValue('Name (14pt-16pt font)')).toBe(true);
    expect(isPlaceholderValue('Portfolio (Optional)')).toBe(true);
    expect(isPlaceholderValue('   ')).toBe(true);
  });

  it('keeps real values that merely contain the word optional', () => {
    expect(isPlaceholderValue('Optional Tours Coordinator')).toBe(false);
    expect(isPlaceholderValue('Head of Optional Benefits')).toBe(false);
  });
});
