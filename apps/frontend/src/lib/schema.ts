import { validateCvContentSemantics } from '@cv/contracts';
import { cvContentSchema } from '@/lib/storage-schema';

export const cvEditorSchema = cvContentSchema.superRefine((content, context) => {
  for (const issue of validateCvContentSemantics(content, 'edit')) {
    // Edit-mode warnings (for example a far-future date) are shown in the export
    // review, not as inline field errors.
    if (issue.severity !== 'error') continue;
    let path: Array<string | number>;
    if (issue.section === 'contact') {
      path =
        issue.field === 'links' && issue.entryId
          ? [
              'contact',
              'links',
              content.contact.links.findIndex((link) => link.id === issue.entryId),
              'url',
            ]
          : ['contact', issue.field];
    } else if (issue.section === 'experience') {
      path = [
        'experience',
        content.experience.findIndex((item) => item.id === issue.entryId),
        issue.field,
      ];
    } else if (issue.section === 'education') {
      path = [
        'education',
        content.education.findIndex((item) => item.id === issue.entryId),
        issue.field,
      ];
    } else if (issue.section === 'projects') {
      path = [
        'projects',
        content.projects.findIndex((item) => item.id === issue.entryId),
        issue.field,
      ];
    } else {
      path = [issue.section, issue.field];
    }
    context.addIssue({ code: 'custom', path, message: issue.message });
  }
});
