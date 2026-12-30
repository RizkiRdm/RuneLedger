/**
 * Visual Business Model Builder (CAP-001, CAP-002, CAP-003).
 * Interactive component pipeline canvas + inspector for properties, bounded rules, and invariants.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  LayoutList,
  Link2,
  Network,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  Unlink,
} from 'lucide-react';
import {
  arePortsCompatible,
  COMPONENT_CATALOG,
  COMPONENT_TYPE_LIST,
  createComponentInstance,
} from '../domain/components';
import {
  getComponentMetricPreview,
  type FlowPlaybackVisualState,
} from '../domain/flowAdapter';
import type {
  BusinessModel,
  BusinessRule,
  ComponentType,
  DemandSourceConfig,
  InvariantDefinition,
  InventoryConfig,
  LedgerConfig,
  ModelComponent,
  PaymentConfig,
  ProcessorConfig,
  ValidationResult,
} from '../domain/types';
import { ALLOWED_CONTEXT_VARIABLES } from '../rules/expression';
import type { PlaybackSpeed } from '../engine/playback';
import type { CompiledJuiceFrame } from '../engine/tokenJourneys';
import { ModelFlowCanvas } from './ModelFlowCanvas';
import { RuleExpressionEditor } from './RuleExpressionEditor';

interface ModelBuilderViewProps {
  model: BusinessModel;
  validation: ValidationResult;
  canUndo?: boolean;
  canRedo?: boolean;
  playbackBar?: React.ReactNode;
  playbackState?: FlowPlaybackVisualState | null;
  isPlaybackActive?: boolean;
  juiceFrame?: CompiledJuiceFrame | null;
  playbackSpeed?: PlaybackSpeed;
  isPlaybackPaused?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onChangeModel: (
    updater: (prev: BusinessModel) => BusinessModel,
    options?: { recordHistory?: boolean; historyBaseline?: BusinessModel }
  ) => void;
}

export function ModelBuilderView({
  model,
  validation,
  canUndo = false,
  canRedo = false,
  playbackBar,
  playbackState = null,
  isPlaybackActive = false,
  juiceFrame = null,
  playbackSpeed = 1,
  isPlaybackPaused = false,
  onUndo,
  onRedo,
  onChangeModel,
}: ModelBuilderViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    model.components[0]?.id ?? null
  );
  const [inspectorTab, setInspectorTab] = useState<'component' | 'rules' | 'invariants'>(
    'component'
  );
  const [viewMode, setViewMode] = useState<'diagram' | 'list'>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return 'list';
    }
    return 'diagram';
  });
  const [pendingSource, setPendingSource] = useState<{
    componentId: string;
    portId: string;
  } | null>(null);
  const [connectMessage, setConnectMessage] = useState<string | null>(null);

  const errorComponentIds = useMemo(
    () =>
      new Set(
        validation.issues
          .filter((i) => i.severity === 'error' && i.componentId)
          .map((i) => i.componentId as string)
      ),
    [validation.issues]
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        if (event.shiftKey) {
          if (canRedo && onRedo) {
            event.preventDefault();
            onRedo();
          }
        } else if (canUndo && onUndo) {
          event.preventDefault();
          onUndo();
        }
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
        if (canRedo && onRedo) {
          event.preventDefault();
          onRedo();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canUndo, canRedo, onUndo, onRedo]);

  const selectedComp = model.components.find((c) => c.id === selectedId) ?? null;

  const updateComponent = <T extends ModelComponent>(
    id: string,
    updater: (comp: T) => T
  ) => {
    onChangeModel((prev) => ({
      ...prev,
      components: prev.components.map((c) => (c.id === id ? updater(c as T) : c)),
    }));
  };

  const handleAddComponent = (type: ComponentType) => {
    const idx = model.components.length;
    const newId = `comp-${type}-${Date.now().toString(36)}`;
    const x = 40 + (idx % 5) * 230;
    const y = 120 + Math.floor(idx / 5) * 140;
    const instance = createComponentInstance(type, newId, { x, y });
    onChangeModel((prev) => ({
      ...prev,
      components: [...prev.components, instance],
    }));
    setSelectedId(newId);
    setInspectorTab('component');
    setConnectMessage(`Added ${instance.name}. Click its ports to wire it into the flow.`);
  };

  const handleRemoveComponent = (id: string) => {
    onChangeModel((prev) => ({
      ...prev,
      components: prev.components.filter((c) => c.id !== id),
      connections: prev.connections.filter(
        (conn) => conn.sourceComponentId !== id && conn.targetComponentId !== id
      ),
    }));
    if (selectedId === id) {
      setSelectedId(model.components.find((c) => c.id !== id)?.id ?? null);
    }
  };

  const handlePortClick = (
    comp: ModelComponent,
    portId: string,
    direction: 'in' | 'out'
  ) => {
    setConnectMessage(null);
    if (direction === 'out') {
      if (
        pendingSource &&
        pendingSource.componentId === comp.id &&
        pendingSource.portId === portId
      ) {
        setPendingSource(null);
        return;
      }
      setPendingSource({ componentId: comp.id, portId });
      setConnectMessage(`Select a compatible input port to connect from "${comp.name}".`);
      return;
    }

    if (!pendingSource) {
      setConnectMessage('Start a connection from an output port first.');
      return;
    }

    const src = model.components.find((c) => c.id === pendingSource.componentId);
    if (!src) {
      setPendingSource(null);
      return;
    }

    if (src.id === comp.id) {
      setConnectMessage('A component cannot connect to itself.');
      setPendingSource(null);
      return;
    }

    const compat = arePortsCompatible(src.type, pendingSource.portId, comp.type, portId);
    if (!compat.compatible) {
      setConnectMessage(compat.reason ?? 'Incompatible ports.');
      return;
    }

    const exists = model.connections.some(
      (c) =>
        c.sourceComponentId === src.id &&
        c.sourcePortId === pendingSource.portId &&
        c.targetComponentId === comp.id &&
        c.targetPortId === portId
    );
    if (exists) {
      setConnectMessage('That connection already exists.');
      setPendingSource(null);
      return;
    }

    onChangeModel((prev) => ({
      ...prev,
      connections: [
        ...prev.connections,
        {
          id: `conn-${Date.now().toString(36)}`,
          sourceComponentId: src.id,
          sourcePortId: pendingSource.portId,
          targetComponentId: comp.id,
          targetPortId: portId,
        },
      ],
    }));
    setConnectMessage(`Connected "${src.name}" to "${comp.name}".`);
    setPendingSource(null);
  };

  const handleRemoveConnection = (connId: string) => {
    onChangeModel((prev) => ({
      ...prev,
      connections: prev.connections.filter((c) => c.id !== connId),
    }));
  };

  const updateRule = (ruleId: string, patch: Partial<BusinessRule>) => {
    onChangeModel((prev) => ({
      ...prev,
      rules: prev.rules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)),
    }));
  };

  const updateInvariant = (invId: string, patch: Partial<InvariantDefinition>) => {
    onChangeModel((prev) => ({
      ...prev,
      invariants: prev.invariants.map((inv) =>
        inv.id === invId ? { ...inv, ...patch } : inv
      ),
    }));
  };

  const errorCount = validation.issues.filter((i) => i.severity === 'error').length;
  const warningCount = validation.issues.filter((i) => i.severity === 'warning').length;

  return (
    <div className="space-y-5">
      {/* Model metadata + validation status strip (hidden during active playback so canvas + bar fit cleanly above the fold) */}
      {!isPlaybackActive && (
      <div className="bezel-outer-sm">
        <div className="bezel-inner-sm flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex-1 space-y-2">
            <div className="max-w-[420px]">
              <label
                htmlFor="model-name-input"
                className="block text-[12px] font-medium text-[#737373]"
              >
                Model name
              </label>
              <input
                id="model-name-input"
                type="text"
                value={model.name}
                onChange={(e) =>
                  onChangeModel((prev) => ({ ...prev, name: e.target.value }))
                }
                className="mt-1 h-10 w-full rounded-[10px] border border-[#e5e5e5] bg-white px-3 text-[14px] font-medium text-black focus:border-black focus:outline-none sm:h-9"
              />
            </div>
            <details className="text-[12px] text-[#525252]">
              <summary className="cursor-pointer select-none font-medium text-[#525252] hover:text-black">
                Add or edit model notes
              </summary>
              <div className="mt-2 max-w-[540px]">
                <label htmlFor="model-desc-input" className="sr-only">
                  Model description
                </label>
                <input
                  id="model-desc-input"
                  type="text"
                  value={model.description}
                  onChange={(e) =>
                    onChangeModel((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Optional note about what this flow models..."
                  className="h-9 w-full rounded-[10px] border border-[#e5e5e5] bg-white px-3 text-[13px] text-[#171717] focus:border-black focus:outline-none"
                />
              </div>
            </details>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-[13px] font-medium">
            {validation.valid ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f5f5f5] px-3.5 py-2 text-[#0a0a0a]">
                <CheckCircle2 className="h-4 w-4 text-[#0284c7]" strokeWidth={1.5} aria-hidden="true" />
                Ready to test
                {warningCount > 0 ? ` (${warningCount} note${warningCount === 1 ? '' : 's'})` : ''}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2 text-[#991b1b]">
                <AlertCircle className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                {errorCount} fix{errorCount === 1 ? '' : 'es'} needed
              </span>
            )}
          </div>
        </div>
      </div>
      )}

      {playbackBar}

      {/* Main grid: Visual Canvas + Right Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          {/* Component catalog + Undo/Redo + View Switcher toolbar */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={onUndo}
                  aria-label="Undo last model edit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#e5e5e5] bg-white px-2.5 text-[12px] font-medium text-[#171717] hover:bg-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-40 sm:h-8"
                >
                  <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Undo
                </button>
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={onRedo}
                  aria-label="Redo model edit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#e5e5e5] bg-white px-2.5 text-[12px] font-medium text-[#171717] hover:bg-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-40 sm:h-8"
                >
                  <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Redo
                </button>
              </div>

              <div className="flex items-center gap-2">
                {pendingSource && (
                  <button
                    type="button"
                    onClick={() => {
                      setPendingSource(null);
                      setConnectMessage('Connection canceled.');
                    }}
                    className="text-[12px] font-medium text-[#737373] underline underline-offset-4 hover:text-black"
                  >
                    Cancel wire
                  </button>
                )}
                <div
                  role="group"
                  aria-label="Builder view mode"
                  className="inline-flex h-9 rounded-[8px] bg-[#f5f5f5] p-0.5 sm:h-8"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 text-[12px] font-medium transition-colors ${
                      viewMode === 'list'
                        ? 'bg-white text-black shadow-xs'
                        : 'text-[#737373] hover:text-black'
                    }`}
                  >
                    <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
                    List
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('diagram')}
                    className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 text-[12px] font-medium transition-colors ${
                      viewMode === 'diagram'
                        ? 'bg-white text-black shadow-xs'
                        : 'text-[#737373] hover:text-black'
                    }`}
                  >
                    <Network className="h-3.5 w-3.5" aria-hidden="true" />
                    Diagram
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[12px] font-medium text-[#737373]">
                Add component:
              </span>
              {COMPONENT_TYPE_LIST.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleAddComponent(type)}
                  className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#e5e5e5] bg-white px-2.5 text-[12px] font-medium text-[#171717] transition-colors hover:bg-[#f5f5f5] sm:h-8"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {COMPONENT_CATALOG[type].label}
                </button>
              ))}
            </div>
          </div>

          <div data-tour="builder-canvas" className="space-y-3">
          {viewMode === 'list' ? (
            <div className="space-y-3" aria-label="Component list view">
              {model.components.map((comp, index) => {
                const def = COMPONENT_CATALOG[comp.type];
                const isSelected = comp.id === selectedId;
                const isActivePlayback = Boolean(playbackState?.activeComponentIds.has(comp.id));
                const playbackCount = playbackState?.nodeCounts[comp.id] ?? 0;
                const isViolation =
                  isActivePlayback && playbackState?.outcome === 'violation';
                const outgoing = model.connections
                  .filter((c) => c.sourceComponentId === comp.id)
                  .map((c) => model.components.find((m) => m.id === c.targetComponentId)?.name)
                  .filter(Boolean);
                const compIssues = validation.issues.filter(
                  (i) => i.componentId === comp.id && i.severity === 'error'
                );

                return (
                  <div
                    key={comp.id}
                    className={`rounded-[14px] border bg-white p-4 transition-colors ${
                      compIssues.length > 0 || isViolation
                        ? 'border-[#dc2626] ring-1 ring-[#dc2626]'
                        : isActivePlayback
                          ? 'border-[#0284c7] ring-1 ring-[#0284c7]'
                          : isSelected
                            ? 'border-black'
                            : 'border-[#e5e5e5]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(comp.id);
                        setInspectorTab('component');
                      }}
                      className="flex w-full items-start justify-between gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-[12px] text-[#737373]">
                          {index + 1}. {def.label}
                        </div>
                        <div className="mt-0.5 text-[15px] font-semibold text-black">
                          {comp.name}
                        </div>
                        <div className="mt-1 text-[13px] text-[#171717] tabular-nums">
                          {getComponentMetricPreview(comp)}
                        </div>
                        {outgoing.length > 0 && (
                          <div className="mt-1.5 text-[12px] text-[#737373]">
                            Connects to: <span className="text-[#171717]">{outgoing.join(', ')}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {playbackCount > 0 && (
                          <span className="rounded-[6px] border border-[#bae6fd] bg-[#f0f9ff] px-2 py-0.5 font-mono text-[11px] font-medium text-[#0369a1] tabular-nums">
                            {playbackCount}
                          </span>
                        )}
                        <span className="rounded-[6px] bg-[#f5f5f5] px-2.5 py-1 text-[12px] font-medium text-[#171717]">
                          {isSelected ? 'Editing' : 'Edit'}
                        </span>
                      </div>
                    </button>

                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#e5e5e5] pt-3">
                      {def.ports
                        .filter((p) => p.direction === 'in')
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handlePortClick(comp, p.id, 'in')}
                            className={`inline-flex h-8 items-center gap-1 rounded-[6px] border px-2.5 text-[12px] font-medium ${
                              pendingSource
                                ? 'border-black bg-[#f5f5f5] text-black'
                                : 'border-[#e5e5e5] bg-white text-[#737373]'
                            }`}
                          >
                            <Link2 className="h-3 w-3" aria-hidden="true" />
                            In: {p.label}
                          </button>
                        ))}
                      {def.ports
                        .filter((p) => p.direction === 'out')
                        .map((p) => {
                          const activeSrc =
                            pendingSource?.componentId === comp.id &&
                            pendingSource?.portId === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handlePortClick(comp, p.id, 'out')}
                              className={`inline-flex h-8 items-center gap-1 rounded-[6px] px-2.5 text-[12px] font-medium ${
                                activeSrc
                                  ? 'bg-black text-white'
                                  : 'bg-[#f5f5f5] text-[#171717]'
                              }`}
                            >
                              Out: {p.label}
                              <Link2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          );
                        })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[12px] text-[#737373]">
                Drag nodes to rearrange (snaps to grid), scroll to zoom, and drag from a right port to a left port to connect steps.
              </p>
              <ModelFlowCanvas
                model={model}
                selectedId={selectedId}
                errorComponentIds={errorComponentIds}
                playback={playbackState}
                isPlaybackActive={isPlaybackActive}
                juiceFrame={juiceFrame}
                playbackSpeed={playbackSpeed}
                isPlaybackPaused={isPlaybackPaused}
                onSelectComponent={(id) => {
                  setSelectedId(id);
                  setInspectorTab('component');
                }}
                onMoveComponent={(id, position, commitOptions) => {
                  onChangeModel(
                    (prev) => ({
                      ...prev,
                      components: prev.components.map((c) =>
                        c.id === id ? { ...c, position } : c
                      ),
                    }),
                    commitOptions
                  );
                }}
                onConnectComponents={(conn) => {
                  onChangeModel((prev) => ({
                    ...prev,
                    connections: [
                      ...prev.connections,
                      {
                        id: `conn-${Date.now().toString(36)}`,
                        ...conn,
                      },
                    ],
                  }));
                }}
                onDeleteConnection={handleRemoveConnection}
                onConnectFeedback={(msg) => setConnectMessage(msg)}
              />
            </div>
          )}
          </div>

          {connectMessage && (
            <p className="text-[13px] text-[#171717]" role="status">
              {connectMessage}
            </p>
          )}

          {/* Active connections list */}
          <div className="rounded-[14px] border border-[#e5e5e5] bg-white p-4">
            <h3 className="text-[14px] font-medium text-black">
              Active Connections ({model.connections.length})
            </h3>
            {model.connections.length === 0 ? (
              <p className="mt-2 text-[13px] text-[#737373]">
                No connections yet. Click an output port on a component, then a matching input port on the next component.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#e5e5e5]">
                {model.connections.map((conn) => {
                  const src = model.components.find((c) => c.id === conn.sourceComponentId);
                  const tgt = model.components.find((c) => c.id === conn.targetComponentId);
                  return (
                    <li
                      key={conn.id}
                      className="flex items-center justify-between gap-3 py-2 text-[13px]"
                    >
                      <span className="truncate text-[#171717]">
                        <strong className="font-medium">{src?.name ?? conn.sourceComponentId}</strong>{' '}
                        <span className="text-[#737373]">({conn.sourcePortId}) →</span>{' '}
                        <strong className="font-medium">{tgt?.name ?? conn.targetComponentId}</strong>{' '}
                        <span className="text-[#737373]">({conn.targetPortId})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveConnection(conn.id)}
                        aria-label={`Disconnect ${src?.name ?? conn.sourceComponentId} from ${tgt?.name ?? conn.targetComponentId}`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#737373] hover:bg-[#f5f5f5] hover:text-black"
                      >
                        <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Validation issues list */}
          {validation.issues.length > 0 && (
            <div className="rounded-[14px] border border-[#e5e5e5] bg-white p-4">
              <h3 className="text-[14px] font-medium text-black">
                Validation Findings
              </h3>
              <ul className="mt-2 space-y-2">
                {validation.issues.map((issue) => (
                  <li
                    key={issue.id}
                    className={`rounded-[8px] border p-3 text-[13px] ${
                      issue.severity === 'error'
                        ? 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'
                        : 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]'
                    }`}
                  >
                    <div className="font-medium">
                      {issue.severity === 'error' ? 'Error' : 'Warning'}: {issue.message}
                    </div>
                    <div className="mt-0.5 text-[12px] opacity-90">
                      Next step: {issue.remediation}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Right Inspector */}
        <aside className="xl:col-span-4">
          <div
            data-tour="builder-inspector"
            className="bezel-outer-sm sticky top-20"
          >
            <div className="bezel-inner-sm p-5">
            <div
              role="tablist"
              aria-label="Model inspector tabs"
              className="grid h-10 grid-cols-3 rounded-[10px] bg-[#f5f5f5] p-1 sm:h-8"
            >
              {(
                [
                  { id: 'component', label: 'Settings' },
                  { id: 'rules', label: 'Rules' },
                  { id: 'invariants', label: 'Checks' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={inspectorTab === tab.id}
                  onClick={() => setInspectorTab(tab.id)}
                  className={`rounded-[6px] text-[12px] font-medium transition-colors ${
                    inspectorTab === tab.id
                      ? 'bg-white text-black shadow-xs'
                      : 'text-[#737373] hover:text-black'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {inspectorTab === 'component' && (
              <div className="mt-5 space-y-4">
                {!selectedComp ? (
                  <p className="text-[14px] text-[#737373]">
                    Select a component on the canvas to edit its properties.
                  </p>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-[12px] text-[#737373]">
                          {COMPONENT_CATALOG[selectedComp.type].label} · v{selectedComp.schemaVersion}
                        </div>
                        <h3 className="text-[16px] font-medium text-black">
                          {selectedComp.name}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveComponent(selectedComp.id)}
                        aria-label={`Remove ${selectedComp.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#e5e5e5] text-[#737373] hover:bg-[#fef2f2] hover:text-[#dc2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <div>
                      <label
                        htmlFor="comp-name"
                        className="block text-[12px] font-medium text-[#737373]"
                      >
                        Display name
                      </label>
                      <input
                        id="comp-name"
                        type="text"
                        value={selectedComp.name}
                        onChange={(e) =>
                          updateComponent(selectedComp.id, (c) => ({
                            ...c,
                            name: e.target.value,
                          }))
                        }
                        className="mt-1 h-9 w-full rounded-[8px] border border-[#e5e5e5] px-3 text-[14px] focus:border-black focus:outline-none"
                      />
                    </div>

                    <ComponentConfigFields
                      component={selectedComp}
                      onUpdate={(patch) =>
                        updateComponent(selectedComp.id, (c) => ({
                          ...c,
                          config: { ...c.config, ...patch } as typeof c.config,
                        }))
                      }
                    />
                  </>
                )}
              </div>
            )}

            {inspectorTab === 'rules' && (
              <div className="mt-5 space-y-4">
                <p className="text-[13px] leading-5 text-[#737373]">
                  Use guided dropdowns or switch to Expression mode for custom formulas (no arbitrary code execution).
                </p>
                {model.rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="space-y-2.5 rounded-[10px] border border-[#e5e5e5] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-[13px] font-medium text-black">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) =>
                            updateRule(rule.id, { enabled: e.target.checked })
                          }
                          className="h-4 w-4 accent-black"
                        />
                        {rule.name}
                      </label>
                      <span className="text-[11px] text-[#737373]">{rule.actionOnFalse}</span>
                    </div>
                    <RuleExpressionEditor
                      ariaLabel={`Expression for ${rule.name}`}
                      expression={rule.expression}
                      onChange={(expr) => updateRule(rule.id, { expression: expr })}
                    />
                    <p className="text-[12px] text-[#737373]">{rule.description}</p>
                  </div>
                ))}
                <div className="rounded-[10px] bg-[#f5f5f5] p-3 text-[12px] text-[#737373]">
                  <div className="font-medium text-[#0a0a0a]">Allowed variables (Expression mode)</div>
                  <div className="mt-1 font-mono text-[11px] leading-5">
                    {ALLOWED_CONTEXT_VARIABLES.join(', ')}
                  </div>
                  <div className="mt-2 font-medium text-[#0a0a0a]">Allowed functions</div>
                  <div className="mt-0.5 font-mono text-[11px]">
                    min(a, b), max(a, b), abs(x), round(x)
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === 'invariants' && (
              <div className="mt-5 space-y-4">
                <p className="text-[13px] leading-5 text-[#737373]">
                  Invariants catch invalid states separately from ordinary rejected orders or failed payments.
                </p>
                {model.invariants.map((inv) => (
                  <div
                    key={inv.id}
                    className="space-y-2.5 rounded-[10px] border border-[#e5e5e5] p-3"
                  >
                    <label className="flex items-center gap-2 text-[13px] font-medium text-black">
                      <input
                        type="checkbox"
                        checked={inv.enabled}
                        onChange={(e) =>
                          updateInvariant(inv.id, { enabled: e.target.checked })
                        }
                        className="h-4 w-4 accent-black"
                      />
                      {inv.name}
                    </label>
                    <RuleExpressionEditor
                      ariaLabel={`Expression for invariant ${inv.name}`}
                      expression={inv.expression}
                      allowBypass={false}
                      onChange={(expr) => updateInvariant(inv.id, { expression: expr })}
                    />
                    <div className="text-[12px] text-[#737373]">
                      Checkpoint: {inv.checkpoint.replaceAll('_', ' ')} · Expected: {inv.expectedDescription}
                    </div>
                  </div>
                ))}
              </div>
            )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  step = 1,
  min,
  max,
  help,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  help?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-[12px] font-medium text-[#737373]">
        {label}
      </label>
      <input
        id={id}
        type="number"
        value={Number.isFinite(value) ? value : 0}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-9 w-full rounded-[8px] border border-[#e5e5e5] bg-white px-3 text-[14px] tabular-nums text-black focus:border-black focus:outline-none"
      />
      {help && <p className="mt-1 text-[11px] text-[#737373]">{help}</p>}
    </div>
  );
}

function ComponentConfigFields({
  component,
  onUpdate,
}: {
  component: ModelComponent;
  onUpdate: (patch: Record<string, unknown>) => void;
}) {
  if (component.type === 'demand_source') {
    const c = component.config as DemandSourceConfig;
    return (
      <div className="space-y-3">
        <NumberField
          id="cfg-total-orders"
          label="Total incoming orders"
          value={c.totalOrders}
          min={1}
          max={50000}
          onChange={(v) => onUpdate({ totalOrders: Math.round(v) })}
        />
        <NumberField
          id="cfg-window"
          label="Arrival window (hours)"
          value={c.arrivalWindowHours}
          min={1}
          onChange={(v) => onUpdate({ arrivalWindowHours: v })}
        />
        <NumberField
          id="cfg-qty"
          label="Units per order"
          value={c.orderQuantity}
          min={1}
          onChange={(v) => onUpdate({ orderQuantity: Math.round(v) })}
        />
        <div>
          <label
            htmlFor="cfg-pattern"
            className="block text-[12px] font-medium text-[#737373]"
          >
            Arrival pattern
          </label>
          <select
            id="cfg-pattern"
            value={c.arrivalPattern}
            onChange={(e) => onUpdate({ arrivalPattern: e.target.value })}
            className="mt-1 h-9 w-full rounded-[8px] border border-[#e5e5e5] bg-white px-3 text-[14px] text-black focus:border-black focus:outline-none"
          >
            <option value="uniform">Steady pace (uniform)</option>
            <option value="launch_spike">Launch / flash-sale wave (60% peak)</option>
            <option value="frontloaded">Busy early (front-loaded)</option>
            <option value="burst">Four short bursts</option>
          </select>
        </div>
      </div>
    );
  }

  if (component.type === 'inventory') {
    const c = component.config as InventoryConfig;
    return (
      <div className="space-y-3">
        <NumberField
          id="cfg-stock"
          label="Initial inventory (units)"
          value={c.initialStock}
          min={0}
          onChange={(v) => onUpdate({ initialStock: v })}
        />
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            id="cfg-price"
            label="Unit price ($)"
            value={c.unitPrice}
            step={0.5}
            min={0}
            onChange={(v) => onUpdate({ unitPrice: v })}
          />
          <NumberField
            id="cfg-cost"
            label="Unit cost ($)"
            value={c.unitCost}
            step={0.5}
            min={0}
            onChange={(v) => onUpdate({ unitCost: v })}
          />
        </div>
        <label className="flex items-start gap-2 rounded-[8px] border border-[#e5e5e5] bg-[#fafafa] p-3 text-[13px]">
          <input
            type="checkbox"
            checked={c.allowOversell}
            onChange={(e) => onUpdate({ allowOversell: e.target.checked })}
            className="mt-0.5 h-4 w-4 accent-black"
          />
          <span>
            <span className="font-medium text-black">Allow overselling (test fixture)</span>
            <span className="block text-[12px] text-[#737373]">
              Lets stock drop below zero so the invariant checker can flag violations.
            </span>
          </span>
        </label>
        <label className="flex items-center gap-2 text-[13px] font-medium text-black">
          <input
            type="checkbox"
            checked={c.enableAutoRestock}
            onChange={(e) => onUpdate({ enableAutoRestock: e.target.checked })}
            className="h-4 w-4 accent-black"
          />
          Enable next-hour auto-restock
        </label>
        {c.enableAutoRestock && (
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              id="cfg-restock-thresh"
              label="Restock threshold"
              value={c.restockThreshold}
              min={0}
              onChange={(v) => onUpdate({ restockThreshold: v })}
            />
            <NumberField
              id="cfg-restock-qty"
              label="Restock quantity"
              value={c.restockQuantity}
              min={1}
              onChange={(v) => onUpdate({ restockQuantity: Math.round(v) })}
            />
          </div>
        )}
      </div>
    );
  }

  if (component.type === 'processor') {
    const c = component.config as ProcessorConfig;
    return (
      <div className="space-y-3">
        <NumberField
          id="cfg-capacity"
          label="Processing capacity (orders/hour)"
          value={c.capacityPerHour}
          min={1}
          onChange={(v) => onUpdate({ capacityPerHour: Math.round(v) })}
        />
        <NumberField
          id="cfg-service-min"
          label="Service time (minutes)"
          value={c.serviceMinutes}
          min={0}
          onChange={(v) => onUpdate({ serviceMinutes: v })}
        />
        <NumberField
          id="cfg-queue-limit"
          label="Queue limit"
          value={c.queueLimit}
          min={1}
          onChange={(v) => onUpdate({ queueLimit: Math.round(v) })}
        />
        <label className="flex items-center gap-2 text-[13px] font-medium text-black">
          <input
            type="checkbox"
            checked={c.enforceHardCapacity}
            onChange={(e) => onUpdate({ enforceHardCapacity: e.target.checked })}
            className="h-4 w-4 accent-black"
          />
          Enforce hard hourly capacity limit
        </label>
      </div>
    );
  }

  if (component.type === 'payment') {
    const c = component.config as PaymentConfig;
    return (
      <div className="space-y-3">
        <NumberField
          id="cfg-fail-prob"
          label="Payment failure probability (0 to 1)"
          value={c.failureProbability}
          step={0.01}
          min={0}
          max={1}
          help="Example: 0.05 equals a 5% Bernoulli failure rate per payment attempt."
          onChange={(v) => onUpdate({ failureProbability: v })}
        />
        <NumberField
          id="cfg-pay-fee"
          label="Fee per payment attempt ($)"
          value={c.processingFee}
          step={0.25}
          min={0}
          onChange={(v) => onUpdate({ processingFee: v })}
        />
        <label className="flex items-center gap-2 text-[13px] font-medium text-black">
          <input
            type="checkbox"
            checked={c.retryOnFailure}
            onChange={(e) => onUpdate({ retryOnFailure: e.target.checked })}
            className="h-4 w-4 accent-black"
          />
          Allow one retry after 15 minutes
        </label>
      </div>
    );
  }

  const c = component.config as LedgerConfig;
  return (
    <div className="space-y-3">
      <NumberField
        id="cfg-fixed-cost"
        label="Fixed operating cost ($)"
        value={c.fixedOperatingCost}
        step={10}
        min={0}
        onChange={(v) => onUpdate({ fixedOperatingCost: v })}
      />
      <NumberField
        id="cfg-reject-penalty"
        label="Rejected order penalty ($)"
        value={c.rejectedOrderPenalty}
        step={1}
        min={0}
        onChange={(v) => onUpdate({ rejectedOrderPenalty: v })}
      />
      <div>
        <label
          htmlFor="cfg-currency"
          className="block text-[12px] font-medium text-[#737373]"
        >
          Display currency
        </label>
        <select
          id="cfg-currency"
          value={c.currency}
          onChange={(e) => onUpdate({ currency: e.target.value })}
          className="mt-1 h-9 w-full rounded-[8px] border border-[#e5e5e5] bg-white px-3 text-[14px] text-black focus:border-black focus:outline-none"
        >
          <option value="USD">USD ($)</option>
          <option value="EUR">EUR (€)</option>
          <option value="GBP">GBP (£)</option>
        </select>
      </div>
    </div>
  );
}
