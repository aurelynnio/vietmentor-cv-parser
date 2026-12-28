/**
 * Eval chất lượng text reconstruction trên corpus 12 CV tiếng Việt có
 * ground-truth (parse từ generate-samples.mjs). Chạy: npx tsx scripts/eval-text-quality.ts
 *
 * Metric chính: contentRecoveryRate (chuỗi ground-truth xuất hiện nguyên văn
 * trong text trích xuất). CER + word boundary F1 là phụ (vì text trích xuất
 * chứa thêm header/footer nên CER tuyệt đối không phản ánh đúng segmentation).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractPdfText } from '../src/lib/pdf/extract';
import { cer, contentRecoveryRate, wordBoundaryMetrics } from '../tests/helpers/word-metrics';

const here = path.dirname(fileURLToPath(import.meta.url));
const benchmarkRoot = path.resolve(here, '..', '..', '..', 'public-cv-benchmark');
const generatorPath = path.join(benchmarkRoot, 'local-vietnamese-samples', 'generate-samples.mjs');
const pdfDir = path.join(benchmarkRoot, 'local-vietnamese-samples');

interface CvData {
  slug: string;
  name: string;
  title: string;
  location: string;
  summary: string;
  experience: Array<[string, string[]]>;
  education: string;
  skills: string[];
  project: [string, string, string[]];
}

/** Tách mảng `const cvs = [...]` khỏi generator và chạy như dữ liệu thuần. */
function loadGroundTruth(): CvData[] {
  const source = fs.readFileSync(generatorPath, 'utf8');
  const start = source.indexOf('const cvs = [');
  if (start < 0) throw new Error('Không tìm thấy mảng cvs trong generator.');
  const end = source.indexOf('\n];', start);
  if (end < 0) throw new Error('Không tìm thấy kết thúc mảng cvs.');
  const literal = source.slice(start + 'const cvs ='.length, end + 2);
  return new Function(`return ${literal};`)() as CvData[];
}

/** Mọi chuỗi nội dung của một CV cần khôi phục được. */
function groundTruthStrings(cv: CvData): string[] {
  const strings = [
    cv.name,
    cv.title,
    cv.location,
    `Email: ${cv.slug.replaceAll('-', '.')}@example.com | Điện thoại: +84 000 000 000 | Địa chỉ: ${cv.location}`,
    cv.summary,
    cv.education,
    ...cv.skills,
    cv.project[0],
    cv.project[1],
    ...cv.project[2],
  ];
  for (const [heading, bullets] of cv.experience) {
    strings.push(heading, ...bullets);
  }
  return strings;
}

async function main(): Promise<void> {
  const cvs = loadGroundTruth();
  const results: Array<{
    slug: string;
    recovery: number;
    cerValue: number;
    boundaryF1: number;
    missedCount: number;
  }> = [];

  for (const cv of cvs) {
    const pdfPath = path.join(pdfDir, `cv-${cv.slug}.pdf`);
    if (!fs.existsSync(pdfPath)) {
      console.warn(`Thiếu file: ${pdfPath}`);
      continue;
    }
    const bytes = new Uint8Array(fs.readFileSync(pdfPath));
    const extracted = await extractPdfText(bytes);
    const truths = groundTruthStrings(cv);
    const recovery = contentRecoveryRate(truths, extracted.text);
    const reference = truths.join('\n');
    results.push({
      slug: cv.slug,
      recovery: recovery.rate,
      cerValue: cer(reference, extracted.text),
      boundaryF1: wordBoundaryMetrics(reference, extracted.text).f1,
      missedCount: recovery.missed.length,
    });
    if (recovery.missed.length > 0 && process.argv.includes('--verbose')) {
      for (const missed of recovery.missed) {
        console.log(`  [${cv.slug}] THIẾU: ${JSON.stringify(missed.slice(0, 80))}`);
      }
    }
  }

  console.log('\n=== EVAL TEXT QUALITY (corpus 12 CV tiếng Việt) ===\n');
  console.log(
    'slug'.padEnd(38),
    'recovery'.padStart(9),
    'CER'.padStart(8),
    'bndF1'.padStart(8),
    'missed'.padStart(7),
  );
  for (const row of results) {
    console.log(
      row.slug.padEnd(38),
      row.recovery.toFixed(3).padStart(9),
      row.cerValue.toFixed(3).padStart(8),
      row.boundaryF1.toFixed(3).padStart(8),
      String(row.missedCount).padStart(7),
    );
  }
  const avg = (pick: (row: (typeof results)[number]) => number): number =>
    results.length ? results.reduce((sum, row) => sum + pick(row), 0) / results.length : 0;
  console.log('\nTRUNG BÌNH recovery =', avg((r) => r.recovery).toFixed(4));
  console.log('TRUNG BÌNH CER     =', avg((r) => r.cerValue).toFixed(4));
  console.log('TRUNG BÌNH bndF1   =', avg((r) => r.boundaryF1).toFixed(4));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
