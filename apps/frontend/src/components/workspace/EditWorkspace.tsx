'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { ContactEditor } from '@/components/editors/ContactEditor';
import { AdditionalSectionsEditor } from '@/components/editors/AdditionalSectionsEditor';
import { EducationEditor } from '@/components/editors/EducationEditor';
import { ExperienceEditor } from '@/components/editors/ExperienceEditor';
import { ProjectsEditor } from '@/components/editors/ProjectsEditor';
import { SkillsEditor } from '@/components/editors/SkillsEditor';
import { SummaryEditor } from '@/components/editors/SummaryEditor';
import { SectionNav } from '@/components/workspace/SectionNav';
import { StatusIndicator, type SaveStatus } from '@/components/workspace/StatusIndicator';
import { Button } from '@/components/ui/Fields';
import { SECTION_LABELS } from '@/lib/constants';
import type { CVContent, CVData, SectionKey } from '@cv/contracts';
import { cvEditorSchema } from '@/lib/validation/editor-schema';

const SECTION_DESCRIPTIONS: Record<SectionKey, string> = {
  contact: 'How recruiters reach you. Empty fields are simply left out of the exported PDF.',
  summary: 'A short pitch for the top of your CV. Keep it focused on strengths and intent.',
  experience: 'Your roles, dates, and achievements. Reorder entries with the arrow buttons.',
  education:
    'Degrees, institutions, dates, GPA, and relevant details such as coursework or thesis topics.',
  skills:
    'Group skills by category so recruiters can scan them quickly. Use Add skill for each item.',
  projects: 'Personal, academic, or open-source work with links, tech stack, and highlights.',
  additional: 'Certifications, languages, awards, publications, and other sections from your CV.',
};

interface EditWorkspaceProps {
  data: CVData;
  activeSection: SectionKey;
  saveStatus: SaveStatus;
  savedAt: string | null;
  onSelectSection: (section: SectionKey) => void;
  onContentChange: (content: CVContent) => void;
  onUploadNew: () => void;
  onGoExport: () => void;
}

function getContent(data: CVData): CVContent {
  return {
    contact: data.contact,
    summary: data.summary,
    experience: data.experience,
    education: data.education,
    skills: data.skills,
    projects: data.projects,
    additionalSections: data.additionalSections,
  };
}

function isSameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (typeof left !== 'object' || left === null || typeof right !== 'object' || right === null) {
    return false;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    return left.every((value, index) => isSameValue(value, right[index]));
  }
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord);
  if (leftKeys.length !== Object.keys(rightRecord).length) return false;
  return leftKeys.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(rightRecord, key) &&
      isSameValue(leftRecord[key], rightRecord[key]),
  );
}

export function EditWorkspace({
  data,
  activeSection,
  saveStatus,
  savedAt,
  onSelectSection,
  onContentChange,
  onUploadNew,
  onGoExport,
}: EditWorkspaceProps) {
  const content = useMemo(() => getContent(data), [data]);
  const form = useForm<CVContent>({
    defaultValues: content,
    resolver: zodResolver(cvEditorSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
  });
  const { getValues, reset } = form;
  useWatch({ control: form.control });
  const watchedContent = getValues();
  const onContentChangeRef = useRef(onContentChange);
  // So sánh cấu trúc với bản chụp thay vì JSON.stringify toàn bộ CV mỗi lần gõ.
  const lastEmittedContent = useRef<CVContent>(structuredClone(content));

  useEffect(() => {
    onContentChangeRef.current = onContentChange;
  }, [onContentChange]);

  useEffect(() => {
    const current = getValues();
    if (
      !isSameValue(content, current) &&
      !isSameValue(content, lastEmittedContent.current)
    ) {
      lastEmittedContent.current = structuredClone(content);
      reset(content);
    }
  }, [content, getValues, reset]);

  useEffect(() => {
    // Read the latest form values instead of the render snapshot: when the
    // reset effect above runs in this same commit, the snapshot is stale and
    // would otherwise emit the previous content back to the parent.
    const latest = getValues();
    if (isSameValue(latest, lastEmittedContent.current)) return;

    lastEmittedContent.current = structuredClone(latest);
    onContentChangeRef.current(latest);
  }, [watchedContent, getValues]);

  const renderEditor = () => {
    switch (activeSection) {
      case 'contact':
        return (
          <ContactEditor
            value={watchedContent.contact}
            onChange={(contact) =>
              form.setValue('contact', contact, {
                shouldDirty: true,
                shouldValidate: true,
              })
            }
          />
        );
      case 'summary':
        return (
          <SummaryEditor
            value={watchedContent.summary}
            onChange={(summary) => form.setValue('summary', summary, { shouldDirty: true })}
          />
        );
      case 'experience':
        return <ExperienceEditor />;
      case 'education':
        return <EducationEditor />;
      case 'skills':
        return <SkillsEditor />;
      case 'projects':
        return <ProjectsEditor />;
      case 'additional':
        return <AdditionalSectionsEditor />;
    }
  };

  return (
    <FormProvider {...form}>
      <div className="space-y-4">
        <div className="edit-filebar flex flex-col gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="eyebrow">Step 03 · Edit</p>
            <p className="mt-0.5 break-all text-sm font-medium text-slate-800">
              {data.meta.fileName}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <StatusIndicator status={saveStatus} savedAt={savedAt} />
            <Button variant="secondary" onClick={onUploadNew} className="w-full sm:w-auto">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Upload new CV
            </Button>
          </div>
        </div>

        <div className="grid items-start gap-4 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-5">
          <div className="min-w-0 lg:sticky lg:top-6">
            <SectionNav
              content={data}
              activeSection={activeSection}
              onSelect={onSelectSection}
              onGoExport={onGoExport}
            />
          </div>

          <section
            aria-labelledby="editor-heading"
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-6"
          >
            <div className="mb-5 border-b border-slate-200 pb-5">
              <h2
                id="editor-heading"
                className="text-xl font-semibold tracking-[-0.025em] text-slate-900"
              >
                {SECTION_LABELS[activeSection]}
              </h2>
              <p className="mt-1.5 max-w-[68ch] text-sm leading-6 text-slate-500">
                {SECTION_DESCRIPTIONS[activeSection]}
              </p>
            </div>
            <div className="max-w-[780px]">{renderEditor()}</div>
          </section>
        </div>
      </div>
    </FormProvider>
  );
}
