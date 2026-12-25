// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyContent, type CVData } from '@cv/contracts';
import { ExportPanel } from '@/components/pdf/ExportPanel';

const { pdfMock, toBlobMock, buildPdfFilenameMock } = vi.hoisted(() => {
  const toBlobMock = vi.fn<() => Promise<Blob>>();
  const pdfMock = vi.fn(() => ({ toBlob: toBlobMock }));
  const buildPdfFilenameMock = vi.fn<() => string>();
  return { pdfMock, toBlobMock, buildPdfFilenameMock };
});

vi.mock('@react-pdf/renderer', () => ({
  pdf: pdfMock,
}));

vi.mock('@/components/pdf/CvPdfDocument', () => ({
  CvPdfDocument: () => null,
  buildPdfFilename: buildPdfFilenameMock,
}));

function makeExportData(): CVData {
  const content = createEmptyContent();
  content.contact.fullName = 'Jane Doe';
  content.summary = 'Backend engineer.';
  return {
    ...content,
    meta: {
      fileName: 'jane-cv.pdf',
      fileSize: 1000,
      method: 'rules',
      warnings: [],
      sectionReview: [],
      parsedAt: '2026-12-21T00:00:00.000Z',
      pageCount: 1,
    },
  };
}

beforeEach(() => {
  toBlobMock.mockReset();
  buildPdfFilenameMock.mockReset();
  pdfMock.mockClear();
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(() => 'blob:test'),
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
});

function renderPanel() {
  return render(
    <ExportPanel
      data={makeExportData()}
      onEditSection={() => {}}
      onBackToEdit={() => {}}
      onUploadNew={() => {}}
    />,
  );
}

describe('ExportPanel downloaded banner', () => {
  it('hides the previous banner while a new PDF is generating and shows the new filename after', async () => {
    const firstBlob = new Blob(['first'], { type: 'application/pdf' });
    const secondBlob = new Blob(['second'], { type: 'application/pdf' });
    let resolveSecond!: (blob: Blob) => void;
    const secondPromise = new Promise<Blob>((resolve) => {
      resolveSecond = resolve;
    });
    toBlobMock
      .mockReturnValueOnce(Promise.resolve(firstBlob))
      .mockReturnValueOnce(secondPromise);
    buildPdfFilenameMock
      .mockReturnValueOnce('first-cv.pdf')
      .mockReturnValueOnce('second-cv.pdf');

    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    await waitFor(() => {
      expect(screen.getByText('first-cv.pdf')).toBeTruthy();
    });
    expect(screen.getByText('PDF downloaded')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /generating pdf/i }),
      ).toBeTruthy();
    });
    expect(screen.queryByText('PDF downloaded')).toBeNull();
    expect(screen.queryByText('first-cv.pdf')).toBeNull();

    resolveSecond(secondBlob);
    await waitFor(() => {
      expect(screen.getByText('second-cv.pdf')).toBeTruthy();
    });
    expect(screen.getByText('PDF downloaded')).toBeTruthy();
    expect(screen.queryByText('first-cv.pdf')).toBeNull();
  });

  it('does not restore the previous downloaded banner when the next export fails', async () => {
    const firstBlob = new Blob(['first'], { type: 'application/pdf' });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    toBlobMock
      .mockReturnValueOnce(Promise.resolve(firstBlob))
      .mockRejectedValueOnce(new Error('render failed'));
    buildPdfFilenameMock
      .mockReturnValueOnce('first-cv.pdf')
      .mockReturnValueOnce('second-cv.pdf');

    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    await waitFor(() => {
      expect(screen.getByText('first-cv.pdf')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    await waitFor(() => {
      expect(screen.getByText('PDF export failed')).toBeTruthy();
    });
    expect(screen.queryByText('PDF downloaded')).toBeNull();
    expect(screen.queryByText('first-cv.pdf')).toBeNull();
  });
});
