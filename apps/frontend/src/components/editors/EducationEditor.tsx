'use client';

import { GraduationCap, Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useFormContext, useFormState, useWatch } from 'react-hook-form';
import { EmptyState } from '@/components/ui/StateViews';
import { Button, IconButton, TextAreaField, TextField } from '@/components/ui/Fields';
import { createEmptyEducation, type CVContent } from '@cv/contracts';
import { isPresentMarker } from '@/lib/validation/date-utils';

export function EducationEditor() {
  const { control, register, setValue } = useFormContext<CVContent>();
  const { errors } = useFormState({ control, name: 'education', exact: false });
  const { append, fields, remove } = useFieldArray({
    control,
    name: 'education',
  });
  const value = useWatch({ control, name: 'education' }) ?? [];

  const addEntry = () => append(createEmptyEducation());

  if (fields.length === 0) {
    return (
      <EmptyState
        icon={<GraduationCap className="h-5 w-5" aria-hidden="true" />}
        title="No education entries yet"
        description="Add a degree, diploma, or course to complete your education history."
        action={
          <Button onClick={addEntry}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add education
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {fields.map((field, index) => {
        const item = value[index];
        if (!item) return null;

        const startDateError = errors.education?.[index]?.startDate?.message;
        const dateError = errors.education?.[index]?.endDate?.message;
        const endDateRegistration = register(`education.${index}.endDate` as const);
        const label = item.institution.trim() || 'education entry';

        return (
          <article key={field.id} className="rounded-lg border border-slate-300 bg-slate-50 p-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Education {index + 1}
              </p>
              <IconButton variant="danger" label={`Remove ${label}`} onClick={() => remove(index)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id={`education-${item.id}-institution`}
                label="Institution"
                placeholder="e.g. Đại học Bách khoa TP. Hồ Chí Minh"
                containerClassName="sm:col-span-2"
                {...register(`education.${index}.institution` as const)}
              />
              <TextField
                id={`education-${item.id}-degree`}
                label="Degree"
                placeholder="e.g. B.Sc. or Kỹ sư"
                {...register(`education.${index}.degree` as const)}
              />
              <TextField
                id={`education-${item.id}-field`}
                label="Field of study"
                placeholder="e.g. Computer Science"
                {...register(`education.${index}.fieldOfStudy` as const)}
              />
              <TextField
                id={`education-${item.id}-location`}
                label="Location"
                placeholder="e.g. TP. Hồ Chí Minh"
                {...register(`education.${index}.location` as const)}
              />
              <TextField
                id={`education-${item.id}-start`}
                label="Start date"
                placeholder="e.g. 2016"
                error={startDateError}
                {...register(`education.${index}.startDate` as const)}
              />
              <TextField
                id={`education-${item.id}-end`}
                label="End date"
                disabled={item.isCurrent}
                placeholder={item.isCurrent ? 'Present' : 'e.g. 2020 or Present'}
                error={dateError}
                helper={
                  item.isCurrent
                    ? 'Current study — shown as Present in the export.'
                    : 'Leave empty if unknown, or type Present.'
                }
                {...endDateRegistration}
                onBlur={(event) => {
                  endDateRegistration.onBlur(event);
                  if (!item.isCurrent && isPresentMarker(event.target.value)) {
                    setValue(`education.${index}.isCurrent`, true, {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                    setValue(`education.${index}.endDate`, '', {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                  }
                }}
              />
              <TextField
                id={`education-${item.id}-gpa`}
                label="GPA"
                placeholder="e.g. 3.6/4.0"
                containerClassName="sm:col-span-2"
                {...register(`education.${index}.gpa` as const)}
              />
            </div>

            <label className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={item.isCurrent}
                onChange={(event) => {
                  const isCurrent = event.target.checked;
                  setValue(`education.${index}.isCurrent`, isCurrent, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                  if (isCurrent)
                    setValue(`education.${index}.endDate`, '', {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                }}
                className="h-5 w-5 accent-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-700 focus-visible:ring-offset-2"
              />
              I am currently studying here
            </label>

            <TextAreaField
              id={`education-${item.id}-details`}
              label="Details"
              rows={6}
              placeholder="Coursework, thesis, honors, or activities"
              value={item.details.join('\n')}
              onChange={(event) => {
                const details = event.target.value.split(/\r?\n/);
                setValue(`education.${index}.details`, details, { shouldDirty: true });
              }}
              helper="Use one detail per line. Line breaks are preserved in the exported PDF."
              className="min-h-24 max-h-[70vh]"
              containerClassName="mt-4"
            />
          </article>
        );
      })}

      <Button variant="secondary" onClick={addEntry}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add education
      </Button>
    </div>
  );
}
