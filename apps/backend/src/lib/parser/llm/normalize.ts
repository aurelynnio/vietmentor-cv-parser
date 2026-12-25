import {
  createEmptyContent,
  createEmptyEducation,
  createEmptyExperience,
  createEmptyProject,
  createEmptySkillGroup,
  createId,
  type CVContent,
  type ParsedCv,
} from '@cv/contracts';
import { isPresentMarker } from '../../date-utils';
import { extractFirstValidUrl } from '../../url-utils';

/**
 * Chuẩn hóa một giá trị text nullable.
 * @param value - Giá trị có thể null.
 * @returns Chuỗi đã trim hoặc rỗng.
 */
const clean = (value: string | null): string => value?.trim() ?? '';
/**
 * Chuẩn hóa danh sách text bằng trim và bỏ phần tử rỗng.
 * @param values - Danh sách đầu vào.
 * @returns Danh sách đã làm sạch.
 */
const cleanList = (values: string[]): string[] =>
  values.map((value) => value.trim()).filter(Boolean);

/**
 * Chuyển output ParsedCv của LLM sang mô hình CV nội bộ và tạo ID.
 * @param parsed - CV đã được schema xác thực.
 * @returns Nội dung CV theo kiểu ứng dụng.
 */
export function normalizeLlmContent(parsed: ParsedCv): CVContent {
  const content = createEmptyContent();
  content.contact = {
    fullName: clean(parsed.contact.fullName),
    headline: clean(parsed.contact.headline),
    email: clean(parsed.contact.email),
    phone: clean(parsed.contact.phone),
    location: clean(parsed.contact.location),
    links: parsed.contact.links
      .map((link) => ({
        id: createId(),
        label: clean(link.label),
        url: extractFirstValidUrl(clean(link.url)) || clean(link.url),
      }))
      .filter((link) => link.label || link.url),
    otherDetails: cleanList(parsed.contact.otherDetails),
  };
  content.summary = clean(parsed.summary);
  content.experience = parsed.experience.map((item) => {
    const isCurrent = isPresentMarker(clean(item.endDate)) || item.isCurrent === true;
    return {
      ...createEmptyExperience(),
      id: createId(),
      company: clean(item.company),
      role: clean(item.role),
      location: clean(item.location),
      startDate: clean(item.startDate),
      endDate: isCurrent && isPresentMarker(clean(item.endDate)) ? '' : clean(item.endDate),
      isCurrent,
      highlights: cleanList(item.highlights),
    };
  });
  content.education = parsed.education.map((item) => {
    const isCurrent = isPresentMarker(clean(item.endDate)) || item.isCurrent === true;
    return {
      ...createEmptyEducation(),
      id: createId(),
      institution: clean(item.institution),
      degree: clean(item.degree),
      fieldOfStudy: clean(item.fieldOfStudy),
      location: clean(item.location),
      startDate: clean(item.startDate),
      endDate: isCurrent && isPresentMarker(clean(item.endDate)) ? '' : clean(item.endDate),
      isCurrent,
      gpa: clean(item.gpa),
      details: cleanList(item.details),
    };
  });
  content.skills = parsed.skills
    .map((group) => ({
      ...createEmptySkillGroup(),
      id: createId(),
      category: clean(group.category) || 'General',
      items: cleanList(group.items),
    }))
    .filter((group) => group.items.length > 0);
  content.projects = parsed.projects.map((item) => {
    const isCurrent = isPresentMarker(clean(item.endDate)) || item.isCurrent === true;
    const rawUrl = clean(item.url);
    return {
      ...createEmptyProject(),
      id: createId(),
      name: clean(item.name),
      role: clean(item.role),
      description: clean(item.description),
      technologies: cleanList(item.technologies),
      highlights: cleanList(item.highlights),
      url: extractFirstValidUrl(rawUrl) || rawUrl,
      startDate: clean(item.startDate),
      endDate: isCurrent && isPresentMarker(clean(item.endDate)) ? '' : clean(item.endDate),
      isCurrent,
    };
  });
  content.additionalSections = parsed.additionalSections
    .map((section) => ({
      id: createId(),
      title: clean(section.title),
      items: cleanList(section.items),
    }))
    .filter((section) => section.title || section.items.length > 0);
  return content;
}
