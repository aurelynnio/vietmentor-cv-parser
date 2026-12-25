import { STORAGE_KEY, STORAGE_VERSION } from '@/lib/constants';
import { storedStateSchema } from '@/lib/storage-schema';
import type { CVData, SectionKey } from '@cv/contracts';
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

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadState(): StoredState | null {
  const storage = getStorage();
  if (!storage) return null;

  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    const result = storedStateSchema.safeParse(parsed);
    if (result.success) return result.data;
  } catch {
    // Invalid JSON falls through to cleanup.
  }

  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be unavailable; the invalid draft simply cannot be loaded.
  }
  return null;
}

export function saveState(input: SaveStateInput): boolean {
  const storage = getStorage();
  if (!storage) return false;
  const state: StoredState = {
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
  } catch {
    // The editor still resets in memory if storage is unavailable.
  }
}
