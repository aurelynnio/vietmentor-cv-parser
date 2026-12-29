// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/page';
import { createEmptyContent, type CVData } from '@cv/contracts';
import { STORAGE_KEY } from '@/lib/constants';
import { loadState, saveState } from '@/lib/storage';

const mocks = vi.hoisted(() => ({
  warmBackendApi: vi.fn(async () => false),
  parsedData: null as CVData | null,
}));

vi.mock('@/lib/api/backend-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/backend-api')>();
  return {
    ...actual,
    warmBackendApi: mocks.warmBackendApi,
  };
});

vi.mock('@/components/UploadPanel', async () => {
  const React = await import('react');
  return {
    UploadPanel: ({ onParsed }: { onParsed: (data: CVData) => void }) =>
      React.createElement(
        'button',
        {
          type: 'button',
          onClick: () => {
            if (mocks.parsedData) onParsed(mocks.parsedData);
          },
        },
        'Mock upload parse',
      ),
  };
});

function makeCvData(overrides: Partial<CVData> = {}): CVData {
  const base: CVData = {
    ...createEmptyContent(),
    contact: {
      fullName: 'Saved Candidate',
      headline: '',
      email: 'saved@example.com',
      phone: '',
      location: '',
      links: [],
      otherDetails: [],
    },
    summary: 'Saved summary text.',
    meta: {
      fileName: 'saved-cv.pdf',
      fileSize: 2048,
      method: 'rules',
      warnings: [],
      sectionReview: [],
      parsedAt: '2026-12-21T00:00:00.000Z',
      pageCount: 1,
    },
  };
  return {
    ...base,
    ...overrides,
    meta: { ...base.meta, ...overrides.meta },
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

beforeEach(() => {
  Object.defineProperty(window, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
  });
  window.localStorage.clear();
  mocks.warmBackendApi.mockClear();
  mocks.parsedData = null;
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllEnvs();
});

describe('CV workspace page orchestration', () => {
  it('restores a saved draft directly into its last step without overwriting it', async () => {
    const data = makeCvData();
    expect(saveState({ data, activeStep: 'edit', activeSection: 'summary' })).toBe(true);
    const before = window.localStorage.getItem(STORAGE_KEY);

    render(<HomePage />);

    const summaryField = await screen.findByRole('textbox', { name: 'Summary text' });
    expect((summaryField as HTMLTextAreaElement).value).toBe('Saved summary text.');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(before);
    expect(loadState()?.activeStep).toBe('edit');
  });

  it('moves an uploaded parse into review and debounces the draft save', async () => {
    mocks.parsedData = makeCvData({
      meta: {
        ...makeCvData().meta,
        fileName: 'uploaded-cv.pdf',
        parsedAt: '2026-12-22T00:00:00.000Z',
      },
    });

    render(<HomePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Mock upload parse' }));

    expect(await screen.findByRole('heading', { name: 'Review parsed sections' })).toBeTruthy();
    await waitFor(
      () => {
        expect(loadState()?.data.meta.fileName).toBe('uploaded-cv.pdf');
      },
      { timeout: 1500 },
    );
    expect(loadState()?.activeStep).toBe('review');
  });

  it('flushes the latest edit on pagehide before the debounce elapses', async () => {
    const saved = makeCvData();
    saveState({ data: saved, activeStep: 'edit', activeSection: 'contact' });

    render(<HomePage />);
    const nameField = await screen.findByRole('textbox', { name: 'Full name' });
    fireEvent.change(nameField, { target: { value: 'Edited Before Close' } });

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(loadState()?.data.contact.fullName).toBe('Edited Before Close');
  });

  it('clears the saved draft on replace and pagehide does not resurrect it', async () => {
    saveState({ data: makeCvData(), activeStep: 'review' });

    render(<HomePage />);
    fireEvent.click(await screen.findByRole('button', { name: /upload new cv/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Replace CV' }));

    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadState()).toBeNull();
  });
});
