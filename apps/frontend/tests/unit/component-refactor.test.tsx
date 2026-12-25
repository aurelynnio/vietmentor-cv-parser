// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EducationEditor } from '@/components/editors/EducationEditor';
import { ExperienceEditor } from '@/components/editors/ExperienceEditor';
import { ProjectsEditor } from '@/components/editors/ProjectsEditor';
import { SkillsEditor } from '@/components/editors/SkillsEditor';
import { UploadPanel } from '@/components/UploadPanel';
import {
  DATE_FORMAT_HINT,
  createEmptyContent,
  createEmptyEducation,
  createEmptyExperience,
  createEmptyProject,
  FILE_ERROR_MESSAGES,
  MAX_FILE_SIZE,
  type CVContent,
} from '@cv/contracts';
import { cvEditorSchema } from '@/lib/schema';

afterEach(() => cleanup());

function FormSnapshot() {
  const { control } = useFormContext<CVContent>();
  const content = useWatch({ control });
  return <output data-testid="form-snapshot">{JSON.stringify(content)}</output>;
}

function EditorHarness({
  children,
  initial = createEmptyContent(),
}: {
  children: ReactNode;
  initial?: CVContent;
}) {
  const form = useForm<CVContent>({ defaultValues: initial });
  return (
    <FormProvider {...form}>
      <FormSnapshot />
      {children}
    </FormProvider>
  );
}

function ValidatedEditorHarness({
  children,
  initial = createEmptyContent(),
}: {
  children: ReactNode;
  initial?: CVContent;
}) {
  const form = useForm<CVContent>({
    defaultValues: initial,
    resolver: zodResolver(cvEditorSchema),
  });
  return (
    <FormProvider {...form}>
      <button type="button" onClick={() => void form.trigger()}>
        Validate form
      </button>
      {children}
    </FormProvider>
  );
}

function ConfirmHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open confirm
      </button>
      <ConfirmDialog
        open={open}
        title="Remove this CV?"
        description="This action cannot be undone."
        confirmLabel="Remove"
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

describe('library-backed upload, dialog, and form controls', () => {
  it('uses useFieldArray for experience add, move, and remove while keeping highlights editable', async () => {
    const initial = createEmptyContent();
    initial.experience = [
      {
        id: 'first',
        role: 'First role',
        company: '',
        location: '',
        startDate: '',
        endDate: '',
        isCurrent: false,
        highlights: ['Initial bullet'],
      },
      {
        id: 'second',
        role: 'Second role',
        company: '',
        location: '',
        startDate: '',
        endDate: '',
        isCurrent: false,
        highlights: [],
      },
    ];

    render(
      <EditorHarness initial={initial}>
        <ExperienceEditor />
      </EditorHarness>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Move Second role up' }));
    await waitFor(() => {
      const roles = screen.getAllByLabelText('Role') as HTMLInputElement[];
      expect(roles.map((role) => role.value)).toEqual([
        'Second role',
        'First role',
      ]);
    });

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Add bullet' })[1],
    );
    fireEvent.change(screen.getByLabelText('Highlight 2 for First role'), {
      target: { value: 'Updated bullet' },
    });
    await waitFor(() => {
      const snapshot = JSON.parse(
        screen.getByTestId('form-snapshot').textContent ?? '{}',
      ) as CVContent;
      expect(snapshot.experience[1].highlights).toEqual([
        'Initial bullet',
        'Updated bullet',
      ]);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove First role' }));
    expect(screen.getAllByLabelText('Role')).toHaveLength(1);
  });

  it('uses useFieldArray for education entries', () => {
    render(
      <EditorHarness>
        <EducationEditor />
      </EditorHarness>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add education' }));
    expect(screen.getByLabelText('Institution')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove education entry' }));
    expect(screen.queryByLabelText('Institution')).toBeNull();
  });

  it('uses useFieldArray for skill groups and keeps string skill items in the existing editor flow', async () => {
    render(
      <EditorHarness>
        <SkillsEditor />
      </EditorHarness>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add skill group' }));
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'Languages' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add skill' }));
    fireEvent.change(screen.getByLabelText('Skill 1 in Languages'), {
      target: { value: 'TypeScript' },
    });

    await waitFor(() => {
      const snapshot = JSON.parse(
        screen.getByTestId('form-snapshot').textContent ?? '{}',
      ) as CVContent;
      expect(snapshot.skills).toMatchObject([
        { category: 'Languages', items: ['TypeScript'] },
      ]);
    });
  });

  it('uses useFieldArray for project entries', () => {
    render(
      <EditorHarness>
        <ProjectsEditor />
      </EditorHarness>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add project' }));
    expect(screen.getByLabelText('Project name')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove project entry' }));
    expect(screen.queryByLabelText('Project name')).toBeNull();
  });

  it('shows the same end-date helper guidance on project entries as on experience and education', async () => {
    const initial = createEmptyContent();
    initial.projects = [{ ...createEmptyProject(), id: 'project-1', name: 'CV tool' }];
    render(
      <EditorHarness initial={initial}>
        <ProjectsEditor />
      </EditorHarness>,
    );

    expect(screen.getByText('Leave empty if unknown, or type Present.')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('This project is ongoing'));
    await waitFor(() => {
      expect(
        screen.getByText('Current project — shown as Present in the export.'),
      ).toBeTruthy();
    });
  });

  it('shows start-date validation errors on the start field for each editor', async () => {
    const initial = createEmptyContent();
    initial.experience = [
      { ...createEmptyExperience(), id: 'exp-1', startDate: 'sometime' },
    ];
    initial.education = [
      { ...createEmptyEducation(), id: 'edu-1', startDate: 'sometime' },
    ];
    initial.projects = [
      { ...createEmptyProject(), id: 'proj-1', name: 'CV tool', startDate: 'sometime' },
    ];
    render(
      <ValidatedEditorHarness initial={initial}>
        <ExperienceEditor />
        <EducationEditor />
        <ProjectsEditor />
      </ValidatedEditorHarness>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Validate form' }));
    await waitFor(() => {
      expect(screen.getAllByText(DATE_FORMAT_HINT)).toHaveLength(3);
    });
    const startInputs = screen.getAllByLabelText('Start date');
    expect(startInputs).toHaveLength(3);
    for (const input of startInputs) {
      expect(input.getAttribute('aria-invalid')).toBe('true');
    }
  });

  it('exposes the upload dropzone as a button for assistive technology', () => {
    render(<UploadPanel onParsed={() => {}} />);
    expect(
      screen.getByRole('button', { name: /drop your cv here/i }),
    ).toBeTruthy();
  });

  it('reports a rejected non-PDF through the existing file validation message', async () => {
    const { container } = render(<UploadPanel onParsed={() => {}} />);
    const input = container.querySelector('input[type="file"]');
    expect(input).toBeTruthy();

    fireEvent.change(input as HTMLInputElement, {
      target: {
        files: [new File(['not a pdf'], 'resume.txt', { type: 'text/plain' })],
      },
    });

    await waitFor(() => {
      expect(screen.getByText(FILE_ERROR_MESSAGES.INVALID_FILE_TYPE)).toBeTruthy();
    });
  });

  it('rejects a file over the dropzone size limit before parsing', async () => {
    const { container } = render(<UploadPanel onParsed={() => {}} />);
    const input = container.querySelector('input[type="file"]');
    expect(input).toBeTruthy();
    expect((input as HTMLInputElement).multiple).toBe(false);

    fireEvent.change(input as HTMLInputElement, {
      target: {
        files: [new File([new Uint8Array(MAX_FILE_SIZE + 1)], 'large.pdf', { type: 'application/pdf' })],
      },
    });

    await waitFor(() => {
      expect(screen.getByText(FILE_ERROR_MESSAGES.FILE_TOO_LARGE)).toBeTruthy();
    });
  });

  it('closes on Escape and restores focus to the control that opened the dialog', async () => {
    render(<ConfirmHarness />);
    const trigger = screen.getByRole('button', { name: 'Open confirm' });
    trigger.focus();
    fireEvent.click(trigger);
    await screen.findByRole('dialog', { name: 'Remove this CV?' });

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });
  });
});
