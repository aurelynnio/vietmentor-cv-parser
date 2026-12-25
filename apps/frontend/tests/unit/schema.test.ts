import { describe, expect, it } from 'vitest';
import { createEmptyContent } from '@cv/contracts';
import { cvEditorSchema } from '@/lib/schema';

describe('cvEditorSchema', () => {
  it('accepts optional empty fields and bare valid domains', () => {
    const content = createEmptyContent();
    content.contact.links.push({ id: 'link-1', label: 'GitHub', url: 'github.com/example' });
    content.projects = [{ id: 'project-1', name: 'CV tool', role: '', description: '', url: 'example.com/project', startDate: '2024', endDate: '', isCurrent: false, technologies: [], highlights: [] }];
    expect(cvEditorSchema.safeParse(content).success).toBe(true);
  });

  it('reports contact URL, email, and entry date errors at their field paths', () => {
    const content = createEmptyContent();
    content.contact.email = 'not-an-email';
    content.contact.links.push({ id: 'link-1', label: 'LinkedIn', url: 'not a url' });
    content.experience = [{ id: 'experience-1', role: '', company: '', location: '', startDate: '2024', endDate: '2022', isCurrent: false, highlights: [] }];
    content.education = [{ id: 'education-1', institution: '', degree: '', fieldOfStudy: '', location: '', startDate: '2024', endDate: '2022', isCurrent: false, gpa: '', details: [] }];
    content.projects = [{ id: 'project-1', name: '', role: '', description: '', url: 'not a url', startDate: '2024', endDate: '2022', isCurrent: false, technologies: [], highlights: [] }];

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
