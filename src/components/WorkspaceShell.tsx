/**
 * Runledger v3.1 — Distraction-Free Game-Inspired Simulation Workbench Shell.
 * - Three calm top modes: Play Board (default) · Compare (3+ auto-run) · Log & Reports
 * - Pro Diagram drawer preserves full React Flow visual builder & Anime.js live playback
 * - Zero footer meta-clutter inside the active workspace
 * - Zero accounts, zero sign-up/sign-in, zero cloud sync
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Columns3,
  FileBarChart2,
  FolderOpen,
  Gamepad2,
  Play,
  RefreshCw,
  Save,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type { FlowPlaybackVisualState } from '../domain/flowAdapter';
import type { TemplateMetadata } from '../domain/templates';
import type {
  BusinessModel,
  ProjectRecord,
  ScenarioConfig,
  SimulationResult,
} from '../domain/types';
import { validateModel } from '../domain/validation';
import {
  compilePlaybackTimeline,
  getFrameIntervalMs,
  type PlaybackSpeed,
  type PlaybackTimeline,
} from '../engine/playback';
import { runSimulation } from '../engine/simulator';
import type { SweepResult } from '../engine/sweeps';
import {
  compileTokenJuiceTimeline,
  type CompiledJuiceFrame,
} from '../engine/tokenJourneys';
import { csvEventHistoryExportAdapter } from '../integrations/boundary';
import {
  getStorageDisplayLabel,
  type StorageBackendKind,
} from '../persistence/repository';
import type { ExecutiveReportData } from '../reports/reportGenerator';
import type { AppUpdateState } from '../updates/useAppUpdater';
import { downloadTextFile } from '../utils/format';
import { CompareView } from './CompareView';
import { ExecutiveReportModal } from './ExecutiveReportModal';
import { ImportExportModal, ProjectsModal } from './Modals';
import { ModelBuilderView } from './ModelBuilderView';
import { PlayBoardView } from './PlayBoardView';
import { ResultsView } from './ResultsView';
import { SimulationPlaybackBar } from './SimulationPlaybackBar';
import { UpdateBanner } from './UpdateBanner';

type WorkspaceMode = 'play' | 'compare' | 'log';

interface WorkspaceShellProps {
  projects: ProjectRecord[];
  activeProject: ProjectRecord;
  storageBackend: StorageBackendKind;
  storageWarning?: string;
  updater: AppUpdateState;
  onBackToLanding: () => void;
  onOpenDocs: (tab?: 'architecture' | 'prd' | 'limits') => void;
  onSelectProject: (id: string) => void;
  onCreateProject: (templateId: TemplateMetadata['id']) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onImportProject: (imported: ProjectRecord) => void;
  onUpdateProject: (id: string, updater: (prev: ProjectRecord) => ProjectRecord) => void;
  onSaveAll: () => Promise<{ ok: true } | { ok: false; message: string }>;
  installButton?: React.ReactNode;
  installBanner?: React.ReactNode;
}

export function WorkspaceShell({
  projects,
  activeProject,
  storageBackend,
  storageWarning,
  updater,
  onBackToLanding,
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
  const [activeMode, setActiveMode] = useState<WorkspaceMode>('play');
  const [showProDrawer, setShowProDrawer] = useState(false);
  const [activeScenarioId, setActiveScenarioId] = useState<string>(
    activeProject.model.scenarios[0]?.id ?? ''
  );
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [showImportExportModal, setShowImportExportModal] = useState(false);
  const [reportModalData, setReportModalData] = useState<ExecutiveReportData | null>(null);
  const [toast, setToast] = useState<{
    kind: 'ok' | 'error';
    text: string;
    undoAction?: () => void;
  } | null>(null);
  const [undoStack, setUndoStack] = useState<BusinessModel[]>([]);
  const [redoStack, setRedoStack] = useState<BusinessModel[]>([]);

  // Live Anime.js node-by-node simulation playback state
  const [playbackTimeline, setPlaybackTimeline] = useState<PlaybackTimeline | null>(null);
  const [juiceFrames, setJuiceFrames] = useState<CompiledJuiceFrame[]>([]);
  const [playbackFrameIdx, setPlaybackFrameIdx] = useState<number>(0);
  const [playbackPaused, setPlaybackPaused] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const lastFinishedResultRef = useRef<SimulationResult | null>(null);

  const notify = useCallback(
    (kind: 'ok' | 'error', text: string, undoAction?: () => void) => {
      setToast({ kind, text, undoAction });
      window.setTimeout(() => {
        setToast((curr) => (curr?.text === text ? null : curr));
      }, undoAction ? 6000 : 3500);
    },
    []
  );

  const finishPlayback = useCallback(
    (skipped: boolean, goToLog = false) => {
      const res = lastFinishedResultRef.current;
      setPlaybackTimeline(null);
      setJuiceFrames([]);
      setPlaybackFrameIdx(0);
      setPlaybackPaused(false);
      if (goToLog) {
        setShowProDrawer(false);
        setActiveMode('log');
      } else {
        setShowProDrawer(false);
        setActiveMode('play');
      }
      if (res) {
        if (res.status === 'failed') {
          notify('error', res.stopReason ?? 'Validation failed before running.');
        } else if (res.violations.length > 0) {
          notify('error', `Found ${res.violations.length} rule break(s) — check the red station.`);
        } else if (skipped) {
          notify('ok', `Instant result: ${res.metrics.fulfilledOrders} served.`);
        } else {
          notify('ok', `Day finished: ${res.metrics.fulfilledOrders} served, 0 rule breaks.`);
        }
      }
    },
    [notify]
  );

  // Continuous playback stepper while playing
  useEffect(() => {
    if (!playbackTimeline || playbackPaused) return;
    const total = playbackTimeline.frames.length;
    if (total === 0) return;

    if (playbackFrameIdx >= total - 1) {
      const dwell = window.setTimeout(() => {
        finishPlayback(false, false);
      }, 650);
      return () => window.clearTimeout(dwell);
    }

    const intervalMs = getFrameIntervalMs(playbackSpeed, total);
    const timer = window.setTimeout(() => {
      setPlaybackFrameIdx((idx) => Math.min(total - 1, idx + 1));
    }, intervalMs);
    return () => window.clearTimeout(timer);
  }, [playbackTimeline, playbackFrameIdx, playbackPaused, playbackSpeed, finishPlayback]);

  const currentPlaybackFrame =
    playbackTimeline?.frames[
      Math.min(playbackFrameIdx, Math.max(0, playbackTimeline.frames.length - 1))
    ] ?? null;

  const currentJuiceFrame: CompiledJuiceFrame | null =
    juiceFrames[Math.min(playbackFrameIdx, Math.max(0, juiceFrames.length - 1))] ?? null;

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
    notify('ok', 'Undid last change.');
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
    notify('ok', 'Redid change.');
  };

  const handleUpdateScenario = (
    scenarioId: string,
    updater: (prev: ScenarioConfig) => ScenarioConfig
  ) => {
    handleChangeModel(
      (m) => ({
        ...m,
        scenarios: m.scenarios.map((s) => (s.id === scenarioId ? updater(s) : s)),
      }),
      { recordHistory: false }
    );
  };

  const handleSaveSnapshot = () => {
    if (!activeScenario) return;
    const now = new Date().toISOString();
    const copyId = `scen-${Date.now().toString(36)}`;
    const snapshot: ScenarioConfig = {
      ...structuredClone(activeScenario),
      id: copyId,
      name: `${activeScenario.name.replace(/ \(Copy.*\)$/, '')} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    const res = runSimulation(activeProject.model, snapshot);
    onUpdateProject(activeProject.id, (prev) => ({
      ...prev,
      updatedAt: now,
      model: {
        ...prev.model,
        scenarios: [...prev.model.scenarios, snapshot],
      },
      runsByScenario: {
        ...prev.runsByScenario,
        [copyId]: [res],
      },
    }));
    setActiveScenarioId(copyId);
    notify('ok', `Saved snapshot "${snapshot.name}".`);
  };

  const handleCreateScenarioWithOverrides = (
    name: string,
    overrides: Partial<ScenarioConfig['overrides']>
  ) => {
    if (!activeScenario) return;
    const now = new Date().toISOString();
    const prevSnapshot = structuredClone(activeProject.model);
    const newId = `scen-${Date.now().toString(36)}`;
    const nextScenario: ScenarioConfig = {
      ...structuredClone(activeScenario),
      id: newId,
      name,
      overrides: {
        ...activeScenario.overrides,
        ...overrides,
      },
      createdAt: now,
      updatedAt: now,
    };
    const res = runSimulation(activeProject.model, nextScenario);
    onUpdateProject(activeProject.id, (prev) => ({
      ...prev,
      updatedAt: now,
      model: {
        ...prev.model,
        scenarios: [...prev.model.scenarios, nextScenario],
      },
      runsByScenario: {
        ...prev.runsByScenario,
        [newId]: [res],
      },
    }));
    setActiveScenarioId(newId);
    setActiveMode('play');
    notify('ok', `Created & tested "${name}".`, () => {
      onUpdateProject(activeProject.id, (prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        model: prevSnapshot,
      }));
      setActiveScenarioId(activeScenario.id);
      setToast(null);
    });
  };

  const handlePlayDay = (instant = false) => {
    if (!activeScenario) return;
    const res = runSimulation(activeProject.model, activeScenario);
    recordRunResult(activeScenario.id, res);
    lastFinishedResultRef.current = res;

    if (res.status === 'failed') {
      notify('error', res.stopReason ?? 'Fix validation issue before running.');
      return;
    }

    if (instant) {
      finishPlayback(true, false);
      return;
    }

    const timeline = compilePlaybackTimeline(activeProject.model, res);
    const compiledJuice = compileTokenJuiceTimeline(
      activeProject.model,
      res,
      timeline.frames.length
    );
    setPlaybackTimeline(timeline);
    setJuiceFrames(compiledJuice);
    setPlaybackFrameIdx(0);
    setPlaybackPaused(false);
    setShowProDrawer(true);
  };

  const handleSave = async () => {
    const res = await onSaveAll();
    if (res.ok) {
      const label = getStorageDisplayLabel(storageBackend).shortLabel;
      notify('ok', `Saved locally (${label}).`);
    } else {
      notify('error', res.message);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && validation.valid) {
        event.preventDefault();
        handlePlayDay(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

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
    notify('ok', 'Exported event log CSV.');
  };

  const openReportFromResults = (sweep?: SweepResult | null) => {
    const target = latestRun ?? (activeScenario ? runSimulation(activeProject.model, activeScenario) : null);
    if (!target) return;
    setReportModalData({
      title: `${activeProject.name} — Simulation Brief`,
      generatedAt: new Date().toISOString(),
      primaryResult: target,
      sweepResult: sweep ?? null,
    });
  };

  const openReportFromCompare = (results: SimulationResult[]) => {
    if (results.length === 0) return;
    setReportModalData({
      title: `${activeProject.name} — Scenario Comparison`,
      generatedAt: new Date().toISOString(),
      primaryResult: results[0],
      comparisonResults: results,
    });
  };

  return (
    <div className="min-h-[100dvh] bg-[#fafafa] text-black">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Distraction-free 64px Header (Zero footer clutter) */}
      <header className="sticky top-0 z-30 h-16 border-b border-black/[0.06] bg-white/95 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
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
              <span className="max-w-[96px] truncate sm:max-w-[240px]">
                {activeProject.name}
              </span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {installButton}
            <button
              type="button"
              disabled={updater.checking}
              onClick={() => {
                void updater.checkNow(true);
              }}
              aria-label="Check for updates"
              title="Check for updates"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#e5e5e5] bg-white text-[#525252] hover:bg-[#f5f5f5] hover:text-black disabled:opacity-50 sm:h-8 sm:w-8"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${updater.checking ? 'animate-spin' : ''}`}
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={() => setShowImportExportModal(true)}
              aria-label="Import or export project"
              title="Import / Export"
              className="hidden h-8 items-center gap-1.5 rounded-[8px] border border-[#e5e5e5] bg-white px-2.5 text-[13px] font-medium text-[#171717] hover:bg-[#f5f5f5] md:inline-flex"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Backup
            </button>
            <button
              type="button"
              onClick={() => {
                void handleSave();
              }}
              aria-label="Save project"
              className="inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-[8px] bg-[#f5f5f5] text-[13px] font-medium text-[#171717] hover:bg-[#eaeaea] sm:h-8 sm:w-auto sm:px-2.5"
            >
              <Save className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span className="hidden sm:inline">Save</span>
            </button>
            <button
              type="button"
              disabled={!validation.valid}
              onClick={() => handlePlayDay(false)}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-black px-3.5 text-[13px] font-medium text-[#fafafa] transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40 sm:h-[35px] sm:px-4"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Play
            </button>
          </div>
        </div>
      </header>

      <div className="print:hidden">{installBanner}</div>

      <main id="main-content" className="mx-auto max-w-[1440px] px-4 py-5 pb-12 sm:px-6 sm:py-6 print:p-0">
        {updater.availableRelease && (
          <div className="mb-4 print:hidden">
            <UpdateBanner
              release={updater.availableRelease}
              currentVersion={updater.currentVersion}
              applying={updater.applying}
              onUpdate={() => {
                void updater.applyUpdateAndRestart();
              }}
              onLater={updater.dismissUpdate}
            />
          </div>
        )}

        {storageWarning && (
          <div className="mb-4 rounded-[12px] border border-[#fde68a] bg-[#fffbeb] px-4 py-2.5 text-[13px] text-[#92400e] print:hidden">
            {storageWarning}
          </div>
        )}

        {/* Calm 3-Mode Game Navigation Bar */}
        <div className="mb-5 flex items-center justify-between gap-3 print:hidden">
          <div
            role="tablist"
            aria-label="Workspace views"
            className="flex w-full items-center gap-1 rounded-full bg-white p-1.5 ring-1 ring-black/[0.06] sm:w-auto"
          >
            {(
              [
                { id: 'play', label: 'Play Board', short: 'Play', Icon: Gamepad2 },
                { id: 'compare', label: 'Compare', short: 'Compare', Icon: Columns3 },
                { id: 'log', label: 'Log & Reports', short: 'Reports', Icon: FileBarChart2 },
              ] as const
            ).map(({ id, label, short, Icon }) => {
              const active = activeMode === id && !showProDrawer;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => {
                    setShowProDrawer(false);
                    setActiveMode(id);
                  }}
                  className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors ease-swift sm:min-h-[34px] sm:flex-none ${
                    active
                      ? 'bg-black text-white'
                      : 'text-[#525252] hover:bg-[#f5f5f5] hover:text-black'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                  <span className="sm:hidden">{short}</span>
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Anime.js Pro Diagram Playback / Custom Builder Drawer */}
        {showProDrawer && (
          <div className="mb-6 print:hidden">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="text-[13px] font-semibold text-black">
                {playbackTimeline ? 'Live Flow Replay' : 'Pro Diagram & Rules'}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (playbackTimeline) {
                    finishPlayback(true, false);
                  } else {
                    setShowProDrawer(false);
                  }
                }}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-white px-3 text-[12px] font-medium text-black ring-1 ring-black/10 hover:bg-[#f5f5f5]"
              >
                <X className="h-3.5 w-3.5" />
                {playbackTimeline ? 'Back to Board' : 'Close Diagram'}
              </button>
            </div>
            <ModelBuilderView
              model={activeProject.model}
              validation={validation}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              isPlaybackActive={Boolean(playbackTimeline)}
              playbackState={playbackVisualState}
              juiceFrame={currentJuiceFrame}
              playbackSpeed={playbackSpeed}
              isPlaybackPaused={playbackPaused}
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
                    onSkip={() => finishPlayback(true, false)}
                  />
                ) : undefined
              }
              onUndo={handleUndoModel}
              onRedo={handleRedoModel}
              onChangeModel={handleChangeModel}
            />
          </div>
        )}

        {/* Active Primary Mode */}
        {!showProDrawer && activeMode === 'play' && activeScenario && (
          <PlayBoardView
            model={activeProject.model}
            scenarios={activeProject.model.scenarios}
            activeScenario={activeScenario}
            latestRun={latestRun}
            isPlaying={Boolean(playbackTimeline)}
            playbackFrameMetrics={
              currentPlaybackFrame
                ? {
                    fulfilled: currentPlaybackFrame.counters.fulfilled,
                    rejected: currentPlaybackFrame.counters.rejected,
                    failedPayments: currentPlaybackFrame.counters.paymentFailed,
                    inventory: currentPlaybackFrame.counters.inventoryRemaining,
                    narrative: currentPlaybackFrame.summary,
                    timeHours: currentPlaybackFrame.timestampHours,
                  }
                : null
            }
            onSelectScenario={(id) => setActiveScenarioId(id)}
            onUpdateScenario={handleUpdateScenario}
            onSaveSnapshot={handleSaveSnapshot}
            onPlayDay={() => handlePlayDay(false)}
            onInstantRun={() => handlePlayDay(true)}
            onApplyQuickFix={(label, overrides) =>
              handleCreateScenarioWithOverrides(label, overrides)
            }
            onJumpToSweep={() => setActiveMode('log')}
            onJumpToCompare={() => setActiveMode('compare')}
            onOpenProMode={() => setShowProDrawer(true)}
          />
        )}

        {!showProDrawer && activeMode === 'compare' && (
          <CompareView
            model={activeProject.model}
            scenarios={activeProject.model.scenarios}
            runsByScenario={activeProject.runsByScenario}
            onOpenReport={openReportFromCompare}
          />
        )}

        {!showProDrawer && activeMode === 'log' && (
          <ResultsView
            model={activeProject.model}
            activeScenario={activeScenario}
            result={
              latestRun ??
              (activeScenario
                ? runSimulation(activeProject.model, activeScenario)
                : null)
            }
            batchSummary={latestBatch}
            onRunNow={() => handlePlayDay(false)}
            onExportEventsCsv={handleExportEventsCsv}
            onOpenReport={openReportFromResults}
            onCreateWinningScenario={handleCreateScenarioWithOverrides}
          />
        )}
      </main>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 z-50 flex items-center justify-between gap-3 rounded-[14px] border px-4 py-3 text-[13px] font-medium shadow-md sm:left-auto sm:right-5 sm:max-w-[420px] print:hidden ${
            toast.kind === 'ok'
              ? 'border-[#e5e5e5] bg-black text-[#fafafa]'
              : 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'
          }`}
        >
          <span>{toast.text}</span>
          {toast.undoAction && (
            <button
              type="button"
              onClick={toast.undoAction}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-[12px] font-semibold text-white hover:bg-white/25"
            >
              <Undo2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              Undo
            </button>
          )}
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
            setShowProDrawer(false);
            setActiveMode('play');
          }}
          onCreateFromTemplate={(tplId) => {
            onCreateProject(tplId);
            setShowProDrawer(false);
            setActiveMode('play');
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

      {reportModalData && (
        <ExecutiveReportModal
          data={reportModalData}
          onClose={() => setReportModalData(null)}
        />
      )}
    </div>
  );
}
