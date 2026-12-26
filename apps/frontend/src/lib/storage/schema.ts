import { z } from 'zod';
import { CvDocumentContentSchema, CvDocumentSchema, SECTION_KEYS } from '@cv/contracts';
import { STORAGE_VERSION } from '@/lib/constants';

export const sectionKeySchema = z.enum(SECTION_KEYS);
export const workflowStepSchema = z.enum(['upload', 'review', 'edit', 'export']);
export const cvContentSchema = CvDocumentContentSchema;
// Drafts saved before the merge step was removed may still carry the retired
// "groq+rules" method. Treat them as AI-assisted so the draft stays loadable.
const retiredMethodSchema = z.preprocess(
  (value) => (value === 'groq+rules' ? 'groq' : value),
  CvDocumentSchema.shape.meta.shape.method,
);

export const storedCvDocumentSchema = CvDocumentSchema.extend({
  meta: CvDocumentSchema.shape.meta.extend({ method: retiredMethodSchema }),
});

export const storedStateSchema = z
  .object({
    version: z.literal(STORAGE_VERSION),
    data: storedCvDocumentSchema,
    activeStep: workflowStepSchema,
    activeSection: sectionKeySchema.optional(),
    savedAt: z.string(),
  })
  .strict();
