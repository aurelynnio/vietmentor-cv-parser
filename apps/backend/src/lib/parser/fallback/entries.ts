import {
  createEmptyEducation, createEmptyExperience, createEmptyProject, createEmptySkillGroup, createId,
} from '@cv/contracts';
import { findDateRanges, isPresentMarker } from '../../date-utils';
import { extractFirstValidUrl } from '../../url-utils';
import { BULLET_PREFIX, cleanLine, splitHeader, TECH_LABEL } from './text';

interface BodyLine {
  text: string;
  bullet: boolean;
}

function parseEntries(lines: string[]) {
  const entries: Array<{ header: string; body: BodyLine[]; start: string; end: string }> = [];
  let pending: string[] = [];
  let current: (typeof entries)[number] | undefined;
  for (const line of lines) {
    const range = findDateRanges(line)[0];
    if (range) {
      const tail = line.replace(range.raw, '').replace(/[|｜,\s]+$/, '').trim();
      current = { header: [...pending, tail].filter(Boolean).join(' | '), body: [], start: range.start, end: range.end };
      entries.push(current);
      pending = [];
      continue;
    }
    if (!current) {
      pending.push(cleanLine(line));
      continue;
    }
    if (BULLET_PREFIX.test(line) || TECH_LABEL.test(line)) {
      current.body.push({ text: cleanLine(line), bullet: BULLET_PREFIX.test(line) });
    } else if (line.length < 80 && !/[.!?]$/.test(line) && line.split(/\s+/).length <= 8) {
      pending.push(line);
    } else if (current.body.length) {
      current.body[current.body.length - 1].text += ` ${line}`;
    } else {
      current.body.push({ text: line, bullet: false });
    }
  }
  if (pending.length && current) {
    current.body.push(...pending.map((text) => ({ text, bullet: false })));
  }
  return entries;
}

export function parseExperience(lines: string[]) {
  return parseEntries(lines).map(({ header, body, start, end }) => {
    const [role = '', company = '', location = ''] = splitHeader(header);
    const isCurrent = isPresentMarker(end);
    return {
      ...createEmptyExperience(), id: createId(), role, company, location, startDate: start,
      endDate: isCurrent ? '' : end, isCurrent,
      highlights: body.filter((line) => !TECH_LABEL.test(line.text)).map((line) => line.text),
    };
  });
}

export function parseEducation(lines: string[]) {
  return parseEntries(lines).map(({ header, body, start, end }) => {
    const parts = splitHeader(header);
    const institution = parts.shift() ?? '';
    const degree = parts.find((part) => /(?:\b(?:b\.?sc|m\.?sc|bachelor|master|ph\.?d)\b|kỹ sư|cử nhân|thạc sĩ|tiến sĩ)/i.test(part)) ?? '';
    const fieldOfStudy = degree.match(/\b(?:in|of)\s+(.+)/i)?.[1]
      ?? degree.match(/^(?:kỹ sư|cử nhân|thạc sĩ|tiến sĩ)\s+(.+)/i)?.[1] ?? '';
    const bodyTexts = body.map((line) => line.text);
    const gpa = [...parts, ...bodyTexts].join(' ').match(/\bGPA\s*[:：]?\s*([\d.]+\s*\/\s*[\d.]+)/i)?.[1] ?? '';
    const location = parts.find((part) => /(?:,\s*[A-Z]{2}\b|,\s*(?:Việt Nam|Vietnam)|TP\.|Hà Nội|Đà Nẵng|Cần Thơ)/i.test(part)) ?? '';
    const isCurrent = isPresentMarker(end);
    return {
      ...createEmptyEducation(), id: createId(), institution, degree, fieldOfStudy, location,
      startDate: start, endDate: isCurrent ? '' : end, isCurrent, gpa,
      details: bodyTexts.filter((line) => !/\bGPA\s*[:：]/i.test(line)),
    };
  });
}

export function parseSkills(lines: string[]) {
  const groups = new Map<string, string[]>();
  for (const rawLine of lines) {
    const line = cleanLine(rawLine);
    if (!line) continue;
    const match = /^([^:：]{1,40})\s*[:：]\s*(.*)$/.exec(line);
    const category = match?.[1].trim() || 'General';
    const items = (match ? match[2] : line).split(/[,;|]/).map((item) => item.trim()).filter(Boolean);
    if (items.length > 0) groups.set(category, [...(groups.get(category) ?? []), ...items]);
  }
  return [...groups].map(([category, items]) => ({ ...createEmptySkillGroup(), id: createId(), category, items }));
}

export function parseProjects(lines: string[]) {
  return parseEntries(lines).map(({ header, body, start, end }) => {
    const parts = splitHeader(header);
    const urlIndex = parts.findIndex((part) => /(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/[^\s]*)?/i.test(part));
    const url = urlIndex < 0 ? '' : parts.splice(urlIndex, 1)[0];
    const tech = body.find((line) => TECH_LABEL.test(line.text));
    const isCurrent = isPresentMarker(end);
    return {
      ...createEmptyProject(), id: createId(), name: parts[0] ?? '', role: parts[1] ?? '',
      description: body
        .filter((line) => !line.bullet && !TECH_LABEL.test(line.text))
        .map((line) => line.text)
        .join(' '),
      url: extractFirstValidUrl(url) || url, startDate: start, endDate: isCurrent ? '' : end, isCurrent,
      technologies: (tech?.text.replace(TECH_LABEL, '') ?? '').split(/[,;|]/).map((item) => item.trim()).filter(Boolean),
      highlights: body
        .filter((line) => line.bullet && !TECH_LABEL.test(line.text))
        .map((line) => line.text),
    };
  });
}
