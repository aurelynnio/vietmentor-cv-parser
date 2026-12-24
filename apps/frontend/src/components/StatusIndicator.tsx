'use client';

import { CheckCircle2, Loader2 } from 'lucide-react';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

function formatSavedTime(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function StatusIndicator({
  status,
  savedAt,
  className = '',
}: {
  status: SaveStatus;
  savedAt: string | null;
  className?: string;
}) {
  return (
    <div
      className={`flex h-8 items-center justify-start text-sm sm:justify-end ${className}`}
      aria-live="polite"
      aria-atomic="true"
    >
      {status === 'saving' ? (
        <span className="inline-flex items-center gap-1.5 text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Saving…
        </span>
      ) : null}

      {status === 'saved' ? (
        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800"
          title={savedAt ?? undefined}
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Saved {formatSavedTime(savedAt)}
        </span>
      ) : null}

      {status === 'error' ? (
        <span
          role="alert"
          className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800"
        >
          Could not save to this browser
        </span>
      ) : null}

      {status === 'idle' ? (
        <span className="text-xs text-slate-600">Auto-save on</span>
      ) : null}
    </div>
  );
}
