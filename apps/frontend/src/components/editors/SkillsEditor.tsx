'use client';

import { Plus, Trash2, Wrench } from 'lucide-react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { EmptyState } from '@/components/StateViews';
import { Button, IconButton, TextField } from '@/components/ui/Fields';
import { createEmptySkillGroup, type CVContent } from '@cv/contracts';

export function SkillsEditor() {
  const { control, getValues, register, setValue } =
    useFormContext<CVContent>();
  const { append, fields, remove } = useFieldArray({
    control,
    name: 'skills',
  });
  const value = useWatch({ control, name: 'skills' }) ?? [];

  const updateItems = (
    groupIndex: number,
    update: (current: string[]) => string[],
  ) => {
    const name = `skills.${groupIndex}.items` as const;
    setValue(name, update(getValues(name)), { shouldDirty: true });
  };

  const addGroup = () => append(createEmptySkillGroup());

  if (fields.length === 0) {
    return (
      <EmptyState
        icon={<Wrench className="h-5 w-5" aria-hidden="true" />}
        title="No skill groups yet"
        description="Group your skills by category — for example Languages, Backend, or Tools — or add one simple list."
        action={
          <Button onClick={addGroup}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add skill group
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {fields.map((field, groupIndex) => {
        const group = value[groupIndex];
        if (!group) return null;

        const groupLabel =
          group.category.trim() || `group ${groupIndex + 1}`;
        return (
          <article
            key={field.id}
            className="rounded-lg border border-slate-300 bg-slate-50 p-4"
          >
            <div className="mb-3 flex items-end gap-2">
              <TextField
                id={`skill-group-${group.id}-category`}
                label="Category"
                placeholder="e.g. Languages, Backend, Tools"
                containerClassName="min-w-0 flex-1"
                {...register(`skills.${groupIndex}.category` as const)}
              />
              <IconButton
                variant="danger"
                label={`Remove skill group ${groupLabel}`}
                onClick={() => remove(groupIndex)}
                className="mb-0"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </div>

            {group.items.length === 0 ? (
              <p className="text-sm text-slate-600">
                No skills in this group yet.
              </p>
            ) : (
              <div className="space-y-2">
                {group.items.map((item, itemIndex) => (
                  <div
                    key={`${group.id}-${itemIndex}`}
                    className="flex items-start gap-2"
                  >
                    <TextField
                      id={`skill-group-${group.id}-item-${itemIndex}`}
                      label={`Skill ${itemIndex + 1} in ${groupLabel}`}
                      hideLabel
                      value={item}
                      onChange={(event) =>
                        updateItems(groupIndex, (items) =>
                          items.map((current, currentIndex) =>
                            currentIndex === itemIndex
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
                      label={`Remove skill ${item.trim() || itemIndex + 1} from ${groupLabel}`}
                      onClick={() =>
                        updateItems(groupIndex, (items) =>
                          items.filter(
                            (_, currentIndex) => currentIndex !== itemIndex,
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

            <Button
              variant="secondary"
              onClick={() => updateItems(groupIndex, (items) => [...items, ''])}
              className="mt-3"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add skill
            </Button>
          </article>
        );
      })}

      <Button variant="secondary" onClick={addGroup}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add skill group
      </Button>
    </div>
  );
}
