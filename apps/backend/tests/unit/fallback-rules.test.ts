import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractPdfText } from '../../src/lib/pdf/extract';
import { parseCvWithRules } from '../../src/lib/parser/fallback/parse';

const fixturesDir = path.join(process.cwd(), 'tests', 'fixtures');

async function parseFixture(name: string) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(fixturesDir, name)));
  const extracted = await extractPdfText(bytes);
  return parseCvWithRules(extracted.text, extracted.visualHeadingHints);
}

function expectSixSections(result: Awaited<ReturnType<typeof parseFixture>>) {
  const { content } = result;
  expect(content.contact).toBeDefined();
  expect(content.summary).toBeTruthy();
  expect(content.experience.length).toBeGreaterThan(0);
  expect(content.education.length).toBeGreaterThan(0);
  expect(content.skills.length).toBeGreaterThan(0);
  expect(content.projects.length).toBeGreaterThan(0);
}

describe('compact rules fallback on anonymized CV fixtures', () => {
  it('extracts the six sections from an English CV', async () => {
    const result = await parseFixture('sample-cv-en.pdf');
    expectSixSections(result);
    expect(result.content.contact).toMatchObject({
      fullName: 'Alex Morgan',
      email: 'alex.morgan@example.com',
      phone: '+1 415 555 0134',
      location: 'San Francisco, CA',
    });
    expect(result.content.contact.links.map((link) => link.url)).toEqual([
      'linkedin.com/in/alexmorgan',
      'github.com/alexmorgan',
      'alexmorgan.dev',
    ]);
    expect(result.content.summary).toContain('Senior software engineer');
    expect(result.content.experience[0]).toMatchObject({
      role: 'Senior Software Engineer',
      company: 'Northwind Labs',
      isCurrent: true,
      endDate: '',
    });
    expect(result.content.education[0]).toMatchObject({
      institution: 'University of California, Berkeley',
      degree: 'B.Sc. in Computer Science',
      fieldOfStudy: 'Computer Science',
      gpa: '3.8/4.0',
    });
    expect(result.content.skills.map((group) => group.category)).toEqual([
      'Languages',
      'Backend',
      'Tools',
    ]);
    expect(result.content.projects[0].name).toBe('CV Insight');
    expect(result.content.projects[0].description).toBe('');
    expect(result.content.projects[0].highlights).toHaveLength(2);
    expect(result.warnings).toEqual([]);
  });

  it('preserves Vietnamese names, labels, dates and diacritics', async () => {
    const result = await parseFixture('sample-cv-vi.pdf');
    expectSixSections(result);
    expect(result.content.contact.fullName).toBe('Nguyễn Thị Minh Anh');
    expect(result.content.contact.email).toBe('minhanh.nguyen@example.com');
    expect(result.content.summary).toContain('Kỹ sư phần mềm');
    expect(result.content.experience[0]).toMatchObject({
      role: 'Kỹ sư phần mềm cấp cao',
      company: 'Công ty TNHH Đông Dương',
      startDate: 'Tháng 3/2022',
      isCurrent: true,
      endDate: '',
    });
    expect(result.content.education[0]).toMatchObject({
      institution: 'Đại học Bách khoa TP. Hồ Chí Minh',
      degree: 'Kỹ sư Công nghệ thông tin',
      fieldOfStudy: 'Công nghệ thông tin',
    });
    expect(result.content.projects[0]).toMatchObject({ endDate: '', isCurrent: true });
    expect(result.content.projects[0].description).toBe('');
    expect(result.content.projects[0].highlights).toEqual([
      'Nền tảng quản lý lộ trình du học cho học viên với bảng tiến độ, nhắc việc và kho tài liệu.',
      'Tích hợp tìm kiếm toàn văn và xuất báo cáo tiến độ hằng tuần cho phụ huynh.',
    ]);
    expect(result.content.additionalSections.flatMap((section) => section.items)).toEqual([
      'AWS Certified Cloud Practitioner (2023)',
      'Tiếng Anh: IELTS 7.5',
    ]);
    expect(JSON.stringify(result.content)).toContain('Đại học Bách khoa');
  });

  it('parses a messy CV and warns when it skips an unrecognized section', async () => {
    const result = await parseFixture('sample-cv-messy.pdf');
    expectSixSections(result);
    expect(result.content.contact).toMatchObject({
      fullName: 'Trần Quốc Bảo',
      email: 'bao.tran@example.com',
      phone: '+84 987 654 321',
      location: 'Hà Nội, Việt Nam',
    });
    expect(result.content.summary).toContain('chất lượng mã nguồn.');
    expect(result.content.summary).not.toContain('Backend:');
    expect(result.content.experience[0]).toMatchObject({
      role: 'Senior Frontend Developer',
      company: 'VNG Cloud',
      startDate: 'Tháng 3/2024',
      isCurrent: true,
    });
    expect(result.content.experience[2]).toMatchObject({
      role: 'Web Developer',
      company: 'Freelance',
    });
    expect(result.content.skills.map((group) => group.category)).toContain('Backend');
    expect(result.content.skills.map((group) => group.category)).toContain('Công cụ');
    expect(result.content.education).toHaveLength(1);
    expect(result.content.education[0]).toMatchObject({
      institution: 'Đại học Công nghệ - Đại học Quốc gia Hà Nội',
      degree: 'Cử nhân Khoa học Máy tính',
      fieldOfStudy: 'Khoa học Máy tính',
      startDate: '2015',
      endDate: '2019',
      gpa: '3.5/4.0',
    });
    expect(result.content.projects).toHaveLength(2);
    expect(result.content.projects[0]).toMatchObject({
      name: 'CV Builder',
      role: 'Personal Project',
    });
    expect(result.content.projects[1]).toMatchObject({
      name: 'Study Notes API',
      url: 'github.com/quocbao/study-notes-api',
    });
    expect(result.content.additionalSections.flatMap((section) => section.items)).toContain(
      'IELTS 7.0 (2021)',
    );
  });

  it('keeps a project description separate from its bullet highlights', () => {
    const result = parseCvWithRules(
      [
        'Jane Doe',
        'Projects',
        'Portfolio | Developer | 2023 - Present',
        'A small portfolio site for showcasing personal work and experiments.',
        '- Built with Next.js',
        '- Deployed on a free hosting tier',
      ].join('\n'),
    );

    expect(result.content.projects[0]).toMatchObject({
      name: 'Portfolio',
      role: 'Developer',
      description: 'A small portfolio site for showcasing personal work and experiments.',
      highlights: ['Built with Next.js', 'Deployed on a free hosting tier'],
    });
  });

  it('normalizes present dates and groups a flat skills list', () => {
    const result = parseCvWithRules(
      [
        'Jane Doe',
        'Experience',
        'Engineer | Acme | 01/2022 - Hiện tại',
        '- Built an API',
        'Projects',
        'Portfolio | Developer | 2023 - Present',
        'Tech stack: Next.js, TypeScript',
        'Skills',
        'React, TypeScript; Node.js',
      ].join('\n'),
    );

    expect(result.content.experience[0]).toMatchObject({ isCurrent: true, endDate: '' });
    expect(result.content.projects[0]).toMatchObject({ endDate: '', isCurrent: true });
    expect(result.content.skills[0]).toMatchObject({
      category: 'General',
      items: ['React', 'TypeScript', 'Node.js'],
    });
  });

  it('keeps custom labeled contact details such as Telegram', () => {
    const result = parseCvWithRules(
      ['Jane Doe', 'Contact Details', 'Telegram: @janedoe', 'Discord: jane#1234'].join('\n'),
    );

    expect(result.content.contact.otherDetails).toEqual([
      'Telegram: @janedoe',
      'Discord: jane#1234',
    ]);
  });

  it('recognizes common heading variants and never fills summary from other sections', () => {
    const result = parseCvWithRules(
      [
        'Jane Doe',
        'jane@example.com | +1 415 555 0100 | San Francisco, CA',
        'LEADERSHIP EXPERIENCE',
        'Club President | Robotics Club | 2022 - 2023',
        '- Led a team of 5 students',
        'ENGINEERING PROJECT EXPERIENCE',
        'Team Member | Solar Car Project | 2023 - 2024',
        '- Built the chassis',
        'TECHNICAL SKILLS',
        'Languages: TypeScript, Python',
        'SKILLS AND INTERESTS',
        'Music: Guitar',
        'EDUCATION',
        'State University | B.Sc. in Computer Science | 2019 - 2023',
      ].join('\n'),
    );

    expect(result.content.summary).toBe('');
    expect(result.content.experience).toHaveLength(2);
    expect(result.content.skills.map((group) => group.category)).toEqual(['Languages', 'Music']);
    expect(result.content.education[0].institution).toBe('State University');
    expect(result.warnings).toEqual([]);
  });

  it('recognizes spaced-out Vietnamese headings and keeps unknown blocks out of summary', () => {
    const result = parseCvWithRules(
      [
        'Nguyễn Văn A',
        'vana@example.com | 0912 345 678 | Hà Nội',
        'G I Ớ I T H I Ệ U',
        'Kỹ sư phần mềm với 4 năm kinh nghiệm xây dựng hệ thống web.',
        'MY JOURNEY',
        'This section is not part of the six CV sections and should not leak into the summary.',
        'K I N H N G H I Ệ M',
        'Kỹ sư phần mềm | Công ty ABC | 2021 - 2023',
        '- Xây dựng API',
      ].join('\n'),
    );

    expect(result.content.summary).toContain('Kỹ sư phần mềm với 4 năm kinh nghiệm');
    expect(result.content.summary).not.toContain('MY JOURNEY');
    expect(result.content.summary).not.toContain('should not leak');
    expect(result.content.additionalSections[0]).toMatchObject({ title: 'MY JOURNEY' });
    expect(result.content.additionalSections[0]?.items.join(' ')).toContain('should not leak');
    expect(result.content.experience).toHaveLength(1);
    expect(result.content.experience[0].role).toBe('Kỹ sư phần mềm');
  });

  it('does not fill summary from unknown uppercase sections when no summary exists', () => {
    const result = parseCvWithRules(
      [
        'Jane Doe',
        'jane@example.com',
        'MY JOURNEY',
        'A long paragraph that looks like prose but belongs to an unknown section and must not become the summary.',
        'EXPERIENCE',
        'Engineer | Acme | 2022 - 2023',
        '- Built APIs',
      ].join('\n'),
    );

    expect(result.content.summary).toBe('');
    expect(result.content.experience).toHaveLength(1);
  });

  it('picks the real uppercase name, ignores placeholders, and does not take body URLs as website', () => {
    const result = parseCvWithRules(
      [
        'MỤC TIÊU NGHỀ NGHIỆP',
        'Học hỏi và phát triển trong môi trường công nghệ.',
        'Minh Khai - Bắc Từ Liêm - Hà Nội',
        '096 506 7842',
        'lecongtien.dev@gmail.com',
        'LÊ CÔNG TIẾN',
        'KINH NGHIỆM',
        'Lập trình viên | MISA PLUS | 08/2023 - 05/2024',
        '- Phát triển website',
        'DỰ ÁN',
        'SUNBEE | Cá nhân | 2022 - 2023',
        '- Crawl dữ liệu từ http://yahoo.co.jp về website',
        'SKILLS',
        'Languages: PHP, JavaScript',
      ].join('\n'),
    );

    expect(result.content.contact.fullName).toBe('LÊ CÔNG TIẾN');
    expect(result.content.contact.phone).toBe('096 506 7842');
    expect(result.content.contact.links).toEqual([]);
    expect(result.content.summary).toContain('Học hỏi và phát triển');

    const template = parseCvWithRules(
      [
        'Full Name',
        'Email: Email Address',
        'Phone Number',
        'City, State ZIP',
        'EDUCATION',
        'University | B.Sc. | 2020 - 2024',
      ].join('\n'),
    );
    expect(template.content.contact.fullName).toBe('');
    expect(template.content.contact.email).toBe('');
    expect(template.content.contact.phone).toBe('');
  });

  it('preserves a visually emphasized title-case heading as an additional section', () => {
    const result = parseCvWithRules(
      'Alex Morgan\nSUMMARY\nA concise professional summary.\nSelected Contributions\nLed a community project.',
      ['Selected Contributions'],
    );
    expect(result.content.additionalSections).toContainEqual({
      id: expect.any(String),
      title: 'Selected Contributions',
      items: ['Led a community project.'],
    });
  });

  it('keeps date-less entries and treats date-like bullet text as content', () => {
    const result = parseCvWithRules(
      [
        'Jane Doe',
        'Experience',
        'Engineer | Acme | 2020 - 2022',
        '- Built APIs',
        'Volunteer Mentor | Community Lab',
        '- Guided students through 2021 - 2022 projects',
        'Projects',
        'Portfolio | Developer',
        '- Redesigned the site in 2020 - 2021',
      ].join('\n'),
    );

    expect(result.content.experience).toHaveLength(2);
    expect(result.content.experience[1]).toMatchObject({
      role: 'Volunteer Mentor',
      company: 'Community Lab',
      startDate: '',
      endDate: '',
      isCurrent: false,
      highlights: ['Guided students through 2021 - 2022 projects'],
    });
    expect(result.content.projects).toHaveLength(1);
    expect(result.content.projects[0]).toMatchObject({
      name: 'Portfolio',
      role: 'Developer',
      url: '',
      startDate: '',
      endDate: '',
      isCurrent: false,
      highlights: ['Redesigned the site in 2020 - 2021'],
    });
  });

  it('does not split a body sentence containing a date range into a new entry', () => {
    const result = parseCvWithRules(
      [
        'Jane Doe',
        'Experience',
        'Engineer | Acme | 2020 - 2022',
        'Responsible for the platform roadmap from 2020 - 2022 across teams.',
        '- Built APIs',
        'Education',
        'State University | B.Sc. in Computer Science | 2018 - 2022',
        'GPA 3.9/4.0',
      ].join('\n'),
    );

    expect(result.content.experience).toHaveLength(1);
    expect(result.content.experience[0]).toMatchObject({
      startDate: '2020',
      endDate: '2022',
      highlights: [
        'Responsible for the platform roadmap from 2020 - 2022 across teams.',
        'Built APIs',
      ],
    });
    expect(result.content.education).toHaveLength(1);
    expect(result.content.education[0]).toMatchObject({
      institution: 'State University',
      degree: 'B.Sc. in Computer Science',
      fieldOfStudy: 'Computer Science',
      startDate: '2018',
      endDate: '2022',
      gpa: '3.9/4.0',
      details: [],
    });
  });

  it('extracts field of study, GPA and location from multi-line education entries', () => {
    const result = parseCvWithRules(
      [
        'Jane Doe',
        'Education',
        'Example University | Bachelor of Science in Computer Science | 2018 - 2022 | GPA: 3.9/4.0 | Boston, MA',
        'Other College | Master of Science in Data Science',
        '2019 - 2021',
        'GPA 3.7/4.0',
      ].join('\n'),
    );

    expect(result.content.education).toHaveLength(2);
    expect(result.content.education[0]).toMatchObject({
      institution: 'Example University',
      degree: 'Bachelor of Science in Computer Science',
      fieldOfStudy: 'Computer Science',
      location: 'Boston, MA',
      startDate: '2018',
      endDate: '2022',
      gpa: '3.9/4.0',
    });
    expect(result.content.education[1]).toMatchObject({
      institution: 'Other College',
      degree: 'Master of Science in Data Science',
      fieldOfStudy: 'Data Science',
      startDate: '2019',
      endDate: '2021',
      gpa: '3.7/4.0',
      details: [],
    });
  });

  it('validates project URLs and avoids using roles, locations, or library names as contact data', () => {
    const result = parseCvWithRules(
      [
        'Kỹ sư phần mềm',
        'TP. Hồ Chí Minh, Việt Nam',
        'Email: hello@example.com',
        'Tech: Node.js',
        'Projects',
        'Portfolio | Developer | Node.js',
        '- Built a portfolio site',
      ].join('\n'),
    );

    expect(result.content.contact.fullName).toBe('');
    expect(result.content.contact.headline).toBe('Kỹ sư phần mềm');
    expect(result.content.contact.location).toBe('TP. Hồ Chí Minh, Việt Nam');
    expect(result.content.contact.email).toBe('hello@example.com');
    expect(result.content.contact.links).toEqual([]);
    expect(result.content.projects[0]).toMatchObject({
      name: 'Portfolio',
      role: 'Developer',
      url: '',
    });
  });
});
