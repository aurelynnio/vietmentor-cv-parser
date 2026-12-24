import fs from 'node:fs';
import path from 'node:path';
import { renderToBuffer } from '@react-pdf/renderer';
import { extractText } from 'unpdf';
import { describe, expect, it } from 'vitest';
import { buildPdfFilename, CvPdfDocument } from '@/components/pdf/CvPdfDocument';
import { createEmptyContent, createEmptyEducation, type CVData } from '@cv/contracts';

const fontsDir = path.join(process.cwd(), 'public', 'fonts');
const fontSources = {
  regular: path.join(fontsDir, 'NotoSans-Regular.ttf'),
  bold: path.join(fontsDir, 'NotoSans-Bold.ttf'),
};

const VIETNAMESE_TEST_STRING =
  'Lê Minh Khôi — Kỹ sư phần mềm, Đắk Lắk, TP. Hồ Chí Minh (ă â đ ê ô ơ ư ỳ ý ỷ ỹ ỵ Ắ Ẳ Ẵ Ặ)';

function makeSampleCv(): CVData {
  return {
    contact: {
      fullName: 'Lê Minh Khôi',
      headline: 'Kỹ sư phần mềm',
      email: 'khoi.le@example.com',
      phone: '+84 912 345 678',
      location: 'Đắk Lắk, TP. Hồ Chí Minh',
      links: [
        { id: 'link-1', label: 'LinkedIn', url: 'linkedin.com/in/leminhkhoi' },
        { id: 'link-2', label: 'GitHub', url: 'github.com/leminhkhoi' },
        { id: 'link-3', label: 'Website', url: 'leminhkhoi.dev' },
      ],
      otherDetails: ['Zalo: 0912 345 678'],
    },
    summary: `${VIETNAMESE_TEST_STRING}\nDòng thứ hai được giữ nguyên xuống dòng.`,
    experience: [
      {
        id: 'exp-1',
        role: 'Kỹ sư phần mềm cấp cao',
        company: 'Công ty TNHH Ví Dụ',
        location: 'TP. Hồ Chí Minh',
        startDate: 'Tháng 3/2023',
        endDate: '',
        isCurrent: true,
        highlights: ['Xây dựng nền tảng web bằng TypeScript và Next.js.'],
      },
    ],
    education: [
      {
        id: 'edu-1',
        institution: 'Đại học Bách khoa TP. Hồ Chí Minh',
        degree: 'Kỹ sư',
        fieldOfStudy: 'Khoa học Máy tính',
        startDate: '2017',
        endDate: '2021',
        gpa: '3.7/4.0',
        isCurrent: false,
        details: ['Đồ án tốt nghiệp: Xử lý văn bản tiếng Việt.', 'Học bổng khuyến khích học tập.'],
      },
    ],
    skills: [
      {
        id: 'skill-1',
        category: 'Ngôn ngữ',
        items: ['TypeScript', 'Python', 'SQL'],
      },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'CV Studio',
        role: 'Full-stack Developer',
        description: 'Một ứng dụng chỉnh sửa CV.',
        url: 'github.com/leminhkhoi/cv-studio',
        startDate: '2024',
        endDate: 'Present',
        technologies: ['Next.js', 'Tailwind CSS'],
        isCurrent: true,
        highlights: ['Xuất PDF một cột hỗ trợ đầy đủ dấu tiếng Việt.'],
      },
    ],
    additionalSections: [{ id: 'add-1', title: 'Chứng chỉ', items: ['AWS Certified Cloud Practitioner'] }],
    meta: {
      fileName: 'sample-cv-vi.pdf',
      fileSize: 12345,
      method: 'rules',
      warnings: [],
      sectionReview: [],
      parsedAt: '2026-12-21T06:00:00.000Z',
      pageCount: 1,
    },
  };
}

describe('CV PDF export', () => {
  it('builds safe ASCII filenames including Vietnamese đ/Đ', () => {
    expect(buildPdfFilename('Lê Minh Khôi')).toBe('le-minh-khoi-cv.pdf');
    expect(buildPdfFilename('Đặng Thị Ánh')).toBe('dang-thi-anh-cv.pdf');
    expect(buildPdfFilename('   ')).toBe('cv-edited.pdf');
  });

  it('renders a valid PDF preserving exact edited text and Vietnamese diacritics', async () => {
    const buffer = await renderToBuffer(
      <CvPdfDocument data={makeSampleCv()} fontSources={fontSources} />,
    );
    const bytes = new Uint8Array(buffer);
    expect(Buffer.from(bytes.subarray(0, 5)).toString('ascii')).toBe('%PDF-');

    const previewPath = process.env.CV_PREVIEW_PDF_PATH;
    if (previewPath) {
      fs.mkdirSync(path.dirname(previewPath), { recursive: true });
      fs.writeFileSync(previewPath, bytes);
    }

    const extracted = await extractText(bytes, { mergePages: true });
    expect(extracted.text).toContain('Lê Minh Khôi');
    expect(extracted.text).toContain('Đắk Lắk');
    expect(extracted.text).toContain('Kỹ sư phần mềm');
    expect(extracted.text).toContain('ă â đ ê ô ơ ư ỳ ý ỷ ỹ ỵ Ắ Ẳ Ẵ Ặ');
    expect(extracted.text).toContain('Dòng thứ hai được giữ nguyên xuống dòng.');
    expect(extracted.text).toContain('Tháng 3/2023 – Present');
    expect(extracted.text).toContain('Học bổng khuyến khích học tập.');
    expect(extracted.text).toContain('Zalo: 0912 345 678');
    expect(extracted.text).toContain('Technologies: Next.js, Tailwind CSS');
    expect(extracted.text).toContain('AWS Certified Cloud Practitioner');
    expect(extracted.text).toContain('Một ứng dụng chỉnh sửa CV.');
    expect(extracted.text).toContain('2024 – Present');

    expect(fs.existsSync(fontSources.regular)).toBe(true);
    expect(fs.existsSync(fontSources.bold)).toBe(true);
  });

  it('exports education locations, including location-only entries', async () => {
    const data = makeSampleCv();
    data.education = [
      { ...data.education[0], location: 'Da Nang Campus' },
      { ...createEmptyEducation(), location: 'Hue Campus' },
    ];
    const buffer = await renderToBuffer(<CvPdfDocument data={data} fontSources={fontSources} />);
    const extracted = await extractText(new Uint8Array(buffer), { mergePages: true });

    expect(extracted.text).toContain('Da Nang Campus');
    expect(extracted.text).toContain('Hue Campus');
  });

  it('omits completely empty sections from the exported PDF', async () => {
    const minimal: CVData = {
      ...createEmptyContent(),
      contact: {
        fullName: 'Trần An',
        headline: '',
        email: 'an@example.com',
        phone: '',
        location: '',
        links: [],
        otherDetails: [],
      },
      summary: '',
      experience: [],
      education: [],
      skills: [],
      projects: [],
      meta: {
        fileName: 'minimal.pdf',
        fileSize: 1000,
        method: 'rules',
        warnings: [],
        sectionReview: [],
        parsedAt: '2026-12-21T06:00:00.000Z',
        pageCount: 1,
      },
    };

    const buffer = await renderToBuffer(
      <CvPdfDocument data={minimal} fontSources={fontSources} />,
    );
    const extracted = await extractText(new Uint8Array(buffer), { mergePages: true });
    expect(extracted.text).toContain('Trần An');
    expect(extracted.text).toContain('an@example.com');
    expect(extracted.text).not.toMatch(/\bSUMMARY\b/i);
    expect(extracted.text).not.toMatch(/\bEXPERIENCE\b/i);
    expect(extracted.text).not.toMatch(/\bEDUCATION\b/i);
    expect(extracted.text).not.toMatch(/\bSKILLS\b/i);
    expect(extracted.text).not.toMatch(/\bPROJECTS\b/i);
  });
});
