'use client';

import { ArrowDown, ArrowUp, Briefcase, Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useFormContext, useFormState, useWatch } from 'react-hook-form';
import { EmptyState } from '@/components/StateViews';
import { Button, IconButton, TextAreaField, TextField } from '@/components/ui/Fields';
import { isPresentMarker } from '@/lib/date-utils';
import { createEmptyExperience, type CVContent } from '@cv/contracts';

export function ExperienceEditor() {
  const { control, getValues, register, setValue } =
    useFormContext<CVContent>();
  const { errors } = useFormState({ control, name: 'experience', exact: false });
  const { append, fields, move, remove } = useFieldArray({
    control,
    name: 'experience',
  });
  const value = useWatch({ control, name: 'experience' }) ?? [];

  const updateHighlights = (
    entryIndex: number,
    update: (current: string[]) => string[],
  ) => {
    const name = `experience.${entryIndex}.highlights` as const;
    setValue(name, update(getValues(name)), { shouldDirty: true });
  };

  const addEntry = () => append(createEmptyExperience());

  if (fields.length === 0) {
    return (
      <EmptyState
        icon={<Briefcase className="h-5 w-5" aria-hidden="true" />}
        title="No experience entries yet"
        description="Add a role to start building your work history. You can add bullet points, dates, and reorder entries."
        action={
          <Button onClick={addEntry}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add experience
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

        const startDateError = errors.experience?.[index]?.startDate?.message;
        const dateError = errors.experience?.[index]?.endDate?.message;
        const label = item.role.trim() || 'experience entry';
        const endDateRegistration = register(
          `experience.${index}.endDate` as const,
        );

        return (
          <article
            key={field.id}
            className="rounded-lg border border-slate-300 bg-slate-50 p-4"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Experience {index + 1}
              </p>
              <div className="flex items-center gap-1.5">
                <IconButton
                  label={`Move ${label} up`}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </IconButton>
                <IconButton
                  label={`Move ${label} down`}
                  disabled={index === fields.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </IconButton>
                <IconButton
                  variant="danger"
                  label={`Remove ${label}`}
                  onClick={() => remove(index)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </IconButton>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id={`experience-${item.id}-role`}
                label="Role"
                placeholder="e.g. Senior Software Engineer"
                {...register(`experience.${index}.role` as const)}
              />
              <TextField
                id={`experience-${item.id}-company`}
                label="Company"
                placeholder="e.g. Northwind Labs"
                {...register(`experience.${index}.company` as const)}
              />
              <TextField
                id={`experience-${item.id}-location`}
                label="Location"
                placeholder="e.g. TP. Hồ Chí Minh"
                containerClassName="sm:col-span-2"
                {...register(`experience.${index}.location` as const)}
              />
              <TextField
                id={`experience-${item.id}-start`}
                label="Start date"
                placeholder="e.g. 03/2023, Jan 2023, or 2023"
                error={startDateError}
                {...register(`experience.${index}.startDate` as const)}
              />
              <TextField
                id={`experience-${item.id}-end`}
                label="End date"
                disabled={item.isCurrent}
                placeholder={
                  item.isCurrent ? 'Present' : 'e.g. 06/2024 or Present'
                }
                error={dateError}
                helper={
                  item.isCurrent
                    ? 'Current role — shown as “Present” in the export.'
                    : 'Leave empty if unknown, or type Present.'
                }
                {...endDateRegistration}
                onBlur={(event) => {
                  endDateRegistration.onBlur(event);
                  if (!item.isCurrent && isPresentMarker(event.target.value)) {
                    setValue(`experience.${index}.isCurrent`, true, {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                    setValue(`experience.${index}.endDate`, '', {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                  }
                }}
              />
            </div>

            <label className="mt-2 inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-2 rounded-lg px-1 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={item.isCurrent}
                onChange={(event) => {
                  const isCurrent = event.target.checked;
                  setValue(`experience.${index}.isCurrent`, isCurrent, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                  if (isCurrent) {
                    setValue(`experience.${index}.endDate`, '', {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                  }
                }}
                className="h-5 w-5 accent-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-700 focus-visible:ring-offset-2"
              />
              I currently work here
            </label>

            <div className="mt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-800">Highlights</p>
                <Button
                  variant="secondary"
                  onClick={() =>
                    updateHighlights(index, (highlights) => [...highlights, ''])
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add bullet
                </Button>
              </div>

              {item.highlights.length === 0 ? (
                <p className="mt-2 text-sm text-slate-600">
                  No bullet points yet. Add one to describe your impact.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {item.highlights.map((highlight, highlightIndex) => (
                    <div
                      key={`${item.id}-${highlightIndex}`}
                      className="flex items-start gap-2"
                    >
                      <TextAreaField
                        id={`experience-${item.id}-highlight-${highlightIndex}`}
                        label={`Highlight ${highlightIndex + 1} for ${label}`}
                        hideLabel
                        autoResize
                        rows={2}
                        value={highlight}
                        onChange={(event) =>
                          updateHighlights(index, (highlights) =>
                            highlights.map((current, currentIndex) =>
                              currentIndex === highlightIndex
                                ? event.target.value
                                : current,
                            ),
                          )
                        }
                        placeholder="Describe an achievement or responsibility"
                        containerClassName="min-w-0 flex-1"
                      />
                      <IconButton
                        variant="danger"
                        label={`Remove highlight ${highlightIndex + 1} for ${label}`}
                        onClick={() =>
                          updateHighlights(index, (highlights) =>
                            highlights.filter(
                              (_, currentIndex) =>
                                currentIndex !== highlightIndex,
                            ),
                          )
                        }
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </article>
        );
      })}

      <Button variant="secondary" onClick={addEntry}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add experience
      </Button>
    </div>
  );
}
