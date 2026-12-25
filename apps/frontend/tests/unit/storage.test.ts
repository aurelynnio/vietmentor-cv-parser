// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY, STORAGE_VERSION } from '@/lib/constants';
import { LEGACY_STORAGE_KEY } from '@/lib/constants';
import {
  createEmptyContent,
  createEmptyExperience,
  type CVData,
} from '@cv/contracts';
import { clearState, loadState, saveState } from '@/lib/storage';
import { BACKUP_STORAGE_KEY } from '@/lib/storage';

function makeCvData(): CVData {
  return {
    ...createEmptyContent(),
    contact: {
      fullName: 'Lê Minh Khôi',
      headline: 'Kỹ sư phần mềm',
      email: 'khoi@example.com',
      phone: '',
      location: 'Đắk Lắk',
      links: [{ id: 'link-1', label: 'GitHub', url: 'github.com/khoi' }],
      otherDetails: [],
    },
    summary: 'Kỹ sư phần mềm',
    experience: [
      {
        ...createEmptyExperience(),
        id: 'exp-1',
        role: 'Kỹ sư phần mềm',
        company: 'Công ty Ví Dụ',
        startDate: 'Tháng 3/2024',
        isCurrent: true,
      },
    ],
    meta: {
      fileName: 'cv.pdf',
      fileSize: 1234,
      method: 'rules',
      warnings: [],
      sectionReview: [],
      parsedAt: '2026-12-21T00:00:00.000Z',
      pageCount: 1,
    },
  };
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => Array.from(store.keys())[index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, String(value));
    },
  };
}

function legacyDraft(): string {
  return JSON.stringify({
    version: 1,
    activeStep: 'edit',
    activeSection: 'contact',
    savedAt: '2026-12-21T00:00:00.000Z',
    data: {
      contact: { fullName: 'Jane Doe', email: '', phone: '', location: '', linkedin: 'linkedin.com/in/jane', github: '', website: '', otherDetails: [] },
      summary: '', experience: [], education: [{ id: 'e1', institution: 'Example', degree: 'BSc', fieldOfStudy: '', startDate: '2020', endDate: '2022', gpa: '', details: 'Thesis\nHonors' }],
      skills: [], projects: [{ id: 'p1', name: 'Site', role: '', url: '', startDate: '', endDate: '', techStack: ['React'], highlights: [] }],
      meta: { fileName: 'cv.pdf', fileSize: 100, parserUsed: 'rules', warnings: [], parsedAt: '2026-12-21T00:00:00.000Z' },
    },
  });
}

describe('storage', () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    // Node 25 ships a global localStorage that requires a CLI flag; replace
    // jsdom's localStorage with a deterministic in-memory implementation.
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    memoryStorage.clear();
  });

  it('is SSR-safe when window is undefined', () => {
    vi.stubGlobal('window', undefined);
    expect(loadState()).toBeNull();
    expect(saveState({ data: makeCvData(), activeStep: 'edit' })).toBe(false);
    expect(() => clearState()).not.toThrow();
  });

  it('saves and loads CV data including the active step and section', () => {
    const data = makeCvData();
    const saved = saveState({
      data,
      activeStep: 'edit',
      activeSection: 'experience',
    });
    expect(saved).toBe(true);

    const loaded = loadState();
    expect(loaded).not.toBeNull();
    expect(loaded?.version).toBe(STORAGE_VERSION);
    expect(loaded?.activeStep).toBe('edit');
    expect(loaded?.activeSection).toBe('experience');
    expect(loaded?.data.contact.fullName).toBe('Lê Minh Khôi');
    expect(loaded?.data.experience[0].isCurrent).toBe(true);
    expect(typeof loaded?.savedAt).toBe('string');
  });

  it('recovers from corrupted JSON by clearing the key', () => {
    memoryStorage.setItem(STORAGE_KEY, '{not valid json');
    expect(loadState()).toBeNull();
    expect(memoryStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('recovers from structurally invalid stored data', () => {
    memoryStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: STORAGE_VERSION, data: { contact: null } }),
    );
    expect(loadState()).toBeNull();
    expect(memoryStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('keeps a backup when a stored draft fails schema validation', () => {
    const invalid = JSON.stringify({ version: STORAGE_VERSION, data: { contact: null } });
    memoryStorage.setItem(STORAGE_KEY, invalid);

    expect(loadState()).toBeNull();
    expect(memoryStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(memoryStorage.getItem(BACKUP_STORAGE_KEY)).toBe(invalid);
  });

  it('clears saved state', () => {
    saveState({ data: makeCvData(), activeStep: 'review' });
    expect(memoryStorage.getItem(STORAGE_KEY)).not.toBeNull();
    clearState();
    expect(memoryStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadState()).toBeNull();
  });

  it('migrates a v1 draft into the shared v2 contract', () => {
    memoryStorage.setItem(LEGACY_STORAGE_KEY, legacyDraft());
    const migrated = loadState();
    expect(migrated?.version).toBe(2);
    expect(migrated?.data.contact.links[0]?.label).toBe('LinkedIn');
    expect(migrated?.data.education[0]?.details).toEqual(['Thesis', 'Honors']);
    expect(migrated?.data.projects[0]?.technologies).toEqual(['React']);
    expect(memoryStorage.getItem(LEGACY_STORAGE_KEY)).toBeNull();
    expect(loadState()).toEqual(migrated);
  });

  it('retains the legacy draft if writing the migration fails', () => {
    const original = legacyDraft();
    memoryStorage.setItem(LEGACY_STORAGE_KEY, original);
    vi.spyOn(memoryStorage, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
    });

    expect(loadState()?.data.projects[0]?.technologies).toEqual(['React']);
    expect(memoryStorage.getItem(LEGACY_STORAGE_KEY)).toBe(original);
    expect(memoryStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadState()?.data.projects[0]?.technologies).toEqual(['React']);
    expect(memoryStorage.getItem(LEGACY_STORAGE_KEY)).toBeNull();
  });
});
