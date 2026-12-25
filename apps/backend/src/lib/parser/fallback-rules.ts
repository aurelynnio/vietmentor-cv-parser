import { createEmptyContent, createId, type CVContent, type SectionKey } from '@cv/contracts';
import { classifyHeading, looksLikePersonName, normalizeKey } from './sections';
import { parseContact } from './fallback/contact';
import { parseEducation, parseExperience, parseProjects, parseSkills } from './fallback/entries';
import { cleanLine, isContactLine } from './fallback/text';

type CoreSectionKey = Exclude<SectionKey, 'additional'>;
type Blocks = Record<CoreSectionKey, string[]>;

interface ReadSectionsResult {
  blocks: Blocks;
  before: string[];
  hasSummaryHeading: boolean;
  additionalSections: CVContent['additionalSections'];
}

/**
 * Chia văn bản CV thành các block theo tiêu đề section.
 * @param text - Văn bản CV.
 * @param visualHeadingHints - Các tiêu đề nhận diện từ bố cục.
 * @returns Các block, phần đầu và section bổ sung.
 */
function readSections(text: string, visualHeadingHints: string[] = []): ReadSectionsResult {
  const blocks: Blocks = {
    contact: [],
    summary: [],
    experience: [],
    education: [],
    skills: [],
    projects: [],
  };
  const before: string[] = [];
  const additionalSections: CVContent['additionalSections'] = [];
  let current: CoreSectionKey | 'additional' | undefined;
  let currentAdditional: CVContent['additionalSections'][number] | undefined;
  let hasSummaryHeading = false;
  let nonEmptyIndex = 0;
  const visualHeadingKeys = new Set(visualHeadingHints.map((heading) => normalizeKey(heading)));

  for (const raw of text.normalize('NFC').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    if (!line) continue;

    let classification = classifyHeading(line, visualHeadingKeys.has(normalizeKey(line)));
    if (
      classification?.kind === 'unknown' &&
      nonEmptyIndex < 2 &&
      looksLikePersonName(classification.title)
    ) {
      classification = null;
    }
    nonEmptyIndex += 1;

    if (classification) {
      if (classification.kind === 'section') {
        if (classification.section === 'additional') {
          current = 'additional';
          currentAdditional = { id: createId(), title: 'Additional information', items: [] };
          additionalSections.push(currentAdditional);
        } else {
          current = classification.section;
          currentAdditional = undefined;
        }
        if (classification.section === 'summary') hasSummaryHeading = true;
      } else if (classification.kind === 'unknown' && classification.visualCue) {
        current = 'additional';
        currentAdditional = { id: createId(), title: classification.title, items: [] };
        additionalSections.push(currentAdditional);
      } else if (
        classification.kind === 'skipped' ||
        !current ||
        current === 'summary' ||
        current === 'additional'
      ) {
        current = 'additional';
        currentAdditional = { id: createId(), title: classification.title, items: [] };
        additionalSections.push(currentAdditional);
      } else {
        // Acronyms and uppercase organization names can appear inside a known section.
        blocks[current].push(line);
      }
      continue;
    }

    if (current === 'additional') {
      if (currentAdditional) currentAdditional.items.push(cleanLine(line));
    } else if (current) blocks[current].push(line);
    else before.push(line);
  }

  return {
    blocks,
    before,
    hasSummaryHeading,
    additionalSections: additionalSections.filter((section) => section.items.length > 0),
  };
}

/**
 * Tạo summary ngắn từ các dòng giới thiệu trước section đầu tiên.
 * @param before - Các dòng trước section.
 * @returns Summary suy đoán hoặc chuỗi rỗng.
 */
function buildIntroSummary(before: string[]): string {
  if (before.length > 30) return '';
  const intro = before
    .slice(1)
    .filter((line) => line.length > 35 && !isContactLine(line) && !/[?]$/.test(line))
    .slice(0, 3);
  const summary = intro.join(' ').replace(/\s+/g, ' ').trim();
  return summary.length > 650 ? `${summary.slice(0, 647).trim()}...` : summary;
}

export interface RulesParseResult {
  content: CVContent;
  warnings: string[];
  hasSummaryHeading: boolean;
}

/**
 * Parse CV bằng các quy tắc cục bộ khi không dùng LLM.
 * @param text - Văn bản CV.
 * @param visualHeadingHints - Gợi ý tiêu đề trực quan.
 * @returns Nội dung CV, cảnh báo và trạng thái summary.
 */
export function parseCvWithRules(
  text: string,
  visualHeadingHints: string[] = [],
): RulesParseResult {
  const { before, blocks, hasSummaryHeading, additionalSections } = readSections(
    text,
    visualHeadingHints,
  );
  const content = createEmptyContent();
  content.contact = parseContact([...before, ...blocks.contact], text);
  content.summary = blocks.summary.length
    ? blocks.summary.join(' ').replace(/\s+/g, ' ').trim()
    : hasSummaryHeading
      ? ''
      : buildIntroSummary(before);
  content.experience = parseExperience(blocks.experience);
  content.education = parseEducation(blocks.education);
  content.skills = parseSkills(blocks.skills);
  content.projects = parseProjects(blocks.projects);
  content.additionalSections = additionalSections;
  return { content, warnings: [], hasSummaryHeading };
}
