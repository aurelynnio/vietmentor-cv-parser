'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EditWorkspace } from '@/components/workspace/EditWorkspace';
import { ExportPanel } from '@/components/pdf/ExportPanel';
import { ReviewPanel } from '@/components/workspace/ReviewPanel';
import { LoadingWorkspace } from '@/components/ui/StateViews';
import type { SaveStatus } from '@/components/workspace/StatusIndicator';
import { StepIndicator } from '@/components/workspace/StepIndicator';
import { UploadPanel } from '@/components/UploadPanel';
import type { CVContent, CVData, SectionKey } from '@cv/contracts';
import { clearState, loadState, saveState } from '@/lib/storage';
import type { WorkflowStep } from '@/lib/workflow';
import { warmBackendApi } from '@/lib/api/backend-api';

interface WorkspaceState {
  data: CVData | null;
  activeStep: WorkflowStep;
  activeSection: SectionKey;
  saveStatus: SaveStatus;
  savedAt: string | null;
}

const emptySubscribe = () => () => {};

function createEmptyWorkspaceState(): WorkspaceState {
  return {
    data: null,
    activeStep: 'upload',
    activeSection: 'contact',
    saveStatus: 'idle',
    savedAt: null,
  };
}

function getInitialWorkspaceState(): WorkspaceState {
  const saved = loadState();
  if (!saved) {
    return createEmptyWorkspaceState();
  }

  return {
    data: saved.data,
    activeStep: saved.activeStep === 'upload' ? 'review' : saved.activeStep,
    activeSection: saved.activeSection ?? 'contact',
    saveStatus: 'saved',
    savedAt: saved.savedAt,
  };
}

function CvWorkspace() {
  const [state, setState] = useState<WorkspaceState>(getInitialWorkspaceState);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);

  const latestRef = useRef(state);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void warmBackendApi();
  }, []);

  useEffect(() => {
    latestRef.current = state;
  }, [state]);

  // Flush the latest saved CV on pagehide so a fast tab close/reload never loses edits.
  useEffect(() => {
    const handlePageHide = () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const current = latestRef.current;
      if (!current.data) return;
      saveState({
        data: current.data,
        activeStep: current.activeStep,
        activeSection: current.activeSection,
      });
    };

    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, []);

  const commitState = (nextData: CVData, nextStep: WorkflowStep, nextSection: SectionKey) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    const nextState: WorkspaceState = {
      data: nextData,
      activeStep: nextStep,
      activeSection: nextSection,
      saveStatus: 'saving',
      savedAt: latestRef.current.savedAt,
    };
    latestRef.current = nextState;
    setState(nextState);
    saveTimerRef.current = setTimeout(() => {
      if (latestRef.current.data !== nextData) return;
      const ok = saveState({ data: nextData, activeStep: nextStep, activeSection: nextSection });
      const savedAt = ok ? new Date().toISOString() : latestRef.current.savedAt;
      const completed: WorkspaceState = {
        ...latestRef.current,
        saveStatus: ok ? 'saved' : 'error',
        savedAt,
      };
      latestRef.current = completed;
      setState(completed);
    }, 500);
  };

  const handleParsed = (parsedData: CVData) => {
    commitState(parsedData, 'review', 'contact');
  };

  const handleNavigate = (step: WorkflowStep) => {
    if (step === 'upload') {
      if (state.data) setConfirmReplaceOpen(true);
      return;
    }
    if (!state.data) return;
    commitState(state.data, step, state.activeSection);
  };

  const handleEditSection = (section: SectionKey) => {
    if (!state.data) return;
    commitState(state.data, 'edit', section);
  };

  const handleSelectSection = (section: SectionKey) => {
    if (!state.data) return;
    commitState(state.data, 'edit', section);
  };

  const handleContentChange = (content: CVContent) => {
    if (!state.data) return;
    const nextData: CVData = {
      ...content,
      meta: state.data.meta,
    };
    commitState(nextData, 'edit', state.activeSection);
  };

  const handleConfirmReplace = () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    clearState();
    const nextState = createEmptyWorkspaceState();
    // Cập nhật ref đồng bộ để pagehide ngay sau khi xoá không ghi đè lại draft cũ.
    latestRef.current = nextState;
    setConfirmReplaceOpen(false);
    setState(nextState);
  };

  const hasData = state.data !== null;

  return (
    <div className="workspace-flow space-y-5">
      <section className="workflow-frame">
        <StepIndicator
          currentStep={state.activeStep}
          hasData={hasData}
          onNavigate={handleNavigate}
        />
      </section>

      {state.activeStep === 'upload' || !state.data ? (
        <UploadPanel onParsed={handleParsed} />
      ) : state.activeStep === 'review' ? (
        <ReviewPanel
          data={state.data}
          onEditSection={handleEditSection}
          onStartEditing={() => handleNavigate('edit')}
          onContinueToExport={() => handleNavigate('export')}
          onUploadNew={() => setConfirmReplaceOpen(true)}
        />
      ) : state.activeStep === 'edit' ? (
        <EditWorkspace
          data={state.data}
          activeSection={state.activeSection}
          saveStatus={state.saveStatus}
          savedAt={state.savedAt}
          onSelectSection={handleSelectSection}
          onContentChange={handleContentChange}
          onUploadNew={() => setConfirmReplaceOpen(true)}
          onGoExport={() => handleNavigate('export')}
        />
      ) : (
        <ExportPanel
          data={state.data}
          onEditSection={handleEditSection}
          onBackToEdit={() => handleNavigate('edit')}
          onUploadNew={() => setConfirmReplaceOpen(true)}
        />
      )}

      <ConfirmDialog
        open={confirmReplaceOpen}
        title="Upload a new CV?"
        description="This will replace your current parsed CV and clear any edits saved in this browser."
        confirmLabel="Replace CV"
        onConfirm={handleConfirmReplace}
        onCancel={() => setConfirmReplaceOpen(false)}
      />
    </div>
  );
}

export default function HomePage() {
  // Delay reading localStorage until client mount without calling setState inside an effect.
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  return (
    <div className="cv-app app-shell flex min-h-screen flex-col">
      <main className="page-main mx-auto w-full max-w-[920px] flex-1 px-4 py-6 sm:px-6 sm:py-9 lg:px-8">
        <h1 className="sr-only">CV Studio</h1>
        <div id="workspace-note">{isClient ? <CvWorkspace /> : <LoadingWorkspace />}</div>
      </main>
    </div>
  );
}
