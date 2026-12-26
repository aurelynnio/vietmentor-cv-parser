// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getBackendApiBaseUrl, warmBackendApi } from '@/lib/api/backend-api';

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  window.sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('backend API URL and Render warm-up', () => {
  it('uses only the configured public API URL', () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://cv-api.example.com/');

    expect(getBackendApiBaseUrl()).toBe('https://cv-api.example.com');

    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    expect(getBackendApiBaseUrl()).toBeNull();

    vi.stubEnv('NEXT_PUBLIC_API_URL', 'javascript:alert(1)');
    expect(getBackendApiBaseUrl()).toBeNull();

    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://cv-api.example.com/api');
    expect(getBackendApiBaseUrl()).toBeNull();
  });

  it('warms the backend once and suppresses another request for ten minutes', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://cv-api.example.com');
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(warmBackendApi()).resolves.toBe(true);
    await expect(warmBackendApi()).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://cv-api.example.com/health');
  });

  it('does not cache a failed warm-up and does not block when the API URL is missing', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://cv-api.example.com');
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('network unavailable'))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(warmBackendApi()).resolves.toBe(false);
    await expect(warmBackendApi()).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    await expect(warmBackendApi()).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
