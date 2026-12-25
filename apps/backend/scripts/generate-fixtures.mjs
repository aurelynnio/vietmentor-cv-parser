import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const fixturesDir = path.join(root, 'tests', 'fixtures');
const fontsDir = path.resolve(root, '..', 'frontend', 'public', 'fonts');

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 50;
const BOTTOM = 56;

const COLOR_TEXT = rgb(0.06, 0.09, 0.16);
const COLOR_MUTED = rgb(0.28, 0.33, 0.41);
const COLOR_ACCENT = rgb(0.2, 0.25, 0.55);
const COLOR_RULE = rgb(0.72, 0.76, 0.82);

function wrapText(font, text, size, maxWidth) {
  const paragraphs = String(text).split('\n');
  const lines = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

class CvWriter {
  constructor(doc, fonts, options = {}) {
    this.doc = doc;
    this.fonts = fonts;
    this.x = options.x ?? MARGIN;
    this.width = options.width ?? PAGE_WIDTH - MARGIN * 2;
    this.y = options.y ?? PAGE_HEIGHT - 58;
    this.bottom = options.bottom ?? BOTTOM;
    this.allowNewPages = options.allowNewPages ?? true;
    this.page = options.page ?? doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  }

  ensure(height) {
    if (this.y - height >= this.bottom) return;
    if (!this.allowNewPages) {
      throw new Error('Column content overflowed the single-page fixture layout');
    }
    this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.y = PAGE_HEIGHT - 58;
  }

  line(text, options = {}) {
    const {
      size = 10,
      font = 'regular',
      color = COLOR_TEXT,
      lineHeight = size * 1.4,
      indent = 0,
      gapAfter = 0,
      maxWidth = this.width - indent,
    } = options;

    const chosenFont = this.fonts[font];
    const lines = wrapText(chosenFont, text, size, maxWidth);

    for (const currentLine of lines) {
      this.ensure(lineHeight);
      if (currentLine) {
        this.page.drawText(currentLine, {
          x: this.x + indent,
          y: this.y,
          size,
          font: chosenFont,
          color,
        });
      }
      this.y -= lineHeight;
    }

    if (gapAfter) this.y -= gapAfter;
  }

  sectionTitle(title) {
    this.ensure(28);
    this.y -= 8;
    this.page.drawText(title.toUpperCase(), {
      x: this.x,
      y: this.y,
      size: 11,
      font: this.fonts.bold,
      color: COLOR_ACCENT,
    });
    this.page.drawLine({
      start: { x: this.x, y: this.y - 5 },
      end: { x: this.x + this.width, y: this.y - 5 },
      thickness: 0.8,
      color: COLOR_RULE,
    });
    this.y -= 21;
  }

  bullet(text) {
    const indent = 12;
    const chosenFont = this.fonts.regular;
    const lines = wrapText(chosenFont, text, 9.5, this.width - indent - 8);
    this.ensure(lines.length * 13.2);
    this.page.drawText('•', {
      x: this.x + 2,
      y: this.y,
      size: 9.5,
      font: chosenFont,
      color: COLOR_MUTED,
    });
    for (const currentLine of lines) {
      this.ensure(13.2);
      this.page.drawText(currentLine, {
        x: this.x + indent,
        y: this.y,
        size: 9.5,
        font: chosenFont,
        color: COLOR_TEXT,
      });
      this.y -= 13.2;
    }
  }
}

async function createDocument(fontBytes) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(fontBytes.regular);
  const bold = await doc.embedFont(fontBytes.bold);
  doc.setTitle('Anonymized sample CV');
  doc.setAuthor('Sample Fixture Generator');
  return { doc, fonts: { regular, bold } };
}

function buildEnglishCv(doc, fonts) {
  const w = new CvWriter(doc, fonts);

  w.line('Alex Morgan', { size: 22, font: 'bold', lineHeight: 27 });
  w.line('Senior Software Engineer', { size: 11, color: COLOR_MUTED, lineHeight: 15 });
  w.line(
    'alex.morgan@example.com | +1 415 555 0134 | San Francisco, CA | linkedin.com/in/alexmorgan | github.com/alexmorgan | alexmorgan.dev',
    { size: 9, color: COLOR_MUTED, lineHeight: 13 },
  );

  w.sectionTitle('Summary');
  w.line(
    'Senior software engineer with 6+ years of experience building reliable web platforms and distributed services. Focused on clean architecture, measurable performance improvements, and mentoring cross-functional teams.',
    { size: 9.5, lineHeight: 13.5 },
  );

  w.sectionTitle('Experience');
  w.line('Senior Software Engineer | Northwind Labs | San Francisco, CA | Jan 2023 - Present', {
    size: 10,
    font: 'bold',
    lineHeight: 14,
  });
  w.bullet(
    'Led the migration of a monolithic billing service to modular TypeScript services, reducing p95 latency by 38%.',
  );
  w.bullet(
    'Designed an event-driven notification pipeline that processes 4 million jobs per month with 99.95% delivery success.',
  );
  w.bullet(
    'Mentored four engineers and introduced RFC reviews that cut production regressions by 25%.',
  );
  w.line('', { lineHeight: 4 });

  w.line('Software Engineer | Brightline Systems | Austin, TX | Jun 2020 - Dec 2022', {
    size: 10,
    font: 'bold',
    lineHeight: 14,
  });
  w.bullet(
    'Built customer-facing dashboards in React and TypeScript, improving weekly active usage by 22%.',
  );
  w.bullet(
    'Automated deployment checks with GitHub Actions and reduced release rollback time from 40 to 8 minutes.',
  );
  w.line('', { lineHeight: 4 });

  w.sectionTitle('Education');
  w.line(
    'University of California, Berkeley | B.Sc. in Computer Science | 2016 - 2020 | GPA: 3.8/4.0',
    {
      size: 10,
      font: 'bold',
      lineHeight: 14,
    },
  );
  w.line('Coursework: Distributed Systems, Databases, Algorithms, Human-Computer Interaction', {
    size: 9.5,
    color: COLOR_MUTED,
    lineHeight: 13.5,
  });

  w.sectionTitle('Skills');
  w.line('Languages: TypeScript, Python, Go, SQL', { size: 9.5, lineHeight: 13.5 });
  w.line('Backend: Node.js, PostgreSQL, Redis, REST APIs, GraphQL', {
    size: 9.5,
    lineHeight: 13.5,
  });
  w.line('Tools: Docker, Kubernetes, AWS, GitHub Actions, Terraform', {
    size: 9.5,
    lineHeight: 13.5,
  });

  w.sectionTitle('Projects');
  w.line('CV Insight | Full-stack Developer | github.com/alexmorgan/cv-insight | 2024 - Present', {
    size: 10,
    font: 'bold',
    lineHeight: 14,
  });
  w.line('Tech stack: TypeScript, Next.js, PostgreSQL, Tailwind CSS', {
    size: 9.5,
    color: COLOR_MUTED,
    lineHeight: 13.5,
  });
  w.bullet(
    'Open-source CV parser that extracts six structured sections from PDF resumes and exports clean single-column PDFs.',
  );
  w.bullet(
    'Added offline unit and integration tests with Vitest and deployed the app on a free hosting tier.',
  );
}

function buildVietnameseCv(doc, fonts) {
  const w = new CvWriter(doc, fonts);

  w.line('Nguyễn Thị Minh Anh', { size: 22, font: 'bold', lineHeight: 27 });
  w.line('Kỹ sư phần mềm', { size: 11, color: COLOR_MUTED, lineHeight: 15 });
  w.line(
    'minhanh.nguyen@example.com | +84 912 345 678 | TP. Hồ Chí Minh, Việt Nam | linkedin.com/in/minhanhnguyen | github.com/minhanhnguyen',
    { size: 9, color: COLOR_MUTED, lineHeight: 13 },
  );

  w.sectionTitle('Mục tiêu nghề nghiệp');
  w.line(
    'Kỹ sư phần mềm với hơn 4 năm kinh nghiệm xây dựng hệ thống web có khả năng mở rộng, chú trọng chất lượng mã nguồn và trải nghiệm người dùng. Mong muốn đóng góp vào các sản phẩm giáo dục giúp học viên Việt Nam tiếp cận cơ hội quốc tế.',
    { size: 9.5, lineHeight: 13.5 },
  );

  w.sectionTitle('Kinh nghiệm làm việc');
  w.line(
    'Kỹ sư phần mềm cấp cao | Công ty TNHH Đông Dương | TP. Hồ Chí Minh | Tháng 3/2022 - Hiện tại',
    {
      size: 10,
      font: 'bold',
      lineHeight: 14,
    },
  );
  w.bullet('Thiết kế và triển khai nền tảng học trực tuyến phục vụ hơn 50.000 học viên mỗi tháng.');
  w.bullet(
    'Tối ưu thời gian tải trang 45% bằng cách tách nhỏ gói JavaScript và bộ nhớ đệm thông minh.',
  );
  w.bullet(
    'Hướng dẫn 3 lập trình viên mới, xây dựng quy trình kiểm thử tự động cho toàn bộ luồng thanh toán.',
  );
  w.line('', { lineHeight: 4 });

  w.line(
    'Lập trình viên Frontend | Công ty Cổ phần Ánh Dương | Hà Nội | Tháng 6/2020 - Tháng 2/2022',
    {
      size: 10,
      font: 'bold',
      lineHeight: 14,
    },
  );
  w.bullet(
    'Phát triển giao diện quản trị bằng React và TypeScript cho hệ thống quản lý đào tạo nội bộ.',
  );
  w.bullet(
    'Phối hợp với nhóm thiết kế để chuẩn hóa bộ thành phần giao diện, giảm 30% thời gian phát triển tính năng.',
  );
  w.line('', { lineHeight: 4 });

  w.sectionTitle('Học vấn');
  w.line(
    'Đại học Bách khoa TP. Hồ Chí Minh | Kỹ sư Công nghệ thông tin | 2016 - 2020 | GPA: 3.6/4.0',
    {
      size: 10,
      font: 'bold',
      lineHeight: 14,
    },
  );
  w.line('Đồ án tốt nghiệp: Hệ thống gợi ý lộ trình học tập cá nhân hóa cho sinh viên.', {
    size: 9.5,
    color: COLOR_MUTED,
    lineHeight: 13.5,
  });

  w.sectionTitle('Kỹ năng');
  w.line('Ngôn ngữ: TypeScript, JavaScript, Python, SQL', { size: 9.5, lineHeight: 13.5 });
  w.line('Công nghệ: React, Next.js, Node.js, PostgreSQL, Redis', { size: 9.5, lineHeight: 13.5 });
  w.line('Công cụ: Docker, Git, GitHub Actions, Figma', { size: 9.5, lineHeight: 13.5 });

  w.sectionTitle('Dự án');
  w.line(
    'VietMentor Study Hub | Trưởng nhóm phát triển | github.com/minhanhnguyen/study-hub | Tháng 5/2023 - Hiện tại',
    {
      size: 10,
      font: 'bold',
      lineHeight: 14,
    },
  );
  w.line('Công nghệ: Next.js, TypeScript, PostgreSQL, Tailwind CSS', {
    size: 9.5,
    color: COLOR_MUTED,
    lineHeight: 13.5,
  });
  w.bullet(
    'Nền tảng quản lý lộ trình du học cho học viên với bảng tiến độ, nhắc việc và kho tài liệu.',
  );
  w.bullet('Tích hợp tìm kiếm toàn văn và xuất báo cáo tiến độ hằng tuần cho phụ huynh.');

  w.sectionTitle('Chứng chỉ & năng lực khác');
  w.bullet('AWS Certified Cloud Practitioner (2023)');
  w.bullet('Tiếng Anh: IELTS 7.5');
}

function buildMessyCv(doc, fonts) {
  const w = new CvWriter(doc, fonts, { allowNewPages: false, y: PAGE_HEIGHT - 58 });

  // Full-width header, including an unlabelled summary paragraph.
  w.line('Trần Quốc Bảo', { size: 21, font: 'bold', lineHeight: 26 });
  w.line('Full-stack Developer', { size: 11, color: COLOR_MUTED, lineHeight: 15 });
  w.line(
    'Lập trình viên full-stack với 5 năm kinh nghiệm xây dựng sản phẩm web hiện đại, thành thạo React, TypeScript và Node.js. Luôn chú trọng trải nghiệm người dùng, hiệu năng và chất lượng mã nguồn.',
    { size: 9.5, lineHeight: 13.5 },
  );

  const columnTop = w.y - 14;

  const left = new CvWriter(doc, fonts, {
    x: MARGIN,
    width: 200,
    y: columnTop,
    allowNewPages: false,
    page: w.page,
  });

  const right = new CvWriter(doc, fonts, {
    x: 305,
    width: PAGE_WIDTH - 305 - MARGIN,
    y: columnTop,
    allowNewPages: false,
    page: w.page,
  });

  // Left sidebar: contact details, skills, education, and an unclassified block.
  left.line('Email: bao.tran@example.com', { size: 9, lineHeight: 13 });
  left.line('Điện thoại: +84 987 654 321', { size: 9, lineHeight: 13 });
  left.line('GitHub: github.com/quocbao', { size: 9, lineHeight: 13 });
  left.line('Địa chỉ: Hà Nội, Việt Nam', { size: 9, lineHeight: 13 });

  left.sectionTitle('Kỹ năng');
  left.line('Frontend: React, TypeScript, Next.js, Tailwind CSS', { size: 9, lineHeight: 12.5 });
  left.line('Backend: Node.js, Express, PostgreSQL, Redis', { size: 9, lineHeight: 12.5 });
  left.line('Công cụ: Docker, Git, Vercel, Figma', { size: 9, lineHeight: 12.5 });

  left.sectionTitle('Học vấn');
  left.line(
    'Đại học Công nghệ - Đại học Quốc gia Hà Nội | Cử nhân Khoa học Máy tính | 2015 - 2019 | GPA: 3.5/4.0',
    {
      size: 9,
      font: 'bold',
      lineHeight: 12.5,
    },
  );

  left.sectionTitle('Chứng chỉ');
  left.line('IELTS 7.0 (2021)', { size: 9, lineHeight: 12.5 });

  // Right main column: experience and projects with mixed date formats.
  right.sectionTitle('Kinh nghiệm làm việc');
  right.line('Senior Frontend Developer — VNG Cloud', {
    size: 9.5,
    font: 'bold',
    lineHeight: 13,
  });
  right.line('Tháng 3/2024 - Hiện tại', {
    size: 9,
    color: COLOR_MUTED,
    lineHeight: 12,
  });
  right.bullet(
    'Dẫn dắt nhóm 4 người phát triển cổng quản trị dịch vụ đám mây cho khách hàng doanh nghiệp.',
  );
  right.bullet(
    'Giảm 35% thời gian tải biểu đồ bằng cách tối ưu truy vấn và dùng bộ nhớ đệm phía máy chủ.',
  );
  right.line('', { lineHeight: 3 });

  right.line('Frontend Developer | Shopee | 09/2022 - 02/2024', {
    size: 9.5,
    font: 'bold',
    lineHeight: 13,
  });
  right.bullet(
    'Phát triển các màn hình quản lý đơn hàng bằng React, TypeScript và hệ thống thiết kế nội bộ.',
  );
  right.bullet(
    'Viết kiểm thử đơn vị và kiểm thử tích hợp, nâng độ bao phủ mã nguồn từ 48% lên 76%.',
  );
  right.line('', { lineHeight: 3 });

  right.line('Web Developer @ Freelance | 2021 - 2022', {
    size: 9.5,
    font: 'bold',
    lineHeight: 13,
  });
  right.bullet(
    'Xây dựng website bán hàng cho các doanh nghiệp nhỏ, tích hợp thanh toán trực tuyến và quản trị nội dung.',
  );
  right.line('', { lineHeight: 3 });

  right.sectionTitle('Dự án');
  right.line('CV Builder — Personal Project | 2021 - 2023', {
    size: 9.5,
    font: 'bold',
    lineHeight: 13,
  });
  right.line('Tech stack: React, TypeScript, Vite', {
    size: 9,
    color: COLOR_MUTED,
    lineHeight: 12.5,
  });
  right.bullet(
    'Công cụ tạo CV trực tuyến hỗ trợ nhiều mẫu, kéo thả và xuất PDF tiếng Việt chính xác.',
  );
  right.bullet('Triển khai tự động lên hosting miễn phí sau mỗi lần hợp nhất vào nhánh chính.');

  right.line('', { lineHeight: 4 });
  right.line(
    'Study Notes API | Backend Developer | github.com/quocbao/study-notes-api | 2020 - 2021',
    {
      size: 9.5,
      font: 'bold',
      lineHeight: 13,
    },
  );
  right.line('Công nghệ: Node.js, Express, PostgreSQL', {
    size: 9,
    color: COLOR_MUTED,
    lineHeight: 12.5,
  });
  right.bullet('API quản lý ghi chú học tập có xác thực, phân quyền và tài liệu OpenAPI đầy đủ.');
}

// ---------------------------------------------------------------------------
// Image-only scanned fixture
// ---------------------------------------------------------------------------

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function createScannedPagePng(width, height) {
  const raw = Buffer.alloc((width * 4 + 1) * height);

  const setPixel = (x, y, r, g, b) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const offset = y * (width * 4 + 1) + 1 + x * 4;
    raw[offset] = r;
    raw[offset + 1] = g;
    raw[offset + 2] = b;
    raw[offset + 3] = 255;
  };

  const fillRect = (x0, y0, w, h, color) => {
    for (let y = y0; y < y0 + h; y += 1) {
      for (let x = x0; x < x0 + w; x += 1) {
        setPixel(x, y, color[0], color[1], color[2]);
      }
    }
  };

  // Off-white page background.
  fillRect(0, 0, width, height, [248, 250, 252]);

  // Simulated header and text bars (rasterized, no text layer).
  fillRect(54, 52, 300, 26, [15, 23, 42]);
  fillRect(54, 92, 220, 10, [100, 116, 139]);
  fillRect(54, 118, 490, 2, [203, 213, 225]);

  fillRect(54, 148, 150, 14, [30, 64, 175]);
  for (let i = 0; i < 4; i += 1) {
    fillRect(54, 178 + i * 18, 480 - (i % 2) * 70, 7, [148, 163, 184]);
  }

  fillRect(54, 276, 170, 14, [30, 64, 175]);
  for (let block = 0; block < 3; block += 1) {
    const top = 310 + block * 92;
    fillRect(54, top, 260, 10, [51, 65, 85]);
    fillRect(360, top, 110, 10, [148, 163, 184]);
    for (let i = 0; i < 3; i += 1) {
      fillRect(66, top + 22 + i * 16, 450 - i * 35, 6, [148, 163, 184]);
    }
  }

  // Simulated photo box.
  fillRect(440, 40, 104, 124, [203, 213, 225]);
  fillRect(452, 54, 80, 80, [148, 163, 184]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function buildScannedPdf() {
  const doc = await PDFDocument.create();
  doc.setTitle('Anonymized scanned CV (image only)');
  const png = createScannedPagePng(600, 850);
  const image = await doc.embedPng(png);
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  page.drawImage(image, { x: 0, y: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT });
  return doc.save();
}

async function main() {
  fs.mkdirSync(fixturesDir, { recursive: true });

  const fontBytes = {
    regular: fs.readFileSync(path.join(fontsDir, 'NotoSans-Regular.ttf')),
    bold: fs.readFileSync(path.join(fontsDir, 'NotoSans-Bold.ttf')),
  };

  const en = await createDocument(fontBytes);
  buildEnglishCv(en.doc, en.fonts);
  fs.writeFileSync(path.join(fixturesDir, 'sample-cv-en.pdf'), await en.doc.save());

  const vi = await createDocument(fontBytes);
  buildVietnameseCv(vi.doc, vi.fonts);
  fs.writeFileSync(path.join(fixturesDir, 'sample-cv-vi.pdf'), await vi.doc.save());

  const messy = await createDocument(fontBytes);
  buildMessyCv(messy.doc, messy.fonts);
  fs.writeFileSync(path.join(fixturesDir, 'sample-cv-messy.pdf'), await messy.doc.save());

  fs.writeFileSync(path.join(fixturesDir, 'sample-scanned.pdf'), await buildScannedPdf());

  console.log(`Generated fixtures in ${fixturesDir}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
