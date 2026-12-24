import { ParsedCvSchema } from '@cv/contracts';

const sample = {
  contact: { fullName: 'Sample Candidate', headline: null, email: null, phone: null, location: null, links: [], otherDetails: [] },
  summary: null,
  experience: [],
  education: [],
  skills: [],
  projects: [],
  additionalSections: [],
};

const result = ParsedCvSchema.safeParse(sample);
if (!result.success) {
  console.error('The local sample does not match ParsedCvSchema.');
  process.exitCode = 1;
} else {
  console.info('ParsedCvSchema accepted the local sample.');
}
