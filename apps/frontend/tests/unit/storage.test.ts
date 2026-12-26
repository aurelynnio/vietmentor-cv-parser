// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY, STORAGE_VERSION } from '@/lib/constants';
import { createEmptyContent, createEmptyExperience, type CVData } from '@cv/contracts';
import { clearState, loadState, saveState } from '@/lib/storage';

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

  it('keeps a draft saved with the retired groq+rules method', () => {
    const data = makeCvData();
    saveState({ data, activeStep: 'edit' });
    const stored = JSON.parse(memoryStorage.getItem(STORAGE_KEY) ?? '{}');
    stored.data.meta.method = 'groq+rules';
    memoryStorage.setItem(STORAGE_KEY, JSON.stringify(stored));

    const loaded = loadState();
    expect(loaded).not.toBeNull();
    expect(loaded?.data.contact.fullName).toBe('Lê Minh Khôi');
    expect(loaded?.activeStep).toBe('edit');
    expect(memoryStorage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(loaded?.data.meta.method).toBe('groq');
  });

  it('still rejects a draft with an unknown parser method', () => {
    const data = makeCvData();
    saveState({ data, activeStep: 'edit' });
    const stored = JSON.parse(memoryStorage.getItem(STORAGE_KEY) ?? '{}');
    stored.data.meta.method = 'not-a-real-method';
    memoryStorage.setItem(STORAGE_KEY, JSON.stringify(stored));

    expect(loadState()).toBeNull();
    expect(memoryStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it('clears saved state', () => {
    saveState({ data: makeCvData(), activeStep: 'review' });
    expect(memoryStorage.getItem(STORAGE_KEY)).not.toBeNull();
    clearState();
    expect(memoryStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadState()).toBeNull();
  });
});
