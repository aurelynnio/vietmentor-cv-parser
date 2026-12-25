'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { Button, IconButton, TextField } from '@/components/ui/Fields';
import { createEmptyAdditionalSection, type CVContent } from '@cv/contracts';

export function AdditionalSectionsEditor() {
  const { control, register, setValue } = useFormContext<CVContent>();
  const { append, fields, remove } = useFieldArray({ control, name: 'additionalSections' });
  const sections = useWatch({ control, name: 'additionalSections' }) ?? [];

  return (
    <div className="space-y-4">
      {fields.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">
          No additional sections were found. Add certifications, languages, awards, or another
          section.
        </p>
      ) : null}
      {fields.map((field, index) => {
        const section = sections[index];
        if (!section) return null;
        return (
          <article key={field.id} className="rounded-lg border border-slate-300 bg-slate-50 p-4">
            <div className="flex items-start gap-2">
              <TextField
                id={`additional-${section.id}-title`}
                label="Section title"
                placeholder="e.g. Certifications"
                containerClassName="min-w-0 flex-1"
                {...register(`additionalSections.${index}.title` as const)}
              />
              <IconButton
                variant="danger"
                label={`Remove ${section.title || `section ${index + 1}`}`}
                className="mt-7"
                onClick={() => remove(index)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </div>
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-800">Items</p>
                <Button
                  variant="secondary"
                  onClick={() =>
                    setValue(`additionalSections.${index}.items`, [...section.items, ''], {
                      shouldDirty: true,
                    })
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add item
                </Button>
              </div>
              {section.items.map((item, itemIndex) => (
                <div
                  key={`${section.id}-item-${itemIndex}`}
                  className="mb-2 flex items-start gap-2"
                >
                  <TextField
                    id={`additional-${section.id}-item-${itemIndex}`}
                    label={`${section.title || 'Section'} item ${itemIndex + 1}`}
                    hideLabel
                    value={item}
                    onChange={(event) =>
                      setValue(
                        `additionalSections.${index}.items`,
                        section.items.map((current, currentIndex) =>
                          currentIndex === itemIndex ? event.target.value : current,
                        ),
                        { shouldDirty: true },
                      )
                    }
                    placeholder="Enter an item"
                    containerClassName="min-w-0 flex-1"
                  />
                  <IconButton
                    variant="danger"
                    label={`Remove item ${itemIndex + 1}`}
                    onClick={() =>
                      setValue(
                        `additionalSections.${index}.items`,
                        section.items.filter((_, currentIndex) => currentIndex !== itemIndex),
                        { shouldDirty: true },
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                </div>
              ))}
            </div>
          </article>
        );
      })}
      <Button variant="secondary" onClick={() => append(createEmptyAdditionalSection())}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add section
      </Button>
    </div>
  );
}
