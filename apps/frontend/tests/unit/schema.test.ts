import { describe, expect, it } from 'vitest';
import {
  DATE_FORMAT_HINT,
  MAX_CV_FIELD_CHARS,
  MAX_CV_LIST_ITEMS,
  createEmptyContent,
  createEmptyEducation,
  createEmptyExperience,
  createEmptyProject,
} from '@cv/contracts';
import { cvEditorSchema } from '@/lib/validation/editor-schema';

describe('cvEditorSchema', () => {
  it('accepts optional empty fields and bare valid domains', () => {
    const content = createEmptyContent();
    content.contact.links.push({ id: 'link-1', label: 'GitHub', url: 'github.com/example' });
    content.projects = [
      {
        id: 'project-1',
        name: 'CV tool',
        role: '',
        description: '',
        url: 'example.com/project',
        startDate: '2024',
        endDate: '',
        isCurrent: false,
        technologies: [],
        highlights: [],
      },
    ];
    expect(cvEditorSchema.safeParse(content).success).toBe(true);
  });

  it('reports contact URL, email, and entry date errors at their field paths', () => {
    const content = createEmptyContent();
    content.contact.email = 'not-an-email';
    content.contact.links.push({ id: 'link-1', label: 'LinkedIn', url: 'not a url' });
    content.experience = [
      {
        id: 'experience-1',
        role: '',
        company: '',
        location: '',
        startDate: '2024',
        endDate: '2022',
        isCurrent: false,
        highlights: [],
      },
    ];
    content.education = [
      {
        id: 'education-1',
        institution: '',
        degree: '',
        fieldOfStudy: '',
        location: '',
        startDate: '2024',
        endDate: '2022',
        isCurrent: false,
        gpa: '',
        details: [],
      },
    ];
    content.projects = [
      {
        id: 'project-1',
        name: '',
        role: '',
        description: '',
        url: 'not a url',
        startDate: '2024',
        endDate: '2022',
        isCurrent: false,
        technologies: [],
        highlights: [],
      },
    ];

    const result = cvEditorSchema.safeParse(content);
    expect(result.success).toBe(false);
    if (result.success) return;
    const paths = result.error.issues.map((issue) => issue.path.join('.'));
    expect(paths).toContain('contact.email');
    expect(paths).toContain('contact.links.0.url');
    expect(paths).toContain('experience.0.endDate');
    expect(paths).toContain('education.0.endDate');
    expect(paths).toContain('projects.0.url');
    expect(paths).toContain('projects.0.endDate');
  });

  it('reports invalid startDate and endDate independently at each editor field', () => {
    const content = createEmptyContent();
    content.experience = [
      { ...createEmptyExperience(), id: 'experience-1', startDate: 'sometime' },
      {
        ...createEmptyExperience(),
        id: 'experience-2',
        startDate: '2023',
        endDate: 'next year',
        isCurrent: true,
      },
    ];
    content.education = [
      { ...createEmptyEducation(), id: 'education-1', startDate: 'sometime', endDate: '' },
    ];
    content.projects = [
      { ...createEmptyProject(), id: 'project-1', startDate: '2024', endDate: 'next year' },
    ];

    const result = cvEditorSchema.safeParse(content);
    expect(result.success).toBe(false);
    if (result.success) return;
    const issues = result.error.issues;
    const paths = issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(
      expect.arrayContaining([
        'experience.0.startDate',
        'experience.1.endDate',
        'education.0.startDate',
        'projects.0.endDate',
      ]),
    );
    const formatHintPaths = issues
      .filter((issue) => issue.message === DATE_FORMAT_HINT)
      .map((issue) => issue.path.join('.'));
    expect(formatHintPaths).toEqual(
      expect.arrayContaining([
        'experience.0.startDate',
        'experience.1.endDate',
        'education.0.startDate',
        'projects.0.endDate',
      ]),
    );
  });

  it('rejects oversized editor/storage content while keeping realistic values valid', () => {
    const content = createEmptyContent();
    content.summary = 'a'.repeat(MAX_CV_FIELD_CHARS);
    expect(cvEditorSchema.safeParse(content).success).toBe(true);

    content.summary = 'a'.repeat(MAX_CV_FIELD_CHARS + 1);
    expect(cvEditorSchema.safeParse(content).success).toBe(false);

    const withTooManyItems = createEmptyContent();
    withTooManyItems.skills = [
      {
        id: 'skill-1',
        category: 'Tools',
        items: Array.from({ length: MAX_CV_LIST_ITEMS + 1 }, (_, index) => `Tool ${index}`),
      },
    ];
    expect(cvEditorSchema.safeParse(withTooManyItems).success).toBe(false);
  });

  it('does not surface edit-mode warnings as hidden field errors', () => {
    const content = createEmptyContent();
    content.experience = [
      {
        id: 'experience-1',
        role: '',
        company: '',
        location: '',
        startDate: '2099',
        endDate: '',
        isCurrent: false,
        highlights: [],
      },
    ];
    expect(cvEditorSchema.safeParse(content).success).toBe(true);
  });
});
