import type { ReactNode } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
} from 'lucide-react';

type AlertTone = 'error' | 'warning' | 'info' | 'success';

const ALERT_STYLES: Record<AlertTone, string> = {
  error: 'border-red-300 bg-red-50 text-red-800',
  warning: 'border-amber-300 bg-amber-50 text-amber-900',
  info: 'border-slate-300 bg-slate-50 text-slate-800',
  success: 'border-emerald-300 bg-emerald-50 text-emerald-800',
};

const ALERT_ICONS: Record<AlertTone, ReactNode> = {
  error: <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />,
  warning: <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />,
  info: <Info className="h-5 w-5 shrink-0" aria-hidden="true" />,
  success: <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />,
};

export function AlertBanner({
  tone,
  title,
  children,
  action,
  className = '',
}: {
  tone: AlertTone;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const role = tone === 'error' || tone === 'warning' ? 'alert' : 'status';
  return (
    <div
      role={role}
      className={`alert-banner alert-${tone} flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-start ${ALERT_STYLES[tone]} ${className}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="mt-0.5">{ALERT_ICONS[tone]}</span>
        <div className="min-w-0 flex-1 break-words text-sm">
          {title ? <p className="font-semibold">{title}</p> : null}
          {children ? (
            <div className={title ? 'mt-1 leading-6' : 'leading-6'}>{children}</div>
          ) : null}
        </div>
      </div>
      {action ? (
        <div className="flex shrink-0 flex-wrap gap-2">{action}</div>
      ) : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`empty-state flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center ${className}`}
    >
      {icon ? (
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-600">
          {icon}
        </span>
      ) : null}
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-sm leading-6 text-slate-600">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function LoadingWorkspace() {
  return (
    <div aria-busy="true" aria-live="polite" className="loading-workspace space-y-6">
      <span className="sr-only">Loading your saved CV…</span>
      <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white sm:h-16" />
      <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-11 animate-pulse rounded-lg bg-slate-100"
            />
          ))}
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="h-6 w-48 animate-pulse rounded bg-slate-100" />
        <div className="mt-3 h-4 w-full max-w-md animate-pulse rounded bg-slate-100" />
        <div className="mt-6 h-56 w-full animate-pulse rounded-xl bg-slate-100" />
      </div>
    </div>
  );
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <Loader2
      className={`${className} animate-spin`}
      aria-hidden="true"
    />
  );
}
