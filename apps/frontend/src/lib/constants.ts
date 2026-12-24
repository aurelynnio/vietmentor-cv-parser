import type { SectionKey } from '@cv/contracts';

export const STORAGE_KEY = 'vietmentor-cv-editor:v2';
export const LEGACY_STORAGE_KEY = 'vietmentor-cv-editor:v1';
export const STORAGE_VERSION = 2;

export const SECTION_LABELS: Record<SectionKey, string> = {
  contact: 'Contact details',
  summary: 'Summary',
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  additional: 'Additional sections',
};
