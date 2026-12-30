/**
 * Main local-first Simulation Workbench Shell.
 * No sign-up, no sign-in, no account menus, no LLM widgets.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  FolderOpen,
  HelpCircle,
  Play,
  Save,
  Upload,
} from 'lucide-react';
import type { FlowPlaybackVisualState } from '../domain/flowAdapter';
import type { TemplateMetadata } from '../domain/templates';
import type {
  BusinessModel,
  ProjectRecord,
  ScenarioConfig,
  SimulationResult,
  SimulationStatus,
} from '../domain/types';
import { validateModel } from '../domain/validation';
import {
  compilePlaybackTimeline,
  getFrameIntervalMs,
  type PlaybackSpeed,
  type PlaybackTimeline,
} from '../engine/playback';
import {
  createSimulationSession,
  runBatchExperiment,
  runSimulation,
  type SimulationSession,
} from '../engine/simulator';
import { csvEventHistoryExportAdapter } from '../integrations/boundary';
import {
  hasSeenOnboardingTour,
  markOnboardingTourSeen,
  ONBOARDING_TOUR_STEPS,
} from '../onboarding/tourSteps';
import { downloadTextFile } from '../utils/format';
import { CompareView } from './CompareView';
import { ImportExportModal, ProjectsModal } from './Modals';
import { ModelBuilderView } from './ModelBuilderView';
import { OnboardingTour } from './OnboardingTour';
import { ResultsView } from './ResultsView';
import { ScenarioRunView } from './ScenarioRunView';
import { SimulationPlaybackBar } from './SimulationPlaybackBar';

type WorkspaceTab = 'builder' | 'scenario' | 'results' | 'compare';

interface WorkspaceShellProps {
  projects: ProjectRecord[];
  activeProject: ProjectRecord;
  storageWarning?: string;
  onBackToLanding: () => void;
  onOpenDocs: (tab?: 'architecture' | 'prd' | 'limits') => void;
  onSelectProject: (id: string) => void;
  onCreateProject: (templateId: TemplateMetadata['id']) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onImportProject: (imported: ProjectRecord) => void;
  onUpdateProject: (id: string, updater: (prev: ProjectRecord) => ProjectRecord) => void;
  onSaveAll: () => { ok: true } | { ok: false; message: string };
  installButton?: React.ReactNode;
  installBanner?: React.ReactNode;
}

export function WorkspaceShell({
  projects,
  activeProject,
  storageWarning,
  onBackToLanding,
  onOpenDocs,
  onSelectProject,
  onCreateProject,
  onDuplicateProject,
  onDeleteProject,
  onImportProject,
  onUpdateProject,
  onSaveAll,
  installButton,
  installBanner,
}: WorkspaceShellProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('scenario');
  const [activeScenarioId, setActiveScenarioId] = useState<string>(
    activeProject.model.scenarios[0]?.id ?? ''
  );
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [showImportExportModal, setShowImportExportModal] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [undoStack, setUndoStack] = useState<BusinessModel[]>([]);
  const [redoStack, setRedoStack] = useState<BusinessModel[]>([]);

  // Live node-by-node simulation animation state
  const [playbackTimeline, setPlaybackTimeline] = useState<PlaybackTimeline | null>(null);
  const [playbackFrameIdx, setPlaybackFrameIdx] = useState<number>(0);
  const [playbackPaused, setPlaybackPaused] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const lastFinishedResultRef = useRef<SimulationResult | null>(null);

  // First-time spotlight onboarding tour state
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [tourStepIdx, setTourStepIdx] = useState<number>(0);

  const sessionRef = useRef<SimulationSession | null>(null);
  const [sessionStatus, setSessionStatus] = useState<SimulationStatus>('idle');
  const [liveProgress, setLiveProgress] = useState<{
    processedEvents: number;
    queuedEvents: number;
    currentTimeHours: number;
  } | null>(null);

  useEffect(() => {
    if (!hasSeenOnboardingTour()) {
      const t = window.setTimeout(() => setTourOpen(true), 250);
      return () => window.clearTimeout(t);
    }
  }, []);

  const notify = useCallback((kind: 'ok' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  const finishPlaybackToResults = useCallback(
    (skipped: boolean) => {
      const res = lastFinishedResultRef.current;
      setPlaybackTimeline(null);
      setPlaybackFrameIdx(0);
      setPlaybackPaused(false);
      setActiveTab('results');
      if (res) {
        if (res.status === 'failed') {
          notify('error', res.stopReason ?? 'Validation failed before running.');
        } else if (res.violations.length > 0) {
          notify('error', `Simulation finished with ${res.violations.length} invariant violation(s).`);
        } else if (!skipped) {
          notify('ok', `Simulation completed: ${res.metrics.fulfilledOrders} fulfilled, 0 violations.`);
        } else {
          notify('ok', `Skipped to results: ${res.metrics.fulfilledOrders} fulfilled.`);
        }
      }
    },
    [notify]
  );

  // Continuous playback stepper: runs until last frame finishes or user clicks Skip
  useEffect(() => {
    if (!playbackTimeline || playbackPaused) return;
    const total = playbackTimeline.frames.length;
    if (total === 0) return;

    if (playbackFrameIdx >= total - 1) {
      const dwell = window.setTimeout(() => {
        finishPlaybackToResults(false);
      }, 650);
      return () => window.clearTimeout(dwell);
    }

    const intervalMs = getFrameIntervalMs(playbackSpeed, total);
    const timer = window.setTimeout(() => {
      setPlaybackFrameIdx((idx) => Math.min(total - 1, idx + 1));
    }, intervalMs);

    return () => window.clearTimeout(timer);
  }, [playbackTimeline, playbackFrameIdx, playbackPaused, playbackSpeed, finishPlaybackToResults]);

  const currentPlaybackFrame =
    playbackTimeline?.frames[Math.min(playbackFrameIdx, Math.max(0, playbackTimeline.frames.length - 1))] ?? null;

  const playbackVisualState: FlowPlaybackVisualState | null = useMemo(() => {
    if (!currentPlaybackFrame) return null;
    return {
      activeComponentIds: new Set(currentPlaybackFrame.activeComponentIds),
      activeEdgeIds: new Set(currentPlaybackFrame.activeEdgeIds),
      outcome: currentPlaybackFrame.outcome,
      nodeCounts: currentPlaybackFrame.nodeCounts,
    };
  }, [currentPlaybackFrame]);

  const activeScenario =
    activeProject.model.scenarios.find((s) => s.id === activeScenarioId) ??
    activeProject.model.scenarios[0];

  const validation = useMemo(
    () => validateModel(activeProject.model, activeScenario),
    [activeProject.model, activeScenario]
  );

  const latestRun: SimulationResult | null = activeScenario
    ? activeProject.runsByScenario[activeScenario.id]?.[0] ?? null
    : null;

  const latestBatch = activeScenario
    ? activeProject.batchSummariesByScenario[activeScenario.id] ?? null
    : null;

  const recordRunResult = (scenarioId: string, result: SimulationResult) => {
    onUpdateProject(activeProject.id, (prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      runsByScenario: {
        ...prev.runsByScenario,
        [scenarioId]: [result, ...(prev.runsByScenario[scenarioId] ?? [])].slice(0, 10),
      },
    }));
  };

  const handleChangeModel = (
    updater: (prev: BusinessModel) => BusinessModel,
    options?: { recordHistory?: boolean; historyBaseline?: BusinessModel }
  ) => {
    const shouldRecord = options?.recordHistory ?? true;
    const baseline = options?.historyBaseline ?? activeProject.model;
    if (shouldRecord) {
      setUndoStack((prev) => [...prev.slice(-49), structuredClone(baseline)]);
      setRedoStack([]);
    }
    onUpdateProject(activeProject.id, (prev) => {
      const nextModel = updater(prev.model);
      return {
        ...prev,
        name: nextModel.name || prev.name,
        updatedAt: new Date().toISOString(),
        model: nextModel,
      };
    });
  };

  const handleUndoModel = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    const currentSnapshot = structuredClone(activeProject.model);
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev.slice(-49), currentSnapshot]);
    onUpdateProject(activeProject.id, (prev) => ({
      ...prev,
      name: previous.name || prev.name,
      updatedAt: new Date().toISOString(),
      model: previous,
    }));
    notify('ok', 'Undid last model change.');
  };

  const handleRedoModel = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const currentSnapshot = structuredClone(activeProject.model);
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev.slice(-49), currentSnapshot]);
    onUpdateProject(activeProject.id, (prev) => ({
      ...prev,
      name: next.name || prev.name,
      updatedAt: new Date().toISOString(),
      model: next,
    }));
    notify('ok', 'Redid model change.');
  };

  const handleUpdateScenario = (
    scenarioId: string,
    updater: (prev: ScenarioConfig) => ScenarioConfig
  ) => {
    handleChangeModel((m) => ({
      ...m,
      scenarios: m.scenarios.map((s) => (s.id === scenarioId ? updater(s) : s)),
    }));
  };

  const handleDuplicateScenario = (scenarioId: string) => {
    const source = activeProject.model.scenarios.find((s) => s.id === scenarioId);
    if (!source) return;
    const now = new Date().toISOString();
    const copyId = `scen-${Date.now().toString(36)}`;
    const duplicate: ScenarioConfig = {
      ...structuredClone(source),
      id: copyId,
      name: `${source.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    handleChangeModel((m) => ({
      ...m,
      scenarios: [...m.scenarios, duplicate],
    }));
    setActiveScenarioId(copyId);
    notify('ok', `Duplicated "${source.name}". Original remains unchanged.`);
  };

  const handleDeleteScenario = (scenarioId: string) => {
    if (activeProject.model.scenarios.length <= 1) return;
    const remaining = activeProject.model.scenarios.filter((s) => s.id !== scenarioId);
    handleChangeModel((m) => ({
      ...m,
      scenarios: remaining,
    }));
    if (activeScenarioId === scenarioId) {
      setActiveScenarioId(remaining[0].id);
    }
  };

  const handleRunFull = (scenarioIdOverride?: string) => {
    const target = scenarioIdOverride
      ? activeProject.model.scenarios.find((s) => s.id === scenarioIdOverride)
      : activeScenario;
    if (!target) return;
    sessionRef.current = null;
    setLiveProgress(null);

    const res = runSimulation(activeProject.model, target);
    setSessionStatus(res.status);
    recordRunResult(target.id, res);

    // Silent background run when triggered from Compare tab
    if (scenarioIdOverride) {
      if (res.status === 'failed') {
        notify('error', res.stopReason ?? 'Validation failed before running.');
      } else if (res.violations.length > 0) {
        notify('error', `Simulation finished with ${res.violations.length} invariant violation(s).`);
      } else {
        notify('ok', `Simulation completed: ${res.metrics.fulfilledOrders} fulfilled, 0 violations.`);
      }
      return;
    }

    if (res.status === 'failed') {
      setActiveTab('results');
      notify('error', res.stopReason ?? 'Validation failed before running.');
      return;
    }

    // Launch continuous node-by-node animation starting from the beginning node
    lastFinishedResultRef.current = res;
    const timeline = compilePlaybackTimeline(activeProject.model, res);
    setPlaybackTimeline(timeline);
    setPlaybackFrameIdx(0);
    setPlaybackPaused(false);
    setActiveTab('builder');
  };

  const handleStartStepped = () => {
    if (!activeScenario) return;
    const session = createSimulationSession(activeProject.model, activeScenario);
    sessionRef.current = session;
    const step = session.stepBatch(10);
    setSessionStatus(session.getStatus());
    setLiveProgress(session.getProgress());
    recordRunResult(activeScenario.id, step.snapshot);
    if (step.done) {
      setActiveTab('results');
    }
  };

  const handlePauseResume = () => {
    const session = sessionRef.current;
    if (!session) return;
    if (session.getStatus() === 'paused') {
      session.resume();
    } else {
      session.pause();
    }
    setSessionStatus(session.getStatus());
    setLiveProgress(session.getProgress());
  };

  const handleStepTen = () => {
    const session = sessionRef.current;
    if (!session || !activeScenario) return;
    const step = session.stepBatch(10);
    setSessionStatus(session.getStatus());
    setLiveProgress(session.getProgress());
    recordRunResult(activeScenario.id, step.snapshot);
    if (step.done) {
      setActiveTab('results');
    }
  };

  const handleStop = () => {
    const session = sessionRef.current;
    if (!session || !activeScenario) return;
    const finalSnap = session.stop('Stopped by user before event queue finished.');
    setSessionStatus(finalSnap.status);
    setLiveProgress(null);
    sessionRef.current = null;
    recordRunResult(activeScenario.id, finalSnap);
    setActiveTab('results');
  };

  const handleRunBatch = (count: number) => {
    if (!activeScenario) return;
    const summary = runBatchExperiment(activeProject.model, activeScenario, count);
    onUpdateProject(activeProject.id, (prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      batchSummariesByScenario: {
        ...prev.batchSummariesByScenario,
        [activeScenario.id]: summary,
      },
    }));
    // Also ensure there is a latest single run to display alongside
    if (!latestRun) {
      const single = runSimulation(activeProject.model, activeScenario);
      recordRunResult(activeScenario.id, single);
    }
    setActiveTab('results');
    notify('ok', `Completed ${summary.completedRuns}/${summary.requestedRuns} seeded runs.`);
  };

  const handleSave = () => {
    const res = onSaveAll();
    if (res.ok) {
      notify('ok', 'Project saved to local browser storage.');
    } else {
      notify('error', res.message);
    }
  };

  const handleExportEventsCsv = (result: SimulationResult) => {
    const res = csvEventHistoryExportAdapter.execute(result, [
      'read_results',
      'write_export',
    ]);
    if (!res.ok || !res.data) {
      notify('error', res.error ?? 'CSV export failed.');
      return;
    }
    downloadTextFile(`${result.runId}-events.csv`, res.data, 'text/csv;charset=utf-8');
    notify('ok', 'Exported ordered event history CSV.');
  };

  return (
    <div className="min-h-screen bg-[#fafafa] text-black">
      {/* Sticky 64px Header — matches DESIGN.md */}
      <header className="sticky top-0 z-30 h-16 border-b border-[#e5e5e5] bg-white">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
          <div data-tour="header-project" className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[8px] px-1.5 text-[14px] font-semibold tracking-tight text-black hover:bg-[#f5f5f5] sm:h-8 sm:px-2"
              aria-label="Back to landing page"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#737373]" aria-hidden="true" />
              <span className="hidden min-[360px]:inline">Runledger</span>
            </button>
            <span className="hidden text-[#e5e5e5] sm:inline" aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => setShowProjectsModal(true)}
              className="inline-flex h-10 min-w-0 items-center gap-1.5 rounded-[8px] px-1.5 text-[13px] font-medium text-[#171717] hover:bg-[#f5f5f5] sm:h-8 sm:px-2 sm:text-[14px]"
            >
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#737373]" aria-hidden="true" />
              <span className="max-w-[96px] truncate sm:max-w-[260px]">
                {activeProject.name}
              </span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {installButton}
            <button
              type="button"
              onClick={() => {
                setTourStepIdx(0);
                setTourOpen(true);
              }}
              aria-label="Replay guided tour"
              title="Start guided tour"
              className="inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-[8px] border border-[#e5e5e5] bg-white text-[13px] font-medium text-[#171717] hover:bg-[#f5f5f5] sm:h-8 sm:w-auto sm:px-2.5"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Guide</span>
            </button>
            <button
              type="button"
              onClick={() => setShowImportExportModal(true)}
              className="hidden h-8 items-center gap-1.5 rounded-[8px] border border-[#e5e5e5] bg-white px-2.5 text-[13px] font-medium text-[#171717] hover:bg-[#f5f5f5] md:inline-flex"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import / Export
            </button>
            <button
              type="button"
              onClick={handleSave}
              aria-label="Save project"
              className="inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-[8px] bg-[#f5f5f5] text-[13px] font-medium text-[#171717] hover:bg-[#eaeaea] sm:h-8 sm:w-auto sm:px-2.5"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Save</span>
            </button>
            <button
              type="button"
              data-tour="header-run"
              disabled={!validation.valid}
              onClick={() => handleRunFull()}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[26px] bg-black px-3 text-[13px] font-medium text-[#fafafa] transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40 sm:h-[35px] sm:px-3.5"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Run
            </button>
          </div>
        </div>
      </header>

      {installBanner}

      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6">
        {storageWarning && (
          <div className="mb-4 rounded-[10px] border border-[#fde68a] bg-[#fffbeb] px-4 py-2.5 text-[13px] text-[#92400e]">
            {storageWarning}
          </div>
        )}

        {/* Workspace Tab Navigation (DESIGN.md segmented track) */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            data-tour="workspace-tabs"
            aria-label="Workspace sections"
            className="flex h-9 w-full items-center gap-1 overflow-x-auto rounded-[10px] bg-[#f5f5f5] p-1 sm:w-auto"
          >
            {(
              [
                { id: 'builder', label: 'Builder', fullLabel: 'Model Builder' },
                { id: 'scenario', label: 'Scenario', fullLabel: 'Scenario & Run' },
                { id: 'results', label: 'Results', fullLabel: 'Results' },
                { id: 'compare', label: 'Compare', fullLabel: 'Compare' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex h-7 flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-[6px] px-3 text-[13px] font-medium transition-colors sm:flex-none ${
                    active
                      ? 'bg-white text-black shadow-xs'
                      : 'text-[#737373] hover:text-black'
                  }`}
                >
                  <span className="sm:hidden">{tab.label}</span>
                  <span className="hidden sm:inline">{tab.fullLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 text-[12px] text-[#737373] sm:justify-end">
            <span>
              Scenario: <strong className="font-medium text-black">{activeScenario?.name}</strong>
            </span>
            <button
              type="button"
              onClick={() => setShowImportExportModal(true)}
              className="underline underline-offset-4 hover:text-black sm:hidden"
            >
              Import/Export
            </button>
          </div>
        </div>

        {activeTab === 'builder' && (
          <ModelBuilderView
            model={activeProject.model}
            validation={validation}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            isPlaybackActive={Boolean(playbackTimeline)}
            playbackState={playbackVisualState}
            playbackBar={
              playbackTimeline && currentPlaybackFrame ? (
                <SimulationPlaybackBar
                  frame={currentPlaybackFrame}
                  totalFrames={playbackTimeline.frames.length}
                  isPaused={playbackPaused}
                  speed={playbackSpeed}
                  scenarioName={playbackTimeline.scenarioName}
                  onTogglePause={() => setPlaybackPaused((p) => !p)}
                  onChangeSpeed={(s) => setPlaybackSpeed(s)}
                  onSkip={() => finishPlaybackToResults(true)}
                />
              ) : undefined
            }
            onUndo={handleUndoModel}
            onRedo={handleRedoModel}
            onChangeModel={handleChangeModel}
          />
        )}

        {activeTab === 'scenario' && activeScenario && (
          <ScenarioRunView
            model={activeProject.model}
            scenarios={activeProject.model.scenarios}
            activeScenario={activeScenario}
            validation={validation}
            sessionStatus={sessionStatus}
            liveProgress={liveProgress}
            latestRun={latestRun}
            onSelectScenario={(id) => {
              setActiveScenarioId(id);
              sessionRef.current = null;
              setSessionStatus('idle');
              setLiveProgress(null);
            }}
            onUpdateScenario={handleUpdateScenario}
            onDuplicateScenario={handleDuplicateScenario}
            onDeleteScenario={handleDeleteScenario}
            onRunFull={() => handleRunFull()}
            onStartStepped={handleStartStepped}
            onPauseResume={handlePauseResume}
            onStepTen={handleStepTen}
            onStop={handleStop}
            onRunBatch={handleRunBatch}
          />
        )}

        {activeTab === 'results' && (
          <ResultsView
            result={latestRun}
            batchSummary={latestBatch}
            onRunNow={() => handleRunFull()}
            onExportEventsCsv={handleExportEventsCsv}
          />
        )}

        {activeTab === 'compare' && (
          <CompareView
            scenarios={activeProject.model.scenarios}
            runsByScenario={activeProject.runsByScenario}
            onRunScenario={(id) => handleRunFull(id)}
          />
        )}
      </main>

      <footer className="mt-10 flex min-h-20 items-center justify-center border-t border-[#e5e5e5] bg-white px-6 py-4 text-center">
        <p className="text-[13px] text-[#737373]">
          All models stay local in your browser. Inspect{' '}
          <button
            type="button"
            onClick={() => onOpenDocs('architecture')}
            className="font-medium underline underline-offset-4 hover:text-black"
          >
            architecture
          </button>{' '}
          or{' '}
          <button
            type="button"
            onClick={() => onOpenDocs('limits')}
            className="font-medium underline underline-offset-4 hover:text-black"
          >
            reproducibility notes
          </button>
          .
        </p>
      </footer>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 z-50 rounded-[10px] border px-4 py-2.5 text-[13px] font-medium shadow-md sm:left-auto sm:right-5 sm:max-w-[380px] ${
            toast.kind === 'ok'
              ? 'border-[#e5e5e5] bg-black text-[#fafafa]'
              : 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'
          }`}
        >
          {toast.text}
        </div>
      )}

      {showProjectsModal && (
        <ProjectsModal
          projects={projects}
          activeProjectId={activeProject.id}
          onClose={() => setShowProjectsModal(false)}
          onOpenProject={(id) => {
            onSelectProject(id);
            const proj = projects.find((p) => p.id === id);
            if (proj?.model.scenarios[0]) {
              setActiveScenarioId(proj.model.scenarios[0].id);
            }
          }}
          onCreateFromTemplate={(tplId) => {
            onCreateProject(tplId);
            setActiveTab('scenario');
          }}
          onDuplicateProject={onDuplicateProject}
          onDeleteProject={onDeleteProject}
        />
      )}

      {showImportExportModal && (
        <ImportExportModal
          project={activeProject}
          onClose={() => setShowImportExportModal(false)}
          onImportProject={(imported) => {
            onImportProject(imported);
            setActiveScenarioId(imported.model.scenarios[0]?.id ?? '');
            setShowImportExportModal(false);
            notify('ok', `Imported "${imported.name}".`);
          }}
        />
      )}

      <OnboardingTour
        isOpen={tourOpen}
        steps={ONBOARDING_TOUR_STEPS}
        stepIndex={tourStepIdx}
        onStepChange={setTourStepIdx}
        onSelectTab={(tab) => setActiveTab(tab)}
        onComplete={() => {
          markOnboardingTourSeen();
          setTourOpen(false);
        }}
      />
    </div>
  );
}
