'use client';

import type { ReactNode } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Download,
  FileText,
  FolderGit2,
  GraduationCap,
  User,
  Wrench,
} from 'lucide-react';
import { SECTION_LABELS } from '@/lib/constants';
import { SECTION_KEYS, type CVContent, type SectionKey } from '@cv/contracts';

const SECTION_ICONS: Record<SectionKey, ReactNode> = {
  contact: <User className="h-4 w-4" aria-hidden="true" />,
  summary: <FileText className="h-4 w-4" aria-hidden="true" />,
  experience: <Briefcase className="h-4 w-4" aria-hidden="true" />,
  education: <GraduationCap className="h-4 w-4" aria-hidden="true" />,
  skills: <Wrench className="h-4 w-4" aria-hidden="true" />,
  projects: <FolderGit2 className="h-4 w-4" aria-hidden="true" />,
  additional: <BadgeCheck className="h-4 w-4" aria-hidden="true" />,
};

function sectionCount(content: CVContent, section: SectionKey): number {
  switch (section) {
    case 'contact':
      return [
        content.contact.fullName,
        content.contact.email,
        content.contact.phone,
        content.contact.location,
        content.contact.headline,
        ...content.contact.links.flatMap((link) => [link.label, link.url]),
        ...(content.contact.otherDetails ?? []),
      ].filter((value) => value.trim()).length;
    case 'summary':
      return content.summary.trim()
        ? content.summary.trim().split(/\s+/).length
        : 0;
    case 'experience':
      return content.experience.length;
    case 'education':
      return content.education.length;
    case 'skills':
      return content.skills.reduce(
        (total, group) => total + group.items.length,
        0,
      );
    case 'projects':
      return content.projects.length;
    case 'additional':
      return content.additionalSections.length;
  }
}

export function SectionNav({
  content,
  activeSection,
  onSelect,
  onGoExport,
}: {
  content: CVContent;
  activeSection: SectionKey;
  onSelect: (section: SectionKey) => void;
  onGoExport: () => void;
}) {
  return (
    <nav
      aria-label="CV sections"
      className="rounded-xl border border-slate-300 bg-white p-3"
    >
      <p className="mb-2 hidden px-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600 lg:block">
        CV sections
      </p>
      <div className="grid grid-cols-2 gap-2 lg:flex lg:flex-col">
        {SECTION_KEYS.map((section) => {
          const isActive = section === activeSection;
          const count = sectionCount(content, section);
          return (
            <button
              key={section}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelect(section)}
              className={`flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-700 focus-visible:ring-offset-2 ${
                isActive
                  ? 'border-indigo-700 bg-indigo-50 font-semibold text-indigo-900'
                  : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className={
                    isActive ? 'text-indigo-700' : 'text-slate-600'
                  }
                >
                  {SECTION_ICONS[section]}
                </span>
                <span className="truncate">{SECTION_LABELS[section]}</span>
              </span>
              <span
                className={`section-count tabular-meta shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-4 ${
                  isActive
                    ? 'border-indigo-300 bg-white text-indigo-800'
                    : 'border-slate-300 bg-slate-50 text-slate-600'
                }`}
                aria-label={`${count} items`}
              >
                {count}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onGoExport}
          className="col-span-2 mt-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-700 focus-visible:ring-offset-2 lg:col-span-1"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Preview &amp; export
        </button>
      </div>
    </nav>
  );
}
