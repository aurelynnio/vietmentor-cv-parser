import {
  validateCvContentSemantics,
  type CVContent,
  type ContactInfo,
  type SectionKey,
} from '@cv/contracts';

export interface ValidationIssue {
  section: SectionKey;
  field: string;
  message: string;
  itemId?: string;
  itemLabel?: string;
}

export function collectValidationIssues(content: CVContent): ValidationIssue[] {
  return validateCvContentSemantics(content, 'edit').map((issue) => {
    let itemLabel: string | undefined;
    if (issue.section === 'experience') {
      const item = content.experience.find((entry) => entry.id === issue.entryId);
      itemLabel = item?.role || item?.company;
    } else if (issue.section === 'education') {
      const item = content.education.find((entry) => entry.id === issue.entryId);
      itemLabel = item?.institution || item?.degree;
    } else if (issue.section === 'projects') {
      const item = content.projects.find((entry) => entry.id === issue.entryId);
      itemLabel = item?.name;
    }
    return {
      section: issue.section,
      field: issue.field,
      message: issue.message,
      itemId: issue.entryId,
      itemLabel,
    };
  });
}

const hasText = (value: string): boolean => value.trim().length > 0;

export function isContactEmpty(contact: ContactInfo): boolean {
  return ![
    contact.fullName,
    contact.headline,
    contact.email,
    contact.phone,
    contact.location,
    ...contact.links.flatMap((link) => [link.label, link.url]),
    ...contact.otherDetails,
  ].some(hasText);
}

export function isSectionEmpty(content: CVContent, section: SectionKey): boolean {
  switch (section) {
    case 'contact':
      return isContactEmpty(content.contact);
    case 'summary':
      return !hasText(content.summary);
    case 'experience':
      return !content.experience.some((item) =>
        [
          item.role,
          item.company,
          item.location,
          item.startDate,
          item.endDate,
          ...item.highlights,
        ].some(hasText),
      );
    case 'education':
      return !content.education.some((item) =>
        [
          item.institution,
          item.degree,
          item.fieldOfStudy,
          item.location,
          item.startDate,
          item.endDate,
          item.gpa,
          ...item.details,
        ].some(hasText),
      );
    case 'skills':
      return !content.skills.some((item) => [item.category, ...item.items].some(hasText));
    case 'projects':
      return !content.projects.some((item) =>
        [
          item.name,
          item.role,
          item.description,
          item.url,
          item.startDate,
          item.endDate,
          ...item.technologies,
          ...item.highlights,
        ].some(hasText),
      );
    case 'additional':
      return !content.additionalSections.some((item) => [item.title, ...item.items].some(hasText));
  }
}

export function isCvContentEmpty(content: CVContent): boolean {
  return (
    ['contact', 'summary', 'experience', 'education', 'skills', 'projects', 'additional'] as const
  ).every((section) => isSectionEmpty(content, section));
}
