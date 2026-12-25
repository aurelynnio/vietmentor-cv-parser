'use client';

import { FolderGit2, Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useFormContext, useFormState, useWatch } from 'react-hook-form';
import { EmptyState } from '@/components/StateViews';
import { Button, IconButton, TextAreaField, TextField } from '@/components/ui/Fields';
import { createEmptyProject, type CVContent } from '@cv/contracts';
import { isPresentMarker } from '@/lib/date-utils';

export function ProjectsEditor() {
  const { control, getValues, register, setValue } =
    useFormContext<CVContent>();
  const { errors } = useFormState({ control, name: 'projects', exact: false });
  const { append, fields, remove } = useFieldArray({
    control,
    name: 'projects',
  });
  const value = useWatch({ control, name: 'projects' }) ?? [];

  const updateTechnologies = (
    entryIndex: number,
    update: (current: string[]) => string[],
  ) => {
    const name = `projects.${entryIndex}.technologies` as const;
    setValue(name, update(getValues(name)), { shouldDirty: true });
  };

  const updateHighlights = (
    entryIndex: number,
    update: (current: string[]) => string[],
  ) => {
    const name = `projects.${entryIndex}.highlights` as const;
    setValue(name, update(getValues(name)), { shouldDirty: true });
  };

  const addEntry = () => append(createEmptyProject());

  if (fields.length === 0) {
    return (
      <EmptyState
        icon={<FolderGit2 className="h-5 w-5" aria-hidden="true" />}
        title="No projects yet"
        description="Showcase personal, academic, or open-source work with links, tech stack, and highlights."
        action={
          <Button onClick={addEntry}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add project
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

        const startDateError = errors.projects?.[index]?.startDate?.message;
        const dateError = errors.projects?.[index]?.endDate?.message;
        const urlError = errors.projects?.[index]?.url?.message;
        const label = item.name.trim() || 'project entry';
        const endDateRegistration = register(`projects.${index}.endDate` as const);

        return (
          <article
            key={field.id}
            className="rounded-lg border border-slate-300 bg-slate-50 p-4"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Project {index + 1}
              </p>
              <IconButton
                variant="danger"
                label={`Remove ${label}`}
                onClick={() => remove(index)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id={`project-${item.id}-name`}
                label="Project name"
                placeholder="e.g. CV Insight"
                {...register(`projects.${index}.name` as const)}
              />
              <TextField
                id={`project-${item.id}-role`}
                label="Role"
                placeholder="e.g. Full-stack Developer"
                {...register(`projects.${index}.role` as const)}
              />
              <TextField
                id={`project-${item.id}-url`}
                label="Project URL"
                placeholder="github.com/username/project"
                error={urlError}
                helper="Optional. Bare domains are accepted."
                containerClassName="sm:col-span-2"
                {...register(`projects.${index}.url` as const)}
              />
              <TextField
                id={`project-${item.id}-start`}
                label="Start date"
                placeholder="e.g. 2023 or Jan 2023"
                error={startDateError}
                {...register(`projects.${index}.startDate` as const)}
              />
              <TextField
                id={`project-${item.id}-end`}
                label="End date"
                disabled={item.isCurrent}
                placeholder={item.isCurrent ? 'Present' : 'e.g. 2024 or Present'}
                error={dateError}
                helper={
                  item.isCurrent
                    ? 'Current project — shown as Present in the export.'
                    : 'Leave empty if unknown, or type Present.'
                }
                {...endDateRegistration}
                onBlur={(event) => {
                  endDateRegistration.onBlur(event);
                  if (!item.isCurrent && isPresentMarker(event.target.value)) {
                    setValue(`projects.${index}.isCurrent`, true, { shouldDirty: true, shouldValidate: true });
                    setValue(`projects.${index}.endDate`, '', { shouldDirty: true, shouldValidate: true });
                  }
                }}
              />
            </div>

            <label className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-slate-800">
              <input type="checkbox" checked={item.isCurrent} onChange={(event) => {
                const isCurrent = event.target.checked;
                setValue(`projects.${index}.isCurrent`, isCurrent, { shouldDirty: true, shouldValidate: true });
                if (isCurrent) setValue(`projects.${index}.endDate`, '', { shouldDirty: true, shouldValidate: true });
              }} className="h-5 w-5 accent-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-700 focus-visible:ring-offset-2" />
              This project is ongoing
            </label>

            <TextAreaField
              id={`project-${item.id}-description`}
              label="Description"
              rows={3}
              placeholder="Briefly describe the project"
              className="min-h-20 max-h-[70vh]"
              containerClassName="mt-4"
              {...register(`projects.${index}.description` as const)}
            />

            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-800">Technologies</p>
                <Button
                  variant="secondary"
                  onClick={() =>
                    updateTechnologies(index, (items) => [...items, ''])
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add technology
                </Button>
              </div>

              {item.technologies.length === 0 ? (
                <p className="mt-2 text-sm text-slate-600">
                  No technologies listed yet.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {item.technologies.map((tech, techIndex) => (
                    <div
                      key={`${item.id}-tech-${techIndex}`}
                      className="flex items-start gap-2"
                    >
                      <TextField
                        id={`project-${item.id}-tech-${techIndex}`}
                        label={`Technology ${techIndex + 1} for ${label}`}
                        hideLabel
                        value={tech}
                        onChange={(event) =>
                          updateTechnologies(index, (items) =>
                            items.map((current, currentIndex) =>
                              currentIndex === techIndex
                                ? event.target.value
                                : current,
                            ),
                          )
                        }
                        placeholder="e.g. TypeScript"
                        containerClassName="min-w-0 flex-1"
                      />
                      <IconButton
                        variant="danger"
                        label={`Remove technology ${tech.trim() || techIndex + 1} from ${label}`}
                        onClick={() =>
                          updateTechnologies(index, (items) =>
                            items.filter(
                              (_, currentIndex) => currentIndex !== techIndex,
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

            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-800">Highlights</p>
                <Button
                  variant="secondary"
                  onClick={() =>
                    updateHighlights(index, (items) => [...items, ''])
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add bullet
                </Button>
              </div>

              {item.highlights.length === 0 ? (
                <p className="mt-2 text-sm text-slate-600">
                  No bullet points yet. Add one to describe the project.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {item.highlights.map((highlight, highlightIndex) => (
                    <div
                      key={`${item.id}-highlight-${highlightIndex}`}
                      className="flex items-start gap-2"
                    >
                      <TextAreaField
                        id={`project-${item.id}-highlight-${highlightIndex}`}
                        label={`Highlight ${highlightIndex + 1} for ${label}`}
                        hideLabel
                        autoResize
                        rows={2}
                        value={highlight}
                        onChange={(event) =>
                          updateHighlights(index, (items) =>
                            items.map((current, currentIndex) =>
                              currentIndex === highlightIndex
                                ? event.target.value
                                : current,
                            ),
                          )
                        }
                        placeholder="Describe what you built and the result"
                        containerClassName="min-w-0 flex-1"
                      />
                      <IconButton
                        variant="danger"
                        label={`Remove highlight ${highlightIndex + 1} for ${label}`}
                        onClick={() =>
                          updateHighlights(index, (items) =>
                            items.filter(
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
        Add project
      </Button>
    </div>
  );
}
