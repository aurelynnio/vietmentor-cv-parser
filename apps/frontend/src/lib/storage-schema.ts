import { z } from 'zod';
import {
  CvDocumentContentSchema,
  CvDocumentSchema,
  SECTION_KEYS,
} from '@cv/contracts';
import { STORAGE_VERSION } from '@/lib/constants';

export const sectionKeySchema = z.enum(SECTION_KEYS);
export const workflowStepSchema = z.enum(['upload', 'review', 'edit', 'export']);
export const cvContentSchema = CvDocumentContentSchema;
export const cvDataSchema = CvDocumentSchema;

export const storedStateSchema = z.object({
  version: z.literal(STORAGE_VERSION),
  data: CvDocumentSchema,
  activeStep: workflowStepSchema,
  activeSection: sectionKeySchema.optional(),
  savedAt: z.string(),
}).strict();

const legacyContentSchema = z.object({
  contact: z.object({
    fullName: z.string(), email: z.string(), phone: z.string(), location: z.string(),
    linkedin: z.string(), github: z.string(), website: z.string(),
    otherDetails: z.array(z.string()).optional(),
  }),
  summary: z.string(),
  experience: z.array(z.object({
    id: z.string(), role: z.string(), company: z.string(), location: z.string(),
    startDate: z.string(), endDate: z.string(), isCurrent: z.boolean(), highlights: z.array(z.string()),
  })),
  education: z.array(z.object({
    id: z.string(), institution: z.string(), degree: z.string(), fieldOfStudy: z.string(),
    startDate: z.string(), endDate: z.string(), gpa: z.string(), details: z.string(),
  })),
  skills: z.array(z.object({ id: z.string(), category: z.string(), items: z.array(z.string()) })),
  projects: z.array(z.object({
    id: z.string(), name: z.string(), role: z.string(), url: z.string(), startDate: z.string(),
    endDate: z.string(), techStack: z.array(z.string()), highlights: z.array(z.string()),
  })),
});

export const legacyStoredStateSchema = z.object({
  version: z.literal(1),
  data: legacyContentSchema.extend({
    meta: z.object({
      fileName: z.string(), fileSize: z.number().nonnegative(),
      parserUsed: z.enum(['llm', 'rules', 'llm-fallback-rules', 'rules-fallback']),
      warnings: z.array(z.string()), parsedAt: z.string(),
    }),
  }),
  activeStep: workflowStepSchema,
  activeSection: z.enum(['contact', 'summary', 'experience', 'education', 'skills', 'projects']).optional(),
  savedAt: z.string(),
});
