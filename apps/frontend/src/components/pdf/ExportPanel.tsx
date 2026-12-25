'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Download,
  FileText,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import { AlertBanner, EmptyState, Spinner } from '@/components/StateViews';
import { Button } from '@/components/ui/Fields';
import { SECTION_LABELS } from '@/lib/constants';
import {
  collectValidationIssues,
  isCvContentEmpty,
  isSectionEmpty,
} from '@/lib/cv-validation';
import { SECTION_KEYS, type CVData, type SectionKey } from '@cv/contracts';

interface ExportPanelProps {
  data: CVData;
  onEditSection: (section: SectionKey) => void;
  onBackToEdit: () => void;
  onUploadNew: () => void;
}

export function ExportPanel({
  data,
  onEditSection,
  onBackToEdit,
  onUploadNew,
}: ExportPanelProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastFilename, setLastFilename] = useState<string | null>(null);

  const isEmpty = isCvContentEmpty(data);
  const issues = collectValidationIssues(data);
  const filledSections = SECTION_KEYS.filter(
    (section) => !isSectionEmpty(data, section),
  );

  const handleDownload = async () => {
    if (isEmpty || isGenerating) return;
    setIsGenerating(true);
    setExportError(null);
    setLastFilename(null);

    try {
      // Load @react-pdf/renderer strictly on the client when exporting so SSR
      // and initial page load stay fast and free of browser-only font setup.
      const [{ pdf }, { CvPdfDocument, buildPdfFilename }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('@/components/pdf/CvPdfDocument'),
      ]);

      const blob = await pdf(<CvPdfDocument data={data} />).toBlob();
      const filename = buildPdfFilename(data.contact.fullName);
      const url = URL.createObjectURL(blob);

      try {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }

      setLastFilename(filename);
    } catch (error) {
      console.error('[export] Failed to generate PDF', error);
      setExportError(
        'Could not generate the PDF. Please check that font files loaded properly and try again.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="export-intro rounded-xl border border-slate-300 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="eyebrow">Step 04 · Export</p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Export your edited CV as PDF
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-slate-600">
              Downloads a clean, single-column A4 PDF matching your exact edits,
              with embedded Vietnamese-capable Noto Sans fonts.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={onUploadNew}
            className="w-full shrink-0 whitespace-nowrap sm:w-auto"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Upload new CV
          </Button>
        </div>

        {isEmpty ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" aria-hidden="true" />}
            title="Your CV is currently empty"
            description="Add content to at least one section before downloading a PDF."
            className="mt-5"
            action={
              <Button onClick={onBackToEdit}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Back to editor
              </Button>
            }
          />
        ) : (
          <div className="mt-5 space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Sections included ({filledSections.length} of {SECTION_KEYS.length})
              </h3>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {SECTION_KEYS.map((section) => {
                  const empty = isSectionEmpty(data, section);
                  return (
                    <li
                      key={section}
                      className={`flex min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${
                        empty
                          ? 'border-slate-200 bg-slate-50 text-slate-600'
                          : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {empty ? (
                          <Circle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate font-medium">
                          {SECTION_LABELS[section]}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold">
                        {empty ? 'Omitted' : 'Included'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {issues.length > 0 ? (
              <AlertBanner
                tone="warning"
                title={`${issues.length} validation warning${issues.length === 1 ? '' : 's'} to review`}
              >
                <p className="mb-2">
                  You can still download the PDF as-is, or jump back to fix these
                  fields first.
                </p>
                <ul className="space-y-2">
                  {issues.map((issue, index) => (
                    <li
                      key={`${issue.section}-${issue.field}-${issue.itemId ?? index}`}
                      className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="min-w-0 break-words">
                        <strong className="font-semibold">
                          {SECTION_LABELS[issue.section]}:
                        </strong>{' '}
                        {issue.message}
                      </span>
                      <Button
                        variant="secondary"
                        onClick={() => onEditSection(issue.section)}
                        className="w-full shrink-0 sm:w-auto"
                      >
                        Fix in {SECTION_LABELS[issue.section]}
                      </Button>
                    </li>
                  ))}
                </ul>
              </AlertBanner>
            ) : (
              <AlertBanner tone="success" title="No validation issues found">
                Your contact links, email format, and date ranges look good.
              </AlertBanner>
            )}

            {exportError ? (
              <AlertBanner tone="error" title="PDF export failed">
                <p className="break-words">{exportError}</p>
              </AlertBanner>
            ) : null}

            {lastFilename && !exportError && !isGenerating ? (
              <AlertBanner tone="info" title="PDF downloaded">
                <p className="break-all">
                  Saved <strong className="font-semibold">{lastFilename}</strong>{' '}
                  from your current edits. Open the file to double-check layout
                  and Vietnamese diacritics before sending.
                </p>
              </AlertBanner>
            ) : null}
          </div>
        )}
      </section>

      <section className="export-actions flex flex-col gap-3 rounded-xl border border-slate-300 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            Single-column A4 template · Vietnamese safe
          </p>
          <p className="mt-0.5 text-sm text-slate-600">
            Line breaks in Summary and Education details are preserved exactly.
            Empty sections are skipped automatically.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <Button
            variant="secondary"
            onClick={onBackToEdit}
            className="w-full whitespace-nowrap sm:w-auto"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to editing
          </Button>
          <Button
            onClick={() => void handleDownload()}
            disabled={isEmpty || isGenerating}
            className="w-full whitespace-nowrap sm:w-auto"
          >
            {isGenerating ? (
              <>
                <Spinner />
                Generating PDF…
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                Download PDF
              </>
            )}
          </Button>
        </div>
      </section>
    </div>
  );
}
