'use client';

import { Check } from 'lucide-react';
import type { WorkflowStep } from '@/lib/workflow';

const STEPS: Array<{
  id: WorkflowStep;
  label: string;
}> = [
  { id: 'upload', label: 'Upload' },
  { id: 'review', label: 'Review' },
  { id: 'edit', label: 'Edit' },
  { id: 'export', label: 'Export' },
];

interface StepIndicatorProps {
  currentStep: WorkflowStep;
  hasData: boolean;
  onNavigate: (step: WorkflowStep) => void;
}

export function StepIndicator({
  currentStep,
  hasData,
  onNavigate,
}: StepIndicatorProps) {
  const currentIndex = STEPS.findIndex((step) => step.id === currentStep);

  return (
    <nav aria-label="CV workflow">
      <ol className="step-track grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 sm:grid-cols-4">
        {STEPS.map((step, index) => {
          const isCurrent = step.id === currentStep;
          const isCompleted = index < currentIndex;
          // Upload stays reachable with a parsed CV; it opens the replace confirmation.
          const isEnabled = step.id === 'upload' || hasData;
          const isDisabled = !isEnabled && !isCurrent;

          const stateClasses = isCurrent
            ? 'bg-brand-100 text-slate-900'
            : isCompleted
              ? 'text-brand-800'
              : isDisabled
                ? 'text-slate-600'
                : 'text-slate-600';

          const circleClasses = isCurrent
            ? 'bg-brand-700 text-white'
            : isCompleted
              ? 'bg-brand-100 text-brand-800'
              : 'bg-slate-100 text-slate-500';

          return (
            <li key={step.id} className="min-w-0">
              <button
                type="button"
                disabled={isDisabled || isCurrent}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onNavigate(step.id)}
                className={`step-node flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:cursor-default ${stateClasses}`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold ${circleClasses}`}
                  aria-hidden="true"
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : index + 1}
                </span>
                <span className="min-w-0">
                  <span
                    className={`block truncate text-sm ${
                      isCurrent ? 'font-bold' : 'font-semibold'
                    }`}
                  >
                    {step.label}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
