import fs from 'node:fs';
import path from 'node:path';
import { ParsedCvSchema } from '@cv/contracts';
import { extractPdfText } from '../src/lib/pdf-extract';
import { parseCvText, type ParseCvResult } from '../src/lib/parser';

interface BenchmarkCase {
  name: string;
  fixture: string;
  expected: Record<string, string[]>;
  mockedContact: { fullName: string; headline: string; email: string };
}

const fixturesDir = path.join(process.cwd(), 'tests', 'fixtures');
const cases: BenchmarkCase[] = [
  {
    name: 'English',
    fixture: 'sample-cv-en.pdf',
    expected: {
      'contact.fullName': ['Alex Morgan'],
      'contact.email': ['alex.morgan@example.com'],
      'experience[0].role': ['Senior Software Engineer'],
      'experience[0].company': ['Northwind Labs'],
      'experience[0].startDate': ['Jan 2023'],
      'education[0].institution': ['University of California, Berkeley'],
      'skills[0].items': ['TypeScript', 'Python', 'Go', 'SQL'],
      'projects[0].name': ['CV Insight'],
      'additionalSections[0].items': [],
    },
    mockedContact: {
      fullName: 'Alex Morgan',
      headline: 'Senior Software Engineer',
      email: 'alex.morgan@example.com',
    },
  },
  {
    name: 'Vietnamese',
    fixture: 'sample-cv-vi.pdf',
    expected: {
      'contact.fullName': ['Nguyễn Thị Minh Anh'],
      'contact.email': ['minhanh.nguyen@example.com'],
      'experience[0].role': ['Kỹ sư phần mềm cấp cao'],
      'experience[0].company': ['Công ty TNHH Đông Dương'],
      'experience[0].startDate': ['Tháng 3/2022'],
      'education[0].institution': ['Đại học Bách khoa TP. Hồ Chí Minh'],
      'skills[0].items': ['TypeScript', 'JavaScript', 'Python', 'SQL'],
      'projects[0].name': ['VietMentor Study Hub'],
      'additionalSections[0].items': [
        'AWS Certified Cloud Practitioner (2023)',
        'Tiếng Anh: IELTS 7.5',
      ],
    },
    mockedContact: {
      fullName: 'Nguyễn Thị Minh Anh',
      headline: 'Kỹ sư phần mềm',
      email: 'minhanh.nguyen@example.com',
    },
  },
];

function flatten(result: ParseCvResult): Record<string, string[]> {
  const content = result.content;
  const values: Record<string, string[]> = {
    'contact.fullName': [content.contact.fullName],
    'contact.email': [content.contact.email],
  };
  content.experience.forEach((item, index) => {
    values[`experience[${index}].role`] = [item.role];
    values[`experience[${index}].company`] = [item.company];
    values[`experience[${index}].startDate`] = [item.startDate];
  });
  content.education.forEach((item, index) => {
    values[`education[${index}].institution`] = [item.institution];
  });
  content.skills.forEach((item, index) => {
    values[`skills[${index}].items`] = item.items;
  });
  content.projects.forEach((item, index) => {
    values[`projects[${index}].name`] = [item.name];
  });
  content.additionalSections.forEach((item, index) => {
    values[`additionalSections[${index}].items`] = item.items;
  });
  return values;
}

function normalize(value: string): string {
  return value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function score(
  expected: Record<string, string[]>,
  actual: Record<string, string[]>,
): Record<string, unknown> {
  const missing: Array<{ path: string; value: string }> = [];
  const incorrect: Array<{ path: string; expected: string[]; actual: string[] }> = [];
  const duplicates: Array<{ path: string; value: string }> = [];
  const invented: Array<{ path: string; value: string }> = [];

  for (const [field, expectedValues] of Object.entries(expected)) {
    const actualValues = actual[field] ?? [];
    const expectedKeys = new Set(expectedValues.map(normalize));
    const actualKeys = actualValues.map(normalize);

    for (const value of expectedValues) {
      if (!actualKeys.includes(normalize(value))) {
        if (actualValues.length === 0) missing.push({ path: field, value });
        else incorrect.push({ path: field, expected: expectedValues, actual: actualValues });
      }
    }
    const seen = new Set<string>();
    for (const value of actualValues) {
      const key = normalize(value);
      if (seen.has(key)) duplicates.push({ path: field, value });
      else seen.add(key);
      if (key && !expectedKeys.has(key)) invented.push({ path: field, value });
    }
  }

  return {
    counts: {
      missing: missing.length,
      incorrect: incorrect.length,
      duplicate: duplicates.length,
      invented: invented.length,
    },
    details: { missing, incorrect, duplicates, invented },
  };
}

function mockedProviderResponse(contact: BenchmarkCase['mockedContact']): Response {
  const parsed = ParsedCvSchema.parse({
    contact: {
      ...contact,
      phone: null,
      location: null,
      links: [],
      otherDetails: [],
    },
    summary: null,
    experience: [],
    education: [],
    skills: [],
    projects: [],
    additionalSections: [],
  });
  return new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify(parsed) } }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

const originalFetch = globalThis.fetch;
const report = {
  note: 'Synthetic fixture regression baseline. Hybrid responses are mocked; results do not measure live model accuracy.',
  cases: [] as Array<Record<string, unknown>>,
};

try {
  for (const benchmarkCase of cases) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(fixturesDir, benchmarkCase.fixture)));
    const extracted = await extractPdfText(bytes);
    const modes: Record<string, unknown> = {};

    for (const mode of ['rules', 'mockedHybrid'] as const) {
      globalThis.fetch = async () => mockedProviderResponse(benchmarkCase.mockedContact);
      const startedAt = performance.now();
      const result = await parseCvText(
        extracted.text,
        mode === 'rules' ? {} : { GROQ_API_KEY: 'synthetic-benchmark-key' },
        extracted.links,
        extracted.visualHeadingHints,
      );
      modes[mode] = {
        durationMs: Math.round(performance.now() - startedAt),
        parseMethod: result.method,
        ...score(benchmarkCase.expected, flatten(result)),
      };
    }

    report.cases.push({ name: benchmarkCase.name, modes });
  }
} finally {
  globalThis.fetch = originalFetch;
}

console.log(JSON.stringify(report, null, 2));
