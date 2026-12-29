import { z } from 'zod';
export * from './date-utils';
export * from './semantic-validation';

export const SECTION_KEYS = [
  'contact',
  'summary',
  'experience',
  'education',
  'skills',
  'projects',
  'additional',
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

export const PARSER_METHODS = ['groq', 'rules', 'rules-fallback'] as const;

export type ParserUsed = (typeof PARSER_METHODS)[number];

export const MAX_EXTRACTED_TEXT_CHARS = 60_000;
/** Giới hạn rộng cho dữ liệu editor/storage; không áp lên schema gửi Groq. */
export const MAX_CV_FIELD_CHARS = MAX_EXTRACTED_TEXT_CHARS;
export const MAX_CV_LIST_ITEMS = 500;
export const MAX_CV_ENTRIES = 100;

const nullableText = z.string().nullable();
const textList = z
  .array(z.string())
  .describe('Flat array of plain strings. Never put arrays or objects inside this array.');

const boundedText = z.string().max(MAX_CV_FIELD_CHARS);
const boundedTextList = z
  .array(boundedText)
  .max(MAX_CV_LIST_ITEMS)
  .describe('Flat array of plain strings. Never put arrays or objects inside this array.');
const boundedEntryList = <T extends z.ZodType>(entry: T) =>
  z.array(entry).max(MAX_CV_ENTRIES);

/**
 * Provider contract. Every key is required for Groq strict JSON Schema; null
 * means that the CV did not provide a value. IDs are intentionally omitted.
 */
export const ParsedCvSchema = z
  .object({
    contact: z
      .object({
        fullName: nullableText.describe('The person name printed in the CV.'),
        headline: nullableText.describe('The professional headline below the name, if present.'),
        email: nullableText,
        phone: nullableText,
        location: nullableText,
        links: z.array(
          z
            .object({
              label: nullableText.describe(
                'The visible link label, such as LinkedIn or Portfolio.',
              ),
              url: nullableText.describe('The URL or domain that appears in the CV.'),
            })
            .strict(),
        ),
        otherDetails: textList.describe(
          'Short additional contact details such as Zalo or date of birth.',
        ),
      })
      .strict(),
    summary: nullableText.describe(
      'Summary or profile text copied from the CV, without rewriting.',
    ),
    experience: z.array(
      z
        .object({
          company: nullableText,
          role: nullableText.describe('The job title, not the team or department name.'),
          location: nullableText,
          startDate: nullableText,
          endDate: nullableText.describe('Null when the CV does not state an end date.'),
          isCurrent: z.boolean().nullable(),
          highlights: textList.describe(
            'Original achievement and responsibility bullets; do not paraphrase.',
          ),
        })
        .strict(),
    ),
    education: z.array(
      z
        .object({
          institution: nullableText,
          degree: nullableText,
          fieldOfStudy: nullableText,
          location: nullableText,
          startDate: nullableText,
          endDate: nullableText,
          isCurrent: z.boolean().nullable(),
          gpa: nullableText,
          details: textList,
        })
        .strict(),
    ),
    skills: z.array(
      z
        .object({
          category: nullableText,
          items: textList,
        })
        .strict(),
    ),
    projects: z.array(
      z
        .object({
          name: nullableText,
          role: nullableText,
          description: nullableText,
          technologies: textList,
          highlights: textList.describe('Original project bullets; do not paraphrase.'),
          url: nullableText,
          startDate: nullableText,
          endDate: nullableText,
          isCurrent: z.boolean().nullable(),
        })
        .strict(),
    ),
    additionalSections: z.array(
      z
        .object({
          title: nullableText,
          items: textList,
        })
        .strict(),
    ),
  })
  .strict();

export type ParsedCv = z.infer<typeof ParsedCvSchema>;

export const ContactLinkSchema = z
  .object({
    id: z.string().min(1).max(128),
    label: boundedText,
    url: boundedText,
  })
  .strict();

export const ContactInfoSchema = z
  .object({
    fullName: boundedText,
    headline: boundedText,
    email: boundedText,
    phone: boundedText,
    location: boundedText,
    links: boundedEntryList(ContactLinkSchema),
    otherDetails: boundedTextList,
  })
  .strict();

export const ExperienceItemSchema = z
  .object({
    id: z.string().min(1).max(128),
    company: boundedText,
    role: boundedText,
    location: boundedText,
    startDate: boundedText,
    endDate: boundedText,
    isCurrent: z.boolean(),
    highlights: boundedTextList,
  })
  .strict();

export const EducationItemSchema = z
  .object({
    id: z.string().min(1).max(128),
    institution: boundedText,
    degree: boundedText,
    fieldOfStudy: boundedText,
    location: boundedText,
    startDate: boundedText,
    endDate: boundedText,
    isCurrent: z.boolean(),
    gpa: boundedText,
    details: boundedTextList,
  })
  .strict();

export const SkillGroupSchema = z
  .object({
    id: z.string().min(1).max(128),
    category: boundedText,
    items: boundedTextList,
  })
  .strict();

export const ProjectItemSchema = z
  .object({
    id: z.string().min(1).max(128),
    name: boundedText,
    role: boundedText,
    description: boundedText,
    technologies: boundedTextList,
    highlights: boundedTextList,
    url: boundedText,
    startDate: boundedText,
    endDate: boundedText,
    isCurrent: z.boolean(),
  })
  .strict();

export const AdditionalSectionSchema = z
  .object({
    id: z.string().min(1).max(128),
    title: boundedText,
    items: boundedTextList,
  })
  .strict();

export const CvDocumentContentSchema = z
  .object({
    contact: ContactInfoSchema,
    summary: boundedText,
    experience: boundedEntryList(ExperienceItemSchema),
    education: boundedEntryList(EducationItemSchema),
    skills: boundedEntryList(SkillGroupSchema),
    projects: boundedEntryList(ProjectItemSchema),
    additionalSections: boundedEntryList(AdditionalSectionSchema),
  })
  .strict();

export const SectionReviewFlagSchema = z
  .object({
    section: z.enum(SECTION_KEYS),
    needsReview: z.boolean(),
    reasons: boundedTextList,
  })
  .strict();

export const ParseMetadataSchema = z
  .object({
    fileName: z.string().max(1024),
    fileSize: z.number().int().nonnegative(),
    method: z.enum(PARSER_METHODS),
    warnings: boundedTextList,
    sectionReview: boundedEntryList(SectionReviewFlagSchema),
    parsedAt: z.string().max(64),
    pageCount: z.number().int().nonnegative(),
  })
  .strict();

export const CvDocumentSchema = CvDocumentContentSchema.extend({
  meta: ParseMetadataSchema,
}).strict();

export type ContactLink = z.infer<typeof ContactLinkSchema>;
export type ContactInfo = z.infer<typeof ContactInfoSchema>;
export type ExperienceItem = z.infer<typeof ExperienceItemSchema>;
export type EducationItem = z.infer<typeof EducationItemSchema>;
export type SkillGroup = z.infer<typeof SkillGroupSchema>;
export type ProjectItem = z.infer<typeof ProjectItemSchema>;
export type AdditionalSection = z.infer<typeof AdditionalSectionSchema>;
export type CVContent = z.infer<typeof CvDocumentContentSchema>;
export type ParseMetadata = z.infer<typeof ParseMetadataSchema>;
export type SectionReviewFlag = z.infer<typeof SectionReviewFlagSchema>;
export type CVData = z.infer<typeof CvDocumentSchema>;

export const ApiErrorEnvelopeSchema = z
  .object({
    error: z.object({ code: z.string(), message: z.string() }).strict(),
  })
  .strict();

export const ParseSuccessEnvelopeSchema = z
  .object({
    data: CvDocumentSchema,
    meta: z.object({ rawTextLength: z.number().int().nonnegative() }).strict(),
  })
  .strict();

export type ParseSuccessEnvelope = z.infer<typeof ParseSuccessEnvelopeSchema>;
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;

export function createId(): string {
  return crypto.randomUUID();
}

export function createEmptyContact(): ContactInfo {
  return {
    fullName: '',
    headline: '',
    email: '',
    phone: '',
    location: '',
    links: [],
    otherDetails: [],
  };
}

export function createEmptyContent(): CVContent {
  return {
    contact: createEmptyContact(),
    summary: '',
    experience: [],
    education: [],
    skills: [],
    projects: [],
    additionalSections: [],
  };
}

export function createEmptyExperience(): ExperienceItem {
  return {
    id: createId(),
    company: '',
    role: '',
    location: '',
    startDate: '',
    endDate: '',
    isCurrent: false,
    highlights: [],
  };
}

export function createEmptyEducation(): EducationItem {
  return {
    id: createId(),
    institution: '',
    degree: '',
    fieldOfStudy: '',
    location: '',
    startDate: '',
    endDate: '',
    isCurrent: false,
    gpa: '',
    details: [],
  };
}

export function createEmptySkillGroup(): SkillGroup {
  return { id: createId(), category: '', items: [] };
}

export function createEmptyProject(): ProjectItem {
  return {
    id: createId(),
    name: '',
    role: '',
    description: '',
    technologies: [],
    highlights: [],
    url: '',
    startDate: '',
    endDate: '',
    isCurrent: false,
  };
}

export function createEmptyAdditionalSection(): AdditionalSection {
  return { id: createId(), title: '', items: [] };
}

export const MAX_FILE_SIZE_MB = 5;
export const MAX_FILE_SIZE = MAX_FILE_SIZE_MB * 1024 * 1024;
export const MAX_PDF_PAGES = 20;
export const PDF_MAGIC_BYTE_WINDOW = 1024;

export const ALLOWED_PDF_MIME_TYPES: ReadonlySet<string> = new Set([
  'application/pdf',
  '',
  'application/octet-stream',
]);

export type FileValidationCode =
  'MISSING_FILE' | 'EMPTY_FILE' | 'INVALID_FILE_TYPE' | 'FILE_TOO_LARGE' | 'INVALID_PDF_CONTENT';

export interface FileValidationError {
  ok: false;
  code: FileValidationCode;
  message: string;
  status: number;
}

export type FileValidationResult = { ok: true } | FileValidationError;

export const FILE_ERROR_MESSAGES = {
  MISSING_FILE: 'Please choose a PDF file to upload.',
  EMPTY_FILE: 'This PDF is empty. Choose a non-empty PDF and try again.',
  INVALID_FILE_TYPE: 'Only PDF files (.pdf) are supported.',
  FILE_TOO_LARGE: `This file is larger than ${MAX_FILE_SIZE_MB} MB. Please upload a smaller PDF.`,
  INVALID_PDF_CONTENT: 'This file does not appear to be a valid PDF.',
} as const;

export const PDF_ERROR_MESSAGES = {
  CORRUPT_PDF: 'Could not read this PDF. It may be corrupted.',
  ENCRYPTED_PDF: 'This PDF is password-protected. Remove the password and upload it again.',
  SCANNED_PDF:
    'No selectable text was found. This looks like a scanned or image-only PDF. Please upload a text-based PDF.',
  TOO_MANY_PAGES: `This PDF has too many pages. Upload a CV with ${MAX_PDF_PAGES} pages or fewer.`,
  TEXT_TOO_LONG:
    'This PDF contains too much text to parse safely. Upload a shorter CV or remove unrelated pages.',
} as const;

export const API_ERROR_MESSAGES = {
  INVALID_UPLOAD: 'The upload could not be processed. Please check the file and try again.',
  ORIGIN_NOT_ALLOWED: 'This website is not allowed to access the CV API.',
  UNAUTHORIZED: 'This API requires a valid access token.',
  RATE_LIMITED: 'Too many uploads. Please wait a little while before trying again.',
  INTERNAL_ERROR: 'Something went wrong while parsing this PDF. Please try again.',
} as const;

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d];

export function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, PDF_MAGIC_BYTE_WINDOW) - PDF_SIGNATURE.length;
  for (let offset = 0; offset <= limit; offset += 1) {
    if (PDF_SIGNATURE.every((byte, index) => bytes[offset + index] === byte)) {
      return true;
    }
  }
  return false;
}
