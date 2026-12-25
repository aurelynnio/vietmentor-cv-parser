import { z } from 'zod';
import { CvDocumentContentSchema, CvDocumentSchema, SECTION_KEYS } from '@cv/contracts';
import { STORAGE_VERSION } from '@/lib/constants';

export const sectionKeySchema = z.enum(SECTION_KEYS);
export const workflowStepSchema = z.enum(['upload', 'review', 'edit', 'export']);
export const cvContentSchema = CvDocumentContentSchema;
export const cvDataSchema = CvDocumentSchema;

export const storedStateSchema = z
  .object({
    version: z.literal(STORAGE_VERSION),
    data: CvDocumentSchema,
    activeStep: workflowStepSchema,
    activeSection: sectionKeySchema.optional(),
    savedAt: z.string(),
  })
  .strict();
