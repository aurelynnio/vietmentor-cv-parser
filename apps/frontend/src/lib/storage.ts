import { LEGACY_STORAGE_KEY, STORAGE_KEY, STORAGE_VERSION } from '@/lib/constants';
import { legacyStoredStateSchema, storedStateSchema } from '@/lib/storage-schema';
import { createId, type CVData, type SectionKey } from '@cv/contracts';
import type { WorkflowStep } from '@/lib/workflow';

export interface StoredState {
  version: typeof STORAGE_VERSION;
  data: CVData;
  activeStep: WorkflowStep;
  activeSection?: SectionKey;
  savedAt: string;
}

export interface SaveStateInput {
  data: CVData;
  activeStep: WorkflowStep;
  activeSection?: SectionKey | null;
}

export const BACKUP_STORAGE_KEY = `${STORAGE_KEY}:backup`;

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function migrateLegacyState(value: unknown): StoredState | null {
  const result = legacyStoredStateSchema.safeParse(value);
  if (!result.success) return null;
  const old = result.data;
  const method = old.data.meta.parserUsed === 'llm'
    ? 'groq'
    : old.data.meta.parserUsed === 'llm-fallback-rules'
      ? 'groq+rules'
      : old.data.meta.parserUsed;
  return {
    version: STORAGE_VERSION,
    activeStep: old.activeStep,
    activeSection: old.activeSection,
    savedAt: old.savedAt,
    data: {
      contact: {
        fullName: old.data.contact.fullName,
        headline: '',
        email: old.data.contact.email,
        phone: old.data.contact.phone,
        location: old.data.contact.location,
        links: [
          ['LinkedIn', old.data.contact.linkedin],
          ['GitHub', old.data.contact.github],
          ['Website', old.data.contact.website],
        ].filter(([, url]) => Boolean(url)).map(([label, url]) => ({ id: createId(), label, url })),
        otherDetails: old.data.contact.otherDetails ?? [],
      },
      summary: old.data.summary,
      experience: old.data.experience,
      education: old.data.education.map((item) => ({
        ...item,
        location: '',
        isCurrent: false,
        details: item.details.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
      })),
      skills: old.data.skills,
      projects: old.data.projects.map(({ techStack, ...item }) => ({
        ...item,
        description: '',
        technologies: techStack,
        isCurrent: false,
      })),
      additionalSections: [],
      meta: {
        fileName: old.data.meta.fileName,
        fileSize: old.data.meta.fileSize,
        method,
        warnings: old.data.meta.warnings,
        sectionReview: [],
        parsedAt: old.data.meta.parsedAt,
        pageCount: 0,
      },
    },
  };
}

export function loadState(): StoredState | null {
  const storage = getStorage();
  if (!storage) return null;

  for (const key of [STORAGE_KEY, LEGACY_STORAGE_KEY]) {
    let raw: string | null;
    try {
      raw = storage.getItem(key);
    } catch {
      return null;
    }
    if (!raw) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      try { storage.removeItem(key); } catch { /* Ignore cleanup failure. */ }
      continue;
    }

    const current = storedStateSchema.safeParse(parsed);
    if (current.success) return current.data;

    const migrated = migrateLegacyState(parsed);
    if (migrated) {
      const validated = storedStateSchema.safeParse(migrated);
      if (!validated.success) {
        console.warn('[draft] Could not migrate the legacy draft. The original was kept.');
        continue;
      }
      if (!saveState(validated.data)) {
        console.warn('[draft] Could not save the migrated draft. The original was kept.');
      } else if (key !== STORAGE_KEY) {
        try { storage.removeItem(key); } catch { /* Keep the saved v2 copy. */ }
      }
      return validated.data;
    }
    // Keep the unreadable draft under a backup key instead of silently deleting it.
    try {
      storage.setItem(BACKUP_STORAGE_KEY, raw);
      storage.removeItem(key);
    } catch {
      // If the backup cannot be written, keep the original draft untouched.
    }
  }
  return null;
}

export function saveState(input: SaveStateInput | StoredState): boolean {
  const storage = getStorage();
  if (!storage) return false;
  const state: StoredState = 'version' in input ? input : {
    version: STORAGE_VERSION,
    data: input.data,
    activeStep: input.activeStep,
    activeSection: input.activeSection ?? undefined,
    savedAt: new Date().toISOString(),
  };
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
    storage.removeItem(LEGACY_STORAGE_KEY);
    storage.removeItem(BACKUP_STORAGE_KEY);
  } catch {
    // The editor still resets in memory if storage is unavailable.
  }
}
