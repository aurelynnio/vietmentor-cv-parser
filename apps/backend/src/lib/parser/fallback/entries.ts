import {
  createEmptyEducation,
  createEmptyExperience,
  createEmptyProject,
  createEmptySkillGroup,
  createId,
} from '@cv/contracts';
import { findDateRanges, isPresentMarker } from '../../date-utils';
import { extractFirstValidUrl } from '../../url-utils';
import { BULLET_PREFIX, cleanLine, LOCATION_PATTERN, splitHeader, TECH_LABEL } from './text';

interface BodyLine {
  text: string;
  bullet: boolean;
}

/**
 * Parse các block entry có header, nội dung và mốc thời gian.
 * @param lines - Các dòng trong section.
 * @returns Danh sách entry thô.
 */
function parseEntries(lines: string[]) {
  interface RawEntry {
    header: string;
    body: BodyLine[];
    start: string;
    end: string;
  }
  const entries: RawEntry[] = [];
  let pendingHeader: string[] = [];
  let current: RawEntry | undefined;

  const normalizeHeaderLine = (line: string) =>
    line
      .replace(/^[|｜]\s*/, '')
      .replace(/\s*[|｜]$/, '')
      .trim();
  const isHeaderLike = (line: string) => {
    const trimmed = line.trim();
    return splitHeader(trimmed).length >= 2 && trimmed.length <= 120 && !/[.!?]$/.test(trimmed);
  };
  const isProseLine = (line: string) => {
    const trimmed = line.trim();
    return trimmed.length >= 80 || trimmed.split(/\s+/).length > 8 || /[.!?]$/.test(trimmed);
  };
  const looksLikeStandaloneHeader = (line: string) =>
    /^[\p{Lu}\p{N}]/u.test(line) &&
    line.length <= 80 &&
    !/[.!?,;:：]$/.test(line) &&
    line.split(/\s+/).length <= 6;
  const createEntry = (header: string, start = '', end = ''): RawEntry => {
    const entry = { header, body: [] as BodyLine[], start, end };
    entries.push(entry);
    current = entry;
    return entry;
  };
  const commitPendingHeader = (start = '', end = '') => {
    const header = pendingHeader.filter(Boolean).join(' | ').trim();
    pendingHeader = [];
    return createEntry(header, start, end);
  };
  const appendContinuation = (text: string) => {
    if (!current) current = createEntry('');
    if (current.body.length > 0) {
      current.body[current.body.length - 1].text += ` ${text}`;
    } else {
      current.body.push({ text, bullet: false });
    }
  };

  for (const line of lines) {
    const trimmedLine = line.trim();
    if (!trimmedLine) continue;
    const isBullet = BULLET_PREFIX.test(trimmedLine);
    const isTech = TECH_LABEL.test(trimmedLine);
    const cleaned = cleanLine(trimmedLine);

    // Bullets and tech labels belong to the current entry even when they
    // contain date-like text, and they also finalize a pending header.
    if (isBullet || isTech) {
      if (pendingHeader.length > 0) commitPendingHeader();
      if (!current) current = createEntry('');
      current.body.push({ text: cleaned, bullet: isBullet });
      continue;
    }

    const range = findDateRanges(trimmedLine)[0];
    if (range) {
      const tail = normalizeHeaderLine(
        trimmedLine
          .replace(range.raw, '')
          .replace(/[|｜,\s]+$/g, '')
          .trim(),
      );
      const headerLikeTail = tail ? isHeaderLike(tail) : false;
      const proseLike =
        Boolean(current) &&
        pendingHeader.length === 0 &&
        !headerLikeTail &&
        !isHeaderLike(trimmedLine) &&
        (/[.!?]$/.test(trimmedLine) ||
          trimmedLine.length >= 80 ||
          trimmedLine.split(/\s+/).length > 12);
      if (proseLike) {
        appendContinuation(trimmedLine);
        continue;
      }

      if (pendingHeader.length > 0) {
        if (tail) pendingHeader.push(tail);
        commitPendingHeader(range.start, range.end);
        continue;
      }

      if (tail) {
        createEntry(tail, range.start, range.end);
        continue;
      }

      // A standalone date line should attach to a date-less entry when one is
      // still open; otherwise keep it in the body instead of creating an
      // empty-header entry.
      if (current && !current.start && !current.end) {
        current.start = range.start;
        current.end = range.end;
      } else if (current) {
        current.body.push({ text: trimmedLine, bullet: false });
      } else {
        createEntry('', range.start, range.end);
      }
      continue;
    }

    if (!current && pendingHeader.length === 0 && !/[.!?]$/.test(trimmedLine)) {
      // The first line of a section is usually a header, even when it is a
      // long institution name that has no pipe separator.
      pendingHeader.push(normalizeHeaderLine(cleaned));
      continue;
    }

    if (isHeaderLike(cleaned)) {
      if (pendingHeader.length > 0) commitPendingHeader();
      pendingHeader.push(normalizeHeaderLine(cleaned));
      continue;
    }

    if (pendingHeader.length > 0) {
      if (!isProseLine(cleaned)) {
        pendingHeader.push(normalizeHeaderLine(cleaned));
      } else {
        commitPendingHeader();
        appendContinuation(cleaned);
      }
      continue;
    }

    if (!current) {
      current = createEntry('');
      current.body.push({ text: cleaned, bullet: false });
      continue;
    }

    if (isProseLine(cleaned)) {
      appendContinuation(cleaned);
      continue;
    }

    if (current.body.length === 0) {
      current.body.push({ text: cleaned, bullet: false });
      continue;
    }

    if (
      looksLikeStandaloneHeader(cleaned) &&
      /[.!?]$/.test(current.body[current.body.length - 1].text.trim())
    ) {
      pendingHeader.push(normalizeHeaderLine(cleaned));
    } else if (/^[^:：]{1,40}[:：]/.test(cleaned)) {
      current.body.push({ text: cleaned, bullet: false });
    } else {
      appendContinuation(cleaned);
    }
  }

  if (pendingHeader.length > 0) {
    commitPendingHeader();
  }
  return entries;
}

/**
 * Chuyển entry thô thành các bản ghi kinh nghiệm.
 * @param lines - Các dòng section Experience.
 * @returns Danh sách kinh nghiệm.
 */
export function parseExperience(lines: string[]) {
  return parseEntries(lines).map(({ header, body, start, end }) => {
    const [role = '', company = '', location = ''] = splitHeader(header);
    const isCurrent = isPresentMarker(end);
    return {
      ...createEmptyExperience(),
      id: createId(),
      role,
      company,
      location,
      startDate: start,
      endDate: isCurrent ? '' : end,
      isCurrent,
      highlights: body.filter((line) => !TECH_LABEL.test(line.text)).map((line) => line.text),
    };
  });
}

/**
 * Trích xuất ngành học từ chuỗi bằng cấp, ưu tiên "in" trước "of".
 * @param degree - Chuỗi bằng cấp.
 * @returns Ngành học hoặc chuỗi rỗng.
 */
function extractFieldOfStudy(degree: string): string {
  const inMatch = /\bin\s+(.+)$/i.exec(degree);
  if (inMatch?.[1]?.trim()) return inMatch[1].trim();
  const ofMatch = /\bof\s+(.+)$/i.exec(degree);
  if (ofMatch?.[1]?.trim()) return ofMatch[1].trim();
  return /^(?:kỹ sư|cử nhân|thạc sĩ|tiến sĩ)\s+(.+)$/i.exec(degree)?.[1]?.trim() ?? '';
}

/**
 * Chuyển entry thô thành các bản ghi học vấn.
 * @param lines - Các dòng section Education.
 * @returns Danh sách học vấn.
 */
export function parseEducation(lines: string[]) {
  return parseEntries(lines).map(({ header, body, start, end }) => {
    const parts = splitHeader(header);
    const institution = parts.shift() ?? '';
    const degree =
      parts.find((part) =>
        /(?:\b(?:b\.?sc|m\.?sc|bachelor|master|ph\.?d)\b|kỹ sư|cử nhân|thạc sĩ|tiến sĩ)/i.test(
          part,
        ),
      ) ?? '';
    const fieldOfStudy = extractFieldOfStudy(degree);
    const bodyTexts = body.map((line) => line.text);
    const gpa =
      [...parts, ...bodyTexts]
        .join(' ')
        .match(/\bGPA\s*[:：]?\s*(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)/i)?.[1]
        ?.replace(/\s*\/\s*/g, '/') ?? '';
    const location =
      parts.find(
        (part) => part !== degree && !/^GPA\b/i.test(part) && LOCATION_PATTERN.test(part),
      ) ?? '';
    const isCurrent = isPresentMarker(end);
    return {
      ...createEmptyEducation(),
      id: createId(),
      institution,
      degree,
      fieldOfStudy,
      location,
      startDate: start,
      endDate: isCurrent ? '' : end,
      isCurrent,
      gpa,
      details: bodyTexts.filter((line) => !/^GPA\b/i.test(line)),
    };
  });
}

/**
 * Phân nhóm danh sách kỹ năng theo category.
 * @param lines - Các dòng section Skills.
 * @returns Danh sách nhóm kỹ năng.
 */
export function parseSkills(lines: string[]) {
  const groups = new Map<string, string[]>();
  for (const rawLine of lines) {
    const line = cleanLine(rawLine);
    if (!line) continue;
    const match = /^([^:：]{1,40})\s*[:：]\s*(.*)$/.exec(line);
    const category = match?.[1].trim() || 'General';
    const items = (match ? match[2] : line)
      .split(/[,;|]/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (items.length > 0) groups.set(category, [...(groups.get(category) ?? []), ...items]);
  }
  return [...groups].map(([category, items]) => ({
    ...createEmptySkillGroup(),
    id: createId(),
    category,
    items,
  }));
}

/**
 * Chuyển entry thô thành các bản ghi dự án.
 * @param lines - Các dòng section Projects.
 * @returns Danh sách dự án.
 */
export function parseProjects(lines: string[]) {
  return parseEntries(lines).map(({ header, body, start, end }) => {
    const parts = splitHeader(header);
    const urlIndex = parts.findIndex((part) => Boolean(extractFirstValidUrl(part)));
    const url = urlIndex < 0 ? '' : extractFirstValidUrl(parts.splice(urlIndex, 1)[0] ?? '');
    const tech = body.find((line) => TECH_LABEL.test(line.text));
    const isCurrent = isPresentMarker(end);
    return {
      ...createEmptyProject(),
      id: createId(),
      name: parts[0] ?? '',
      role: parts[1] ?? '',
      description: body
        .filter((line) => !line.bullet && !TECH_LABEL.test(line.text))
        .map((line) => line.text)
        .join(' '),
      url,
      startDate: start,
      endDate: isCurrent ? '' : end,
      isCurrent,
      technologies: (tech?.text.replace(TECH_LABEL, '') ?? '')
        .split(/[,;|]/)
        .map((item) => item.trim())
        .filter(Boolean),
      highlights: body
        .filter((line) => line.bullet && !TECH_LABEL.test(line.text))
        .map((line) => line.text),
    };
  });
}
