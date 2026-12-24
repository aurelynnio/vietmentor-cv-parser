'use client';

import { TextAreaField } from '@/components/ui/Fields';

export function SummaryEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-2">
      <TextAreaField
        id="summary-text"
        label="Summary text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={9}
        placeholder="Write 2–4 sentences about your experience, strengths, and what you are looking for next."
        helper="Line breaks are preserved in the exported PDF."
      />
      <p className="text-right text-xs text-slate-600" aria-live="polite">
        {value.length} character{value.length === 1 ? '' : 's'}
      </p>
    </div>
  );
}
