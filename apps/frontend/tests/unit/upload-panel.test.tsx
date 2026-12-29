// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyContent } from '@cv/contracts';
import { UploadPanel } from '@/components/UploadPanel';

const { warmBackendApiMock } = vi.hoisted(() => ({
  warmBackendApiMock: vi.fn<() => Promise<boolean>>(),
}));

vi.mock('@/lib/api/backend-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/backend-api')>();
  return {
    ...actual,
    warmBackendApi: warmBackendApiMock,
  };
});

const PDF_BYTES = new TextEncoder().encode('%PDF-1.7\n');

function makePdfFile(): File {
  const bytes = PDF_BYTES.slice();
  const file = new File([bytes], 'cv.pdf', { type: 'application/pdf' });
  // jsdom's File slice lacks arrayBuffer(); provide the header bytes for validation.
  Object.defineProperty(file, 'slice', {
    configurable: true,
    value: () => ({ arrayBuffer: async () => bytes.buffer }),
  });
  return file;
}

function selectPdf(container: HTMLElement): void {
  const input = container.querySelector('input[type="file"]');
  expect(input).toBeTruthy();
  fireEvent.change(input as HTMLInputElement, {
    target: { files: [makePdfFile()] },
  });
}

beforeEach(() => {
  window.sessionStorage.clear();
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://cv-api.example.com');
  warmBackendApiMock.mockReset();
  warmBackendApiMock.mockImplementation(() => new Promise<boolean>(() => {}));
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('UploadPanel parse flow', () => {
  it('starts parsing without waiting for the backend warm-up request to finish', async () => {
    const onParsed = vi.fn();
    const data = {
      ...createEmptyContent(),
      meta: {
        fileName: 'cv.pdf',
        fileSize: 123,
        method: 'rules',
        warnings: [],
        sectionReview: [],
        parsedAt: '2026-12-21T00:00:00.000Z',
        pageCount: 1,
      },
    };
    const payload = {
      data,
      meta: { rawTextLength: 42 },
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(<UploadPanel onParsed={onParsed} />);
    selectPdf(container);

    await waitFor(() => {
      expect(onParsed).toHaveBeenCalledTimes(1);
    });
    expect(warmBackendApiMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://cv-api.example.com/api/parse');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST');
  });

  it('lists only the parsing steps that really run while a request is in flight', async () => {
    const onParsed = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => new Promise<Response>(() => {})),
    );

    const { container } = render(<UploadPanel onParsed={onParsed} />);
    selectPdf(container);

    const progress = await screen.findByRole('list', { name: 'Parsing progress' });
    expect(
      within(progress)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Validating PDF…', 'Uploading the PDF and waiting for analysis…']);
    expect(screen.queryByText(/connecting to the backend/i)).toBeNull();
  });

  it('maps a timeout while reading the response body to the timeout message', async () => {
    const onParsed = vi.fn();
    const timeoutError = new Error('The operation timed out');
    timeoutError.name = 'TimeoutError';
    const response = {
      headers: { get: () => 'application/json' },
      ok: true,
      status: 200,
      json: vi.fn().mockRejectedValue(timeoutError),
    } as unknown as Response;
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(response));

    const { container } = render(<UploadPanel onParsed={onParsed} />);
    selectPdf(container);

    await waitFor(() => {
      expect(screen.getByText(/took too long to respond/i)).toBeTruthy();
    });
    expect(onParsed).not.toHaveBeenCalled();
    expect(screen.queryByRole('list', { name: 'Parsing progress' })).toBeNull();
  });

  it('maps a fetch timeout to the timeout message and returns to idle', async () => {
    const onParsed = vi.fn();
    const timeoutError = new Error('The operation timed out');
    timeoutError.name = 'TimeoutError';
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(timeoutError));

    const { container } = render(<UploadPanel onParsed={onParsed} />);
    selectPdf(container);

    await waitFor(() => {
      expect(screen.getByText(/took too long to respond/i)).toBeTruthy();
    });
    expect(onParsed).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /drop your cv here/i })).toHaveProperty(
      'disabled',
      false,
    );
  });

  it('lets the user cancel an in-flight parse without showing an error', async () => {
    const onParsed = vi.fn();
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn<typeof fetch>((_input, init) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(<UploadPanel onParsed={onParsed} />);
    selectPdf(container);

    await screen.findByRole('list', { name: 'Parsing progress' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => {
      expect(screen.queryByRole('list', { name: 'Parsing progress' })).toBeNull();
    });
    expect(capturedSignal?.aborted).toBe(true);
    expect(onParsed).not.toHaveBeenCalled();
    expect(screen.queryByText(/couldn’t use that file/i)).toBeNull();
    expect(screen.getByRole('button', { name: /drop your cv here/i })).toHaveProperty(
      'disabled',
      false,
    );
  });

  it('hides Try again for non-retryable upload errors', async () => {
    const onParsed = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'INVALID_FILE_TYPE',
              message: 'Only PDF files (.pdf) are supported.',
            },
          }),
          { status: 400, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const { container } = render(<UploadPanel onParsed={onParsed} />);
    selectPdf(container);

    await screen.findByText('Only PDF files (.pdf) are supported.');
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
    expect(screen.getByRole('button', { name: /choose another file/i })).toBeTruthy();
    expect(onParsed).not.toHaveBeenCalled();
  });

  it('shows manual Try again for retryable errors and retries only when clicked', async () => {
    const onParsed = vi.fn();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('unavailable', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(<UploadPanel onParsed={onParsed} />);
    selectPdf(container);

    const retry = await screen.findByRole('button', { name: /try again/i });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(retry);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(onParsed).not.toHaveBeenCalled();
  });

  it('sends the optional access token header when configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_ACCESS_TOKEN', 'shared-token');
    const onParsed = vi.fn();
    const data = {
      ...createEmptyContent(),
      meta: {
        fileName: 'cv.pdf',
        fileSize: 123,
        method: 'rules',
        warnings: [],
        sectionReview: [],
        parsedAt: '2026-12-21T00:00:00.000Z',
        pageCount: 1,
      },
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ data, meta: { rawTextLength: 42 } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(<UploadPanel onParsed={onParsed} />);
    selectPdf(container);

    await waitFor(() => {
      expect(onParsed).toHaveBeenCalledTimes(1);
    });
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers['X-API-Token']).toBe('shared-token');
  });
});
