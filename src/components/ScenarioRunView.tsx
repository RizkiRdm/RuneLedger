/**
 * Scenario Configuration & Interactive Simulation Controls (CAP-004, CAP-005, CAP-006).
 * Clearly separates configured assumptions from simulated engine outcomes.
 */

import {
  Copy,
  Layers,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  StepForward,
  Trash2,
} from 'lucide-react';
import type {
  BusinessModel,
  DemandSourceConfig,
  InventoryConfig,
  PaymentConfig,
  ProcessorConfig,
  ScenarioConfig,
  SimulationResult,
  SimulationStatus,
  ValidationResult,
} from '../domain/types';

interface ScenarioRunViewProps {
  model: BusinessModel;
  scenarios: ScenarioConfig[];
  activeScenario: ScenarioConfig;
  validation: ValidationResult;
  sessionStatus: SimulationStatus;
  liveProgress: { processedEvents: number; queuedEvents: number; currentTimeHours: number } | null;
  latestRun: SimulationResult | null;
  onSelectScenario: (id: string) => void;
  onUpdateScenario: (id: string, updater: (prev: ScenarioConfig) => ScenarioConfig) => void;
  onDuplicateScenario: (id: string) => void;
  onDeleteScenario: (id: string) => void;
  onRunFull: () => void;
  onStartStepped: () => void;
  onPauseResume: () => void;
  onStepTen: () => void;
  onStop: () => void;
  onRunBatch: (count: number) => void;
}

export function ScenarioRunView({
  model,
  scenarios,
  activeScenario,
  validation,
  sessionStatus,
  liveProgress,
  latestRun,
  onSelectScenario,
  onUpdateScenario,
  onDuplicateScenario,
  onDeleteScenario,
  onRunFull,
  onStartStepped,
  onPauseResume,
  onStepTen,
  onStop,
  onRunBatch,
}: ScenarioRunViewProps) {
  const demandBase = model.components.find((c) => c.type === 'demand_source')?.config as
    | DemandSourceConfig
    | undefined;
  const invBase = model.components.find((c) => c.type === 'inventory')?.config as
    | InventoryConfig
    | undefined;
  const procBase = model.components.find((c) => c.type === 'processor')?.config as
    | ProcessorConfig
    | undefined;
  const payBase = model.components.find((c) => c.type === 'payment')?.config as
    | PaymentConfig
    | undefined;

  const ov = activeScenario.overrides;
  const isActiveSession = sessionStatus === 'running' || sessionStatus === 'paused';

  const setOverride = (key: keyof ScenarioConfig['overrides'], value: number | boolean | undefined) => {
    onUpdateScenario(activeScenario.id, (prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      overrides: {
        ...prev.overrides,
        [key]: value,
      },
    }));
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left column: Scenario list */}
      <aside className="space-y-4 lg:col-span-4">
        <div className="bezel-outer-sm">
          <div className="bezel-inner-sm p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-black">Scenarios</h2>
              <button
                type="button"
                onClick={() => onDuplicateScenario(activeScenario.id)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e5e5e5] bg-white px-3 text-[12px] font-medium text-[#171717] hover:bg-[#f5f5f5] sm:min-h-0 sm:h-8"
              >
                <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                Copy
              </button>
            </div>
            <p className="mt-1 text-[13px] text-[#737373]">
              Make a copy to test changes without overwriting your baseline.
            </p>

          <ul className="mt-4 space-y-2">
            {scenarios.map((sc) => {
              const selected = sc.id === activeScenario.id;
              return (
                <li
                  key={sc.id}
                  className={`flex items-center justify-between gap-2 rounded-[10px] border p-3 transition-colors ${
                    selected
                      ? 'border-black bg-[#fafafa]'
                      : 'border-[#e5e5e5] bg-white hover:bg-[#fafafa]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectScenario(sc.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-[14px] font-medium text-black">
                      {sc.name}
                    </div>
                    <div className="mt-0.5 text-[12px] text-[#737373] tabular-nums">
                      Seed {sc.seed} · Max {sc.maxEvents.toLocaleString()} events
                    </div>
                  </button>
                  {scenarios.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteScenario(sc.id)}
                      aria-label={`Delete scenario ${sc.name}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#737373] hover:bg-[#fef2f2] hover:text-[#dc2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        </div>

        {/* Execution Controls card */}
        <div className="bezel-outer-sm">
          <div className="bezel-inner-sm p-5">
          <h2 className="text-[16px] font-semibold text-black">Run Test</h2>
          <p className="mt-1 text-[13px] text-[#737373]">
            Watch orders flow step by step, or run 20 repeats to measure range.
          </p>

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              disabled={!validation.valid}
              onClick={onRunFull}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-black px-4 text-[14px] font-medium text-[#fafafa] transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0 sm:h-10"
            >
              <Play className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Run Simulation
            </button>

            {!isActiveSession ? (
              <button
                type="button"
                disabled={!validation.valid}
                onClick={onStartStepped}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] bg-[#f5f5f5] px-3 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#eaeaea] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
                Start Step-by-Step Session
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={onPauseResume}
                  className="inline-flex h-9 items-center justify-center gap-1 rounded-[8px] bg-[#f5f5f5] px-2 text-[12px] font-medium text-[#171717] hover:bg-[#eaeaea]"
                >
                  {sessionStatus === 'paused' ? (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      Pause
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={sessionStatus === 'paused'}
                  onClick={onStepTen}
                  className="inline-flex h-9 items-center justify-center gap-1 rounded-[8px] bg-[#f5f5f5] px-2 text-[12px] font-medium text-[#171717] hover:bg-[#eaeaea] disabled:opacity-40"
                >
                  <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
                  +10
                </button>
                <button
                  type="button"
                  onClick={onStop}
                  className="inline-flex h-9 items-center justify-center gap-1 rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-2 text-[12px] font-medium text-[#991b1b] hover:bg-[#fee2e2]"
                >
                  <Square className="h-3 w-3" aria-hidden="true" />
                  Stop
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={!validation.valid}
              onClick={() => onRunBatch(20)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-[#e5e5e5] bg-white px-3 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0 sm:h-9"
            >
              <Layers className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Run 20 tests
            </button>
          </div>

          {!validation.valid && (
            <p className="mt-3 text-[12px] text-[#dc2626]">
              Resolve validation errors in Model Builder before running.
            </p>
          )}

          {liveProgress && isActiveSession && (
            <div className="mt-4 rounded-[10px] bg-[#f5f5f5] p-3 text-[12px] text-[#171717] tabular-nums">
              <div className="font-medium">
                Session status: {sessionStatus === 'paused' ? 'Paused' : 'Running'}
              </div>
              <div className="mt-1 text-[#737373]">
                Processed: {liveProgress.processedEvents} · Queued: {liveProgress.queuedEvents} · Time: h{liveProgress.currentTimeHours.toFixed(2)}
              </div>
            </div>
          )}

          {latestRun && (
            <div className="mt-4 border-t border-[#e5e5e5] pt-3 text-[12px] text-[#737373]">
              Last run: <strong className="font-medium text-black">{latestRun.status.replaceAll('_', ' ')}</strong> · {latestRun.metrics.fulfilledOrders} completed · {latestRun.metrics.violationCount} rule break{latestRun.metrics.violationCount === 1 ? '' : 's'}
            </div>
          )}
        </div>
        </div>
      </aside>

      {/* Right column: Configured Assumptions Form */}
      <div className="space-y-6 lg:col-span-8">
        <div
          data-tour="scenario-assumptions"
          className="bezel-outer-sm"
        >
          <div className="bezel-inner-sm p-5 sm:p-6">
          <div className="flex flex-col gap-2 border-b border-[#e5e5e5] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-[12px] text-[#737373]">Test assumptions</div>
              <h2 className="text-[18px] font-semibold tracking-tight text-black">
                {activeScenario.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateScenario(activeScenario.id, (prev) => ({
                  ...prev,
                  overrides: {},
                }))
              }
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] border border-[#e5e5e5] bg-white px-2.5 text-[12px] font-medium text-[#737373] hover:text-black"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset overrides to model
            </button>
          </div>

          <div className="mt-5">
            <label
              htmlFor="scen-name"
              className="block text-[12px] font-medium text-[#737373]"
            >
              Scenario name
            </label>
            <input
              id="scen-name"
              type="text"
              value={activeScenario.name}
              onChange={(e) =>
                onUpdateScenario(activeScenario.id, (prev) => ({
                  ...prev,
                  name: e.target.value,
                }))
              }
              className="mt-1 h-10 w-full max-w-[440px] rounded-[10px] border border-[#e5e5e5] px-3 text-[14px] font-medium text-black focus:border-black focus:outline-none sm:h-9"
            />
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="ov-stock" className="block text-[12px] font-medium text-[#737373]">
                Initial inventory (units)
              </label>
              <input
                id="ov-stock"
                type="number"
                min={0}
                value={ov.initialStock ?? invBase?.initialStock ?? 0}
                onChange={(e) => setOverride('initialStock', Number(e.target.value))}
                className="mt-1 h-9 w-full rounded-[8px] border border-[#e5e5e5] px-3 text-[14px] tabular-nums text-black focus:border-black focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ov-orders" className="block text-[12px] font-medium text-[#737373]">
                Incoming demand (orders)
              </label>
              <input
                id="ov-orders"
                type="number"
                min={1}
                max={50000}
                value={ov.totalOrders ?? demandBase?.totalOrders ?? 1}
                onChange={(e) => setOverride('totalOrders', Math.round(Number(e.target.value)))}
                className="mt-1 h-9 w-full rounded-[8px] border border-[#e5e5e5] px-3 text-[14px] tabular-nums text-black focus:border-black focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ov-cap" className="block text-[12px] font-medium text-[#737373]">
                Processing capacity (orders/hr)
              </label>
              <input
                id="ov-cap"
                type="number"
                min={1}
                value={ov.capacityPerHour ?? procBase?.capacityPerHour ?? 1}
                onChange={(e) => setOverride('capacityPerHour', Math.round(Number(e.target.value)))}
                className="mt-1 h-9 w-full rounded-[8px] border border-[#e5e5e5] px-3 text-[14px] tabular-nums text-black focus:border-black focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ov-fail" className="block text-[12px] font-medium text-[#737373]">
                Payment failure probability (0–1)
              </label>
              <input
                id="ov-fail"
                type="number"
                step={0.01}
                min={0}
                max={1}
                value={ov.failureProbability ?? payBase?.failureProbability ?? 0}
                onChange={(e) => setOverride('failureProbability', Number(e.target.value))}
                className="mt-1 h-9 w-full rounded-[8px] border border-[#e5e5e5] px-3 text-[14px] tabular-nums text-black focus:border-black focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ov-price" className="block text-[12px] font-medium text-[#737373]">
                Unit price ($)
              </label>
              <input
                id="ov-price"
                type="number"
                step={0.5}
                min={0}
                value={ov.unitPrice ?? invBase?.unitPrice ?? 0}
                onChange={(e) => setOverride('unitPrice', Number(e.target.value))}
                className="mt-1 h-9 w-full rounded-[8px] border border-[#e5e5e5] px-3 text-[14px] tabular-nums text-black focus:border-black focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ov-cost" className="block text-[12px] font-medium text-[#737373]">
                Unit cost ($)
              </label>
              <input
                id="ov-cost"
                type="number"
                step={0.5}
                min={0}
                value={ov.unitCost ?? invBase?.unitCost ?? 0}
                onChange={(e) => setOverride('unitCost', Number(e.target.value))}
                className="mt-1 h-9 w-full rounded-[8px] border border-[#e5e5e5] px-3 text-[14px] tabular-nums text-black focus:border-black focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label htmlFor="ov-pattern" className="block text-[12px] font-medium text-[#737373]">
                Demand timing pattern
              </label>
              <select
                id="ov-pattern"
                value={ov.arrivalPattern ?? demandBase?.arrivalPattern ?? 'uniform'}
                onChange={(e) =>
                  onUpdateScenario(activeScenario.id, (prev) => ({
                    ...prev,
                    updatedAt: new Date().toISOString(),
                    overrides: {
                      ...prev.overrides,
                      arrivalPattern: e.target.value as DemandSourceConfig['arrivalPattern'],
                    },
                  }))
                }
                className="mt-1 h-10 w-full rounded-[8px] border border-[#e5e5e5] bg-white px-3 text-[14px] text-black focus:border-black focus:outline-none sm:h-9"
              >
                <option value="uniform">Steady pace (uniform across window)</option>
                <option value="launch_spike">Launch / flash-sale wave (60% peak surge)</option>
                <option value="frontloaded">Busy early (front-loaded demand)</option>
                <option value="burst">Four short bursts</option>
              </select>
            </div>
          </div>

          <div className="mt-5">
            <label className="flex items-start gap-2.5 rounded-[12px] border border-[#e5e5e5] bg-[#fafafa] p-3.5 text-[13px]">
              <input
                type="checkbox"
                checked={ov.enforceHardCapacity ?? procBase?.enforceHardCapacity ?? true}
                onChange={(e) => setOverride('enforceHardCapacity', e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-black"
              />
              <span>
                <span className="font-medium text-black">Enforce hourly capacity limit</span>
                <span className="block text-[12px] text-[#737373]">
                  Wait until the next hour when processing speed is full.
                </span>
              </span>
            </label>
          </div>
          </div>
        </div>

        {/* Progressive disclosure: Advanced technical options */}
        <details className="bezel-outer-sm group">
          <summary className="bezel-inner-sm flex cursor-pointer list-none items-center justify-between px-5 py-4 text-[14px] font-semibold text-black hover:bg-[#fafafa]">
            <span>Advanced options (random seed, oversell test, safety limits)</span>
            <span className="text-[12px] font-normal text-[#737373] group-open:hidden">Show</span>
            <span className="hidden text-[12px] font-normal text-[#737373] group-open:inline">Hide</span>
          </summary>
          <div className="bezel-inner-sm mt-px space-y-5 border-t border-[#f0f0f0] p-5 sm:p-6">
            <div>
              <label
                htmlFor="scen-seed"
                className="block text-[12px] font-medium text-[#737373]"
              >
                Random seed (keeps runs reproducible)
              </label>
              <div className="mt-1 flex max-w-[360px] gap-2">
                <input
                  id="scen-seed"
                  type="text"
                  value={activeScenario.seed}
                  onChange={(e) =>
                    onUpdateScenario(activeScenario.id, (prev) => ({
                      ...prev,
                      seed: e.target.value,
                    }))
                  }
                  className="h-10 flex-1 rounded-[10px] border border-[#e5e5e5] px-3 font-mono text-[13px] text-black focus:border-black focus:outline-none sm:h-9"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateScenario(activeScenario.id, (prev) => ({
                      ...prev,
                      seed: String(Math.floor(Date.now() % 100000)),
                    }))
                  }
                  title="Generate new seed"
                  className="inline-flex h-10 items-center gap-1 rounded-[10px] bg-[#f5f5f5] px-3 text-[12px] font-medium text-[#171717] hover:bg-[#eaeaea] sm:h-9"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  New
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-[12px] border border-[#e5e5e5] bg-[#fafafa] p-3.5 text-[13px]">
              <input
                type="checkbox"
                checked={ov.allowOversell ?? invBase?.allowOversell ?? false}
                onChange={(e) => setOverride('allowOversell', e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-black"
              />
              <span>
                <span className="font-medium text-black">Allow overselling (test guard)</span>
                <span className="block text-[12px] text-[#737373]">
                  Turns off the negative-stock check so you can see how rule breaks are reported.
                </span>
              </span>
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="lim-events" className="block text-[12px] font-medium text-[#737373]">
                  Max simulated steps
                </label>
                <input
                  id="lim-events"
                  type="number"
                  min={10}
                  max={100000}
                  value={activeScenario.maxEvents}
                  onChange={(e) =>
                    onUpdateScenario(activeScenario.id, (prev) => ({
                      ...prev,
                      maxEvents: Math.round(Number(e.target.value)),
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-[10px] border border-[#e5e5e5] px-3 text-[14px] tabular-nums text-black focus:border-black focus:outline-none sm:h-9"
                />
              </div>
              <div>
                <label htmlFor="lim-time" className="block text-[12px] font-medium text-[#737373]">
                  Max simulated hours
                </label>
                <input
                  id="lim-time"
                  type="number"
                  min={1}
                  max={1000}
                  value={activeScenario.maxTimeHours}
                  onChange={(e) =>
                    onUpdateScenario(activeScenario.id, (prev) => ({
                      ...prev,
                      maxTimeHours: Number(e.target.value),
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-[10px] border border-[#e5e5e5] px-3 text-[14px] tabular-nums text-black focus:border-black focus:outline-none sm:h-9"
                />
              </div>
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
