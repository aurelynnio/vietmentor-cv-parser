'use client';

import { useState } from 'react';
import { useDropzone, type FileRejection } from 'react-dropzone';
import {
  Check,
  Circle,
  FileText,
  LockKeyhole,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import { AlertBanner, Spinner } from '@/components/StateViews';
import { Button } from '@/components/ui/Fields';
import { formatFileSize, validatePdfFile } from '@/lib/file-validation';
import {
  getBackendApiBaseUrl,
  PARSE_REQUEST_TIMEOUT_MS,
  warmBackendApi,
} from '@/lib/backend-api';
import {
  FILE_ERROR_MESSAGES,
  MAX_FILE_SIZE,
  MAX_FILE_SIZE_MB,
  type CVData,
} from '@cv/contracts';
import {
  apiErrorResponseSchema,
  parseSuccessResponseSchema,
} from '@/lib/api-response-schema';

type ParseStage = 'idle' | 'validating' | 'connecting' | 'processing';

const STAGES: Array<{ id: Exclude<ParseStage, 'idle'>; label: string }> = [
  { id: 'validating', label: 'Validating PDF…' },
  { id: 'connecting', label: 'Connecting to the backend…' },
  { id: 'processing', label: 'Uploading the PDF and waiting for analysis…' },
];

type ParseResponse =
  | { ok: true; data: CVData }
  | { ok: false; message: string };

const BACKEND_TIMEOUT_MESSAGE =
  'The backend took too long to respond. It may be waking from idle; wait a moment before trying again.';
const BACKEND_UNREACHABLE_MESSAGE =
  'Could not reach the backend. It may be waking from idle; check your connection and try again.';

function isTimeoutError(cause: unknown): boolean {
  return (
    typeof cause === 'object' &&
    cause !== null &&
    'name' in cause &&
    (cause.name === 'TimeoutError' || cause.name === 'AbortError')
  );
}

function rejectionMessage(rejection: FileRejection): string {
  const codes = rejection.errors.map((error) => error.code);
  if (codes.includes('too-many-files')) return 'Please upload one PDF file at a time.';
  if (codes.includes('file-too-large')) return FILE_ERROR_MESSAGES.FILE_TOO_LARGE;
  if (codes.includes('file-invalid-type')) return FILE_ERROR_MESSAGES.INVALID_FILE_TYPE;
  return `This file could not be selected. Please choose a PDF under ${MAX_FILE_SIZE_MB} MB.`;
}

async function readParseResponse(response: Response): Promise<ParseResponse> {
  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.toLowerCase().includes('application/json');

  if (isJson) {
    try {
      const payload: unknown = await response.json();
      if (response.ok) {
        const parsed = parseSuccessResponseSchema.safeParse(payload);
        if (parsed.success) {
          return { ok: true, data: parsed.data.data };
        }
        return {
          ok: false,
          message: 'The server returned an incomplete result. Please try again.',
        };
      }
      const parsedError = apiErrorResponseSchema.safeParse(payload);
      if (parsedError.success && parsedError.data.error.message.trim()) {
        return { ok: false, message: parsedError.data.error.message };
      }
    } catch (cause) {
      if (isTimeoutError(cause)) {
        return { ok: false, message: BACKEND_TIMEOUT_MESSAGE };
      }
      // Fall through to the status-based messages below.
    }
  }

  if (response.status === 413) {
    return {
      ok: false,
      message:
        `This file is too large for the server to accept. Please try a smaller PDF (up to ${MAX_FILE_SIZE_MB} MB).`,
    };
  }
  if ([502, 503, 504].includes(response.status)) {
    return {
      ok: false,
      message:
        'The backend is temporarily unavailable or waking from idle. Please try again in a moment.',
    };
  }
  return {
    ok: false,
    message: `The server returned an unexpected response (HTTP ${response.status}). Please try again.`,
  };
}

export function UploadPanel({
  onParsed,
}: {
  onParsed: (data: CVData) => void;
}) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [stage, setStage] = useState<ParseStage>('idle');
  const [error, setError] = useState<string | null>(null);

  const isBusy = stage !== 'idle';
  const activeStageIndex = STAGES.findIndex((item) => item.id === stage);

  const processFile = async (file: File) => {
    setError(null);
    setSelectedFile(file);
    setStage('validating');

    const validation = await validatePdfFile(file);
    if (!validation.ok) {
      setStage('idle');
      setError(validation.message);
      return;
    }

    const apiBaseUrl = getBackendApiBaseUrl();
    if (!apiBaseUrl) {
      setStage('idle');
      setError('The backend URL is not configured. Set NEXT_PUBLIC_API_URL and rebuild the frontend.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    void warmBackendApi();
    setStage('processing');
    let response: Response;
    try {
      response = await fetch(new URL('/api/parse', apiBaseUrl), {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(PARSE_REQUEST_TIMEOUT_MS),
      });
    } catch (cause) {
      setStage('idle');
      setError(isTimeoutError(cause) ? BACKEND_TIMEOUT_MESSAGE : BACKEND_UNREACHABLE_MESSAGE);
      return;
    }

    let result: ParseResponse;
    try {
      result = await readParseResponse(response);
    } catch (cause) {
      setStage('idle');
      setError(
        isTimeoutError(cause)
          ? BACKEND_TIMEOUT_MESSAGE
          : `The server returned an unexpected response (HTTP ${response.status}). Please try again.`,
      );
      return;
    }

    if (!result.ok) {
      setStage('idle');
      setError(result.message);
      return;
    }

    setStage('idle');
    setSelectedFile(null);
    onParsed(result.data);
  };

  const handleUseSampleCv = async () => {
    setError(null);
    setStage('validating');
    try {
      const response = await fetch('/samples/sample-cv-en.pdf');
      if (!response.ok) throw new Error('Sample file is unavailable.');
      const file = new File([await response.arrayBuffer()], 'sample-cv-en.pdf', { type: 'application/pdf' });
      setStage('idle');
      await processFile(file);
    } catch {
      setStage('idle');
      setError('Could not load the sample CV. Please upload a PDF from your device.');
    }
  };

  const { getInputProps, getRootProps, isDragActive, open } = useDropzone({
    accept: { 'application/pdf': ['.pdf'] },
    disabled: isBusy,
    maxSize: MAX_FILE_SIZE,
    multiple: false,
    onDrop: (acceptedFiles, fileRejections) => {
      setError(null);
      if (fileRejections.length > 0) {
        setSelectedFile(fileRejections[0].file);
        setError(rejectionMessage(fileRejections[0]));
        return;
      }
      const [file] = acceptedFiles;
      if (file) void processFile(file);
    },
  });

  const handleChooseAnother = () => {
    setSelectedFile(null);
    setError(null);
    setStage('idle');
    open();
  };

  return (
    <div className="upload-layout mx-auto max-w-[760px]">
      <section
        aria-labelledby="upload-heading"
        className="upload-main-panel min-w-0 rounded-2xl bg-white p-5 sm:p-9"
      >
        <div className="upload-heading-block mb-7">
          <h2
            id="upload-heading"
            className="upload-title text-3xl font-semibold tracking-tight text-slate-900 sm:text-[2.6rem]"
          >
            Bring your CV into focus.
          </h2>
        </div>

        <input {...getInputProps({ id: 'cv-file-input' })} />

        <button
          {...getRootProps({
            type: 'button',
            role: 'button',
            'aria-describedby': 'upload-file-note',
            className: `upload-dropzone flex min-h-[270px] w-full flex-col items-center justify-center gap-3 rounded-2xl px-4 py-8 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[300px] ${
              isDragActive ? 'is-dragging' : ''
            }`,
          })}
          disabled={isBusy}
        >
          <span className="upload-illustration" aria-hidden="true">
            <span className="upload-paper">
              <FileText className="h-6 w-6" />
            </span>
            <span className="upload-cloud">
              <UploadCloud className="h-4 w-4" />
            </span>
          </span>
          <span className="mt-1 text-base font-semibold text-slate-900">
            Drop your CV here
          </span>
          <span className="upload-choose-button mt-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2 text-sm font-semibold text-white">
            <FileText className="h-4 w-4" aria-hidden="true" />
            Choose a PDF
          </span>
          <span id="upload-file-note" className="upload-file-note mt-1 text-xs text-slate-500">
            PDF · Up to {MAX_FILE_SIZE_MB} MB · Text-based files work best
          </span>
        </button>

        <div className="mt-3 flex justify-center">
          <Button variant="secondary" disabled={isBusy} onClick={() => void handleUseSampleCv()}>
            Try an anonymized sample CV
          </Button>
        </div>

        <p className="upload-privacy-note mt-5 flex items-center justify-center gap-2 text-center text-xs text-slate-500">
          <LockKeyhole className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          If AI parsing is configured, extracted CV text is sent to the configured provider. Edits stay in this browser.
        </p>

        {selectedFile && isBusy ? (
          <div className="mt-4 rounded-xl bg-slate-50 p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-indigo-700">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="break-all text-sm font-semibold text-slate-900">
                  {selectedFile.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {formatFileSize(selectedFile.size)}
                </p>
              </div>
            </div>

            <ol
              className="mt-4 space-y-2.5"
              aria-label="Parsing progress"
              aria-live="polite"
            >
              {STAGES.map((item, index) => {
                const isDone = index < activeStageIndex;
                const isActive = index === activeStageIndex;
                return (
                  <li
                    key={item.id}
                    className={`flex items-center gap-2.5 text-sm ${
                      isActive
                        ? 'font-semibold text-indigo-900'
                        : isDone
                          ? 'text-emerald-800'
                          : 'text-slate-600'
                    }`}
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                      {isDone ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : isActive ? (
                        <Spinner />
                      ) : (
                        <Circle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <span>{item.label}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : null}

        {error ? (
          <AlertBanner
            tone="error"
            title="We couldn’t use that file"
            className="mt-4"
            action={
              <>
                {selectedFile ? (
                  <Button
                    variant="secondary"
                    onClick={() => void processFile(selectedFile)}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Try again
                  </Button>
                ) : null}
                <Button variant="secondary" onClick={handleChooseAnother}>
                  Choose another file
                </Button>
              </>
            }
          >
            <p className="break-words">{error}</p>
          </AlertBanner>
        ) : null}
      </section>

    </div>
  );
}
