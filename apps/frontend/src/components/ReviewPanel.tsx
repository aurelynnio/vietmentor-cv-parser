'use client';

import type { ReactNode } from 'react';
import {
  BadgeCheck,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  FileText,
  FolderGit2,
  GraduationCap,
  Pencil,
  RefreshCw,
  User,
  Wrench,
} from 'lucide-react';
import { AlertBanner } from '@/components/StateViews';
import { Button } from '@/components/ui/Fields';
import { SECTION_LABELS } from '@/lib/constants';
import { formatFileSize } from '@/lib/file-validation';
import { SECTION_KEYS, type CVData, type ParserUsed, type SectionKey } from '@cv/contracts';

const SECTION_ICONS: Record<SectionKey, ReactNode> = {
  contact: <User className="h-4 w-4" aria-hidden="true" />,
  summary: <FileText className="h-4 w-4" aria-hidden="true" />,
  experience: <Briefcase className="h-4 w-4" aria-hidden="true" />,
  education: <GraduationCap className="h-4 w-4" aria-hidden="true" />,
  skills: <Wrench className="h-4 w-4" aria-hidden="true" />,
  projects: <FolderGit2 className="h-4 w-4" aria-hidden="true" />,
  additional: <BadgeCheck className="h-4 w-4" aria-hidden="true" />,
};

const PARSER_LABELS: Record<
  ParserUsed,
  { label: string; className: string }
> = {
  rules: {
    label: 'Rule-based',
    className: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  },
  groq: {
    label: 'AI-assisted',
    className: 'border-indigo-300 bg-indigo-50 text-indigo-800',
  },
  'groq+rules': {
    label: 'AI-assisted + rules',
    className: 'border-indigo-300 bg-indigo-50 text-indigo-800',
  },
  'rules-fallback': {
    label: 'Rule-based fallback',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
  },
};

function filledCount(values: Array<string | undefined>): number {
  return values.filter((value) => value && value.trim()).length;
}

function getSectionCount(data: CVData, section: SectionKey): number {
  switch (section) {
    case 'contact':
      return filledCount([
        data.contact.fullName,
        data.contact.email,
        data.contact.phone,
        data.contact.location,
        data.contact.headline,
        ...data.contact.links.flatMap((link) => [link.label, link.url]),
        ...(data.contact.otherDetails ?? []),
      ]);
    case 'summary':
      return data.summary.trim()
        ? data.summary.trim().split(/\s+/).length
        : 0;
    case 'experience':
      return data.experience.length;
    case 'education':
      return data.education.length;
    case 'skills':
      return data.skills.reduce((total, group) => total + group.items.length, 0);
    case 'projects':
      return data.projects.length;
    case 'additional':
      return data.additionalSections.length;
  }
}

function countLabel(section: SectionKey, count: number): string {
  if (count === 0) return 'Empty';
  if (section === 'summary') return `${count} word${count === 1 ? '' : 's'}`;
  if (section === 'contact') return `${count} detail${count === 1 ? '' : 's'}`;
  if (section === 'skills') return `${count} skill${count === 1 ? '' : 's'}`;
  return `${count} entr${count === 1 ? 'y' : 'ies'}`;
}

function SectionPreview({
  data,
  section,
}: {
  data: CVData;
  section: SectionKey;
}) {
  switch (section) {
    case 'contact': {
      const lines = [
        data.contact.fullName,
        data.contact.email,
        data.contact.phone,
        data.contact.location,
      ].filter((value) => value && value.trim());
      if (lines.length === 0) return null;
      return (
        <div className="space-y-1 text-sm text-slate-700">
          {lines.slice(0, 3).map((line, index) => (
            <p
              key={`${line}-${index}`}
              className={`break-words ${index === 0 ? 'font-semibold text-slate-900' : ''}`}
            >
              {line}
            </p>
          ))}
          {lines.length > 3 ? (
            <p className="text-xs text-slate-600">+{lines.length - 3} more</p>
          ) : null}
        </div>
      );
    }
    case 'summary':
      return data.summary.trim() ? (
        <p className="line-clamp-4 break-words text-sm leading-6 text-slate-700">
          {data.summary}
        </p>
      ) : null;
    case 'experience': {
      if (data.experience.length === 0) return null;
      return (
        <ul className="space-y-1.5 text-sm text-slate-700">
          {data.experience.slice(0, 2).map((item) => (
            <li key={item.id} className="break-words">
              <span className="font-medium text-slate-900">
                {item.role || 'Untitled role'}
              </span>
              {item.company ? ` · ${item.company}` : ''}
            </li>
          ))}
          {data.experience.length > 2 ? (
            <li className="text-xs text-slate-600">
              +{data.experience.length - 2} more
            </li>
          ) : null}
        </ul>
      );
    }
    case 'education': {
      if (data.education.length === 0) return null;
      return (
        <ul className="space-y-1.5 text-sm text-slate-700">
          {data.education.slice(0, 2).map((item) => (
            <li key={item.id} className="break-words">
              <span className="font-medium text-slate-900">
                {item.institution || 'Untitled education'}
              </span>
              {item.degree ? ` · ${item.degree}` : ''}
            </li>
          ))}
          {data.education.length > 2 ? (
            <li className="text-xs text-slate-600">
              +{data.education.length - 2} more
            </li>
          ) : null}
        </ul>
      );
    }
    case 'skills': {
      if (data.skills.length === 0) return null;
      return (
        <div className="space-y-1.5 text-sm text-slate-700">
          {data.skills.slice(0, 3).map((group) => (
            <p key={group.id} className="break-words">
              <span className="font-medium text-slate-900">
                {group.category || 'General'}:
              </span>{' '}
              {group.items.join(', ') || 'No items yet'}
            </p>
          ))}
          {data.skills.length > 3 ? (
            <p className="text-xs text-slate-600">
              +{data.skills.length - 3} more groups
            </p>
          ) : null}
        </div>
      );
    }
    case 'projects': {
      if (data.projects.length === 0) return null;
      return (
        <ul className="space-y-1.5 text-sm text-slate-700">
          {data.projects.slice(0, 2).map((item) => (
            <li key={item.id} className="break-words">
              <span className="font-medium text-slate-900">
                {item.name || 'Untitled project'}
              </span>
              {item.role ? ` · ${item.role}` : ''}
            </li>
          ))}
          {data.projects.length > 2 ? (
            <li className="text-xs text-slate-600">
              +{data.projects.length - 2} more
            </li>
          ) : null}
        </ul>
      );
    }
    case 'additional': {
      if (data.additionalSections.length === 0) return null;
      return <ul className="space-y-2 text-sm text-slate-700">{data.additionalSections.slice(0, 3).map((section) => <li key={section.id} className="break-words"><span className="font-medium text-slate-900">{section.title || 'Additional information'}:</span> {section.items.slice(0, 2).join(' · ')}</li>)}</ul>;
    }
  }
}

interface ReviewPanelProps {
  data: CVData;
  onEditSection: (section: SectionKey) => void;
  onStartEditing: () => void;
  onContinueToExport: () => void;
  onUploadNew: () => void;
}

export function ReviewPanel({
  data,
  onEditSection,
  onStartEditing,
  onContinueToExport,
  onUploadNew,
}: ReviewPanelProps) {
  const parser = PARSER_LABELS[data.meta.method];
  const parsedAt = new Date(data.meta.parsedAt);
  const parsedAtLabel = Number.isNaN(parsedAt.getTime())
    ? ''
    : parsedAt.toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      });

  return (
    <div className="space-y-5">
      <section className="review-intro rounded-xl border border-slate-300 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="eyebrow">Step 02 · Review</p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Review parsed sections
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-slate-600">
              Here is what we found in your PDF. Check each section, then fix
              anything that needs attention.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={onUploadNew}
            className="w-full sm:w-auto"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Upload new CV
          </Button>
        </div>

        <div className="tabular-meta mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <FileText className="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
            <span className="break-all font-medium text-slate-900">
              {data.meta.fileName}
            </span>
          </span>
          <span className="whitespace-nowrap">
            {formatFileSize(data.meta.fileSize)}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-semibold ${parser.className}`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {parser.label}
          </span>
          {parsedAtLabel ? (
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Parsed {parsedAtLabel}
            </span>
          ) : null}
        </div>

        {data.meta.warnings.length > 0 ? (
          <AlertBanner
            tone="warning"
            title="Please double-check these notes"
            className="mt-4"
          >
            <ul className="list-disc space-y-1 pl-4">
              {data.meta.warnings.map((warning, index) => (
                <li key={`${warning}-${index}`} className="break-words">
                  {warning}
                </li>
              ))}
            </ul>
          </AlertBanner>
        ) : null}
      </section>

      <section aria-label="Parsed CV sections">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {SECTION_KEYS.map((section) => {
            const count = getSectionCount(data, section);
            const isEmpty = count === 0;
            return (
              <article
                key={section}
                className="review-card flex min-w-0 flex-col rounded-xl border border-slate-300 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="review-section-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-indigo-700">
                      {SECTION_ICONS[section]}
                    </span>
                    <h3 className="truncate text-sm font-semibold text-slate-900">
                      {SECTION_LABELS[section]}
                    </h3>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${
                      isEmpty
                        ? 'border-slate-300 bg-slate-50 text-slate-600'
                        : 'border-indigo-300 bg-indigo-50 text-indigo-800'
                    }`}
                  >
                    {countLabel(section, count)}
                  </span>
                </div>

                <div className="mt-3 min-h-[72px] flex-1">
                  {isEmpty ? (
                    <p className="text-sm leading-6 text-slate-600">
                      Not detected in this PDF. You can add it manually in the
                      editor.
                    </p>
                  ) : (
                    <SectionPreview data={data} section={section} />
                  )}
                  {data.meta.sectionReview.find((flag) => flag.section === section)?.needsReview ? <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-900"><p className="font-semibold">Needs review</p><ul className="mt-1 list-disc space-y-0.5 pl-4">{data.meta.sectionReview.find((flag) => flag.section === section)?.reasons.map((reason, index) => <li key={`${section}-${index}`}>{reason}</li>)}</ul></div> : null}
                </div>

                <Button
                  variant="secondary"
                  onClick={() => onEditSection(section)}
                  aria-label={`Edit ${SECTION_LABELS[section]}`}
                  className="mt-4 w-full"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  {isEmpty ? `Add ${SECTION_LABELS[section].toLowerCase()}` : 'Edit section'}
                </Button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="review-next flex flex-col gap-3 rounded-xl border border-slate-300 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">
            Ready to refine your CV?
          </p>
          <p className="mt-0.5 text-sm text-slate-600">
            Changes save automatically in this browser.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            variant="secondary"
            onClick={onContinueToExport}
            className="w-full sm:w-auto"
          >
            Continue to export
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button onClick={onStartEditing} className="w-full sm:w-auto">
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Start editing
          </Button>
        </div>
      </section>
    </div>
  );
}
