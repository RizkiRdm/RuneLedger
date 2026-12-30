/**
 * Multi-Scenario Comparison View (3 to 5 auto-run columns).
 * Automatically runs any missing scenario snapshots so zero cells stay stuck at "Not run".
 * Switches seamlessly to tappable delta cards on mobile (< 768px).
 */

import { useEffect, useMemo, useState } from 'react';
import { Award, FileText, Plus, X } from 'lucide-react';
import { buildComparisonTakeaway } from '../domain/insights';
import type { BusinessModel, ScenarioConfig, SimulationResult } from '../domain/types';
import { runSimulation } from '../engine/simulator';
import { getArrivalPatternLabel } from '../rules/visualBuilder';
import { formatMoney, formatPercent } from '../utils/format';
import { ScenarioComparisonChart } from './Charts';

interface CompareViewProps {
  model: BusinessModel;
  scenarios: ScenarioConfig[];
  runsByScenario: Record<string, SimulationResult[]>;
  onRunScenario?: (scenarioId: string) => void;
  onOpenReport?: (results: SimulationResult[]) => void;
}

const MAX_COMPARE_COLUMNS = 5;

function scenarioFingerprint(sc: ScenarioConfig): string {
  return JSON.stringify({
    id: sc.id,
    seed: sc.seed,
    ov: sc.overrides,
    updatedAt: sc.updatedAt,
  });
}

export function CompareView({
  model,
  scenarios,
  runsByScenario,
  onOpenReport,
}: CompareViewProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    scenarios.slice(0, Math.min(3, scenarios.length)).map((s) => s.id)
  );
  const [autoCache, setAutoCache] = useState<Record<string, { key: string; result: SimulationResult }>>({});

  // Keep selectedIds synchronized when scenarios are added/removed
  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => scenarios.some((s) => s.id === id));
      if (valid.length >= 2) return valid.slice(0, MAX_COMPARE_COLUMNS);
      const additions = scenarios
        .map((s) => s.id)
        .filter((id) => !valid.includes(id));
      return [...valid, ...additions].slice(0, Math.min(MAX_COMPARE_COLUMNS, scenarios.length));
    });
  }, [scenarios]);

  const selectedScenarios = useMemo(
    () =>
      selectedIds
        .map((id) => scenarios.find((s) => s.id === id))
        .filter((s): s is ScenarioConfig => Boolean(s)),
    [selectedIds, scenarios]
  );

  // Auto-run missing or updated scenarios cleanly in the background
  useEffect(() => {
    const missing: Array<{ id: string; key: string; sc: ScenarioConfig }> = [];
    for (const sc of selectedScenarios) {
      const key = scenarioFingerprint(sc);
      const cached = autoCache[sc.id];
      if (!cached || cached.key !== key) {
        missing.push({ id: sc.id, key, sc });
      }
    }
    if (missing.length === 0) return;

    const timer = window.setTimeout(() => {
      setAutoCache((prev) => {
        const next = { ...prev };
        for (const item of missing) {
          try {
            next[item.id] = {
              key: item.key,
              result: runSimulation(model, item.sc, { recordMaxEvents: 0 }),
            };
          } catch {
            // Keep existing saved run fallback
          }
        }
        return next;
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [model, selectedScenarios, autoCache]);

  const columns = useMemo(
    () =>
      selectedScenarios.map((sc) => ({
        scenario: sc,
        result: autoCache[sc.id]?.result ?? runsByScenario[sc.id]?.[0] ?? null,
      })),
    [selectedScenarios, autoCache, runsByScenario]
  );

  const availableToAdd = scenarios.filter((s) => !selectedIds.includes(s.id));
  const baseline = columns[0]?.result ?? null;
  const currency = baseline?.assumptions.currency ?? 'USD';

  const bestMargin = useMemo(() => {
    const valid = columns.map((c) => c.result?.metrics.netMargin).filter((v): v is number => typeof v === 'number');
    return valid.length > 0 ? Math.max(...valid) : null;
  }, [columns]);

  const bestFulfilled = useMemo(() => {
    const valid = columns.map((c) => c.result?.metrics.fulfilledOrders).filter((v): v is number => typeof v === 'number');
    return valid.length > 0 ? Math.max(...valid) : null;
  }, [columns]);

  const metricRows: Array<{
    label: string;
    unit: string;
    higherIsBetter?: boolean;
    lowerIsBetter?: boolean;
    getVal: (r: SimulationResult) => number;
    format?: (v: number) => string;
  }> = [
    { label: 'Incoming orders', unit: 'orders', getVal: (r) => r.metrics.incomingOrders },
    { label: 'Fulfilled orders', unit: 'orders', higherIsBetter: true, getVal: (r) => r.metrics.fulfilledOrders },
    { label: 'Out of stock / rejected', unit: 'orders', lowerIsBetter: true, getVal: (r) => r.metrics.rejectedOrders },
    { label: 'Failed payments', unit: 'payments', lowerIsBetter: true, getVal: (r) => r.metrics.failedPayments },
    { label: 'Recovered via retry', unit: 'payments', higherIsBetter: true, getVal: (r) => r.metrics.recoveredPayments ?? 0 },
    { label: 'Refunded orders', unit: 'orders', lowerIsBetter: true, getVal: (r) => r.metrics.refundedOrders ?? 0 },
    { label: 'Units restocked', unit: 'units', getVal: (r) => r.metrics.unitsRestocked },
    { label: 'Gross revenue', unit: currency, higherIsBetter: true, getVal: (r) => r.metrics.grossRevenue, format: (v) => formatMoney(v, currency) },
    { label: 'Total cost', unit: currency, lowerIsBetter: true, getVal: (r) => r.metrics.totalCost, format: (v) => formatMoney(v, currency) },
    { label: 'Net profit / margin', unit: currency, higherIsBetter: true, getVal: (r) => r.metrics.netMargin, format: (v) => formatMoney(v, currency) },
    { label: 'Rule breaks', unit: 'breaks', lowerIsBetter: true, getVal: (r) => r.metrics.violationCount },
  ];

  const assumptionRows: Array<{
    label: string;
    getVal: (r: SimulationResult) => string;
  }> = [
    { label: 'Starting stock', getVal: (r) => `${r.assumptions.initialStock} units` },
    { label: 'Incoming demand', getVal: (r) => `${r.assumptions.totalOrders} orders` },
    { label: 'Processing speed', getVal: (r) => `${r.assumptions.capacityPerHour}/hr` },
    { label: 'Payment fail / retry', getVal: (r) => `${formatPercent(r.assumptions.failureProbability)} · ${r.assumptions.retryOnFailure ? `Retry x${r.assumptions.maxPaymentRetries ?? 1}` : 'Off'}` },
    { label: 'Auto-restock', getVal: (r) => (r.assumptions.enableAutoRestock ? `+${r.assumptions.restockQuantity ?? 0} (${r.assumptions.restockLeadTimeHours ?? 1}h)` : 'Off') },
    { label: 'Refund rate', getVal: (r) => formatPercent(r.assumptions.refundProbability ?? 0) },
    { label: 'Demand timing', getVal: (r) => getArrivalPatternLabel(r.assumptions.arrivalPattern ?? 'uniform') },
    { label: 'Random seed', getVal: (r) => r.assumptions.seed },
  ];

  const pairedTakeaway =
    columns[0]?.result && columns[1]?.result
      ? buildComparisonTakeaway(
          columns[0].scenario.name,
          columns[0].result,
          columns[1].scenario.name,
          columns[1].result
        )
      : null;

  const readyResults = columns.map((c) => c.result).filter((r): r is SimulationResult => Boolean(r));

  return (
    <div className="space-y-6">
      {/* Header & Column Picker */}
      <div className="bezel-outer-sm">
        <div className="bezel-inner-sm flex flex-col gap-3 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-[17px] font-semibold text-black">
              Compare Scenarios ({columns.length}/{MAX_COMPARE_COLUMNS})
            </h2>
            <p className="mt-0.5 text-[13px] text-[#737373]">
              Missing snapshots run automatically so every column stays up to date.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {availableToAdd.length > 0 && columns.length < MAX_COMPARE_COLUMNS && (
              <select
                aria-label="Add scenario column"
                defaultValue=""
                onChange={(e) => {
                  const id = e.target.value;
                  if (id && !selectedIds.includes(id)) {
                    setSelectedIds((prev) => [...prev, id].slice(0, MAX_COMPARE_COLUMNS));
                  }
                  e.target.value = '';
                }}
                className="h-9 rounded-full border border-[#e5e5e5] bg-white px-3 text-[12px] font-medium text-black focus:border-black focus:outline-none"
              >
                <option value="">+ Add column...</option>
                {availableToAdd.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            {onOpenReport && readyResults.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenReport(readyResults)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-black px-4 text-[12px] font-medium text-white hover:opacity-90 sm:min-h-0 sm:h-9"
              >
                <FileText className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                Export Report
              </button>
            )}
          </div>
        </div>

        {/* Active column chips */}
        <div className="flex flex-wrap gap-2 px-5 pb-4">
          {columns.map((col, idx) => (
            <span
              key={col.scenario.id}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium ${
                idx === 0
                  ? 'bg-black text-white'
                  : 'bg-[#f5f5f5] text-[#171717] ring-1 ring-black/[0.06]'
              }`}
            >
              <span className="font-mono text-[10px] opacity-70">{String.fromCharCode(65 + idx)}</span>
              {col.scenario.name}
              {col.result && col.result.metrics.netMargin === bestMargin && columns.length > 1 && (
                <Award className="h-3 w-3 text-[#059669]" aria-label="Highest profit" />
              )}
              {columns.length > 1 && idx > 0 && (
                <button
                  type="button"
                  aria-label={`Remove ${col.scenario.name}`}
                  onClick={() => setSelectedIds((prev) => prev.filter((id) => id !== col.scenario.id))}
                  className="ml-0.5 rounded-full p-0.5 opacity-60 hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
          {availableToAdd.length > 0 && columns.length < MAX_COMPARE_COLUMNS && (
            <button
              type="button"
              onClick={() =>
                setSelectedIds((prev) => [...prev, availableToAdd[0].id].slice(0, MAX_COMPARE_COLUMNS))
              }
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#d4d4d4] px-3 py-1 text-[12px] font-medium text-[#525252] hover:border-black hover:text-black"
            >
              <Plus className="h-3 w-3" />
              Compare {availableToAdd[0].name}
            </button>
          )}
        </div>
      </div>

      {/* Takeaway + Side-by-Side Chart for A vs B */}
      {pairedTakeaway && columns[0]?.result && columns[1]?.result && (
        <div className="space-y-4">
          <div className="rounded-[14px] border border-[#e5e5e5] bg-white p-5">
            <h3 className="text-[15px] font-semibold text-black">{pairedTakeaway.headline}</h3>
            <p className="mt-1 text-[13px] text-[#525252]">{pairedTakeaway.summary}</p>
          </div>
          <div className="rounded-[14px] border border-[#e5e5e5] bg-white p-5">
            <ScenarioComparisonChart
              title={`${columns[0].scenario.name} vs ${columns[1].scenario.name}`}
              leftLabel={columns[0].scenario.name}
              rightLabel={columns[1].scenario.name}
              items={[
                {
                  label: 'Completed orders',
                  valueA: columns[0].result.metrics.fulfilledOrders,
                  valueB: columns[1].result.metrics.fulfilledOrders,
                  format: (v) => String(v),
                },
                {
                  label: 'Missed (stock)',
                  valueA: columns[0].result.metrics.rejectedOrders,
                  valueB: columns[1].result.metrics.rejectedOrders,
                  format: (v) => String(v),
                },
                {
                  label: 'Net profit',
                  valueA: columns[0].result.metrics.netMargin,
                  valueB: columns[1].result.metrics.netMargin,
                  format: (v) => formatMoney(v, columns[0].result!.assumptions.currency),
                },
              ]}
            />
          </div>
        </div>
      )}

      {/* Mobile Cards (< 768px) — Simulated Outcomes */}
      <div className="space-y-3 md:hidden" data-testid="compare-outcomes-mobile-cards">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-[#737373]">
          Simulated Outcomes
        </div>
        {metricRows.map((row) => {
          const baseVal = baseline ? row.getVal(baseline) : null;
          return (
            <div
              key={row.label}
              className="rounded-[14px] border border-black/[0.06] bg-white p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-semibold text-black">
                  {row.label} <span className="font-normal text-[#737373]">({row.unit})</span>
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {columns.map((col, idx) => {
                  const val = col.result ? row.getVal(col.result) : null;
                  const delta = val !== null && baseVal !== null && idx > 0 ? val - baseVal : null;
                  return (
                    <div key={col.scenario.id} className="rounded-[10px] bg-[#fafafa] p-2.5">
                      <div className="truncate text-[11px] text-[#737373]">
                        {String.fromCharCode(65 + idx)} · {col.scenario.name}
                      </div>
                      <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-black">
                        {val !== null ? (row.format ? row.format(val) : String(val)) : 'Running…'}
                      </div>
                      {delta !== null && (
                        <div className={`font-mono text-[11px] tabular-nums ${delta > 0 ? 'text-[#047857]' : delta < 0 ? 'text-[#991b1b]' : 'text-[#737373]'}`}>
                          {delta > 0 ? '+' : ''}
                          {row.format ? row.format(delta) : delta.toFixed(0)} vs A
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Multi-Column Matrix (>= 768px) */}
      <div className="hidden overflow-x-auto rounded-[16px] border border-[#e5e5e5] bg-white md:block">
        <table className="w-full min-w-[680px] text-left text-[13px]">
          <thead className="border-b border-[#e5e5e5] bg-[#fafafa] text-[#737373]">
            <tr>
              <th className="px-4 py-3 font-medium">Simulated Outcome</th>
              {columns.map((col, idx) => (
                <th key={col.scenario.id} className="px-4 py-3 text-right font-medium text-black">
                  <span className="mr-1 font-mono text-[11px] text-[#737373]">
                    {String.fromCharCode(65 + idx)}
                  </span>
                  {col.scenario.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5e5e5]">
            {metricRows.map((row) => {
              const vals = columns.map((c) => (c.result ? row.getVal(c.result) : null));
              const nums = vals.filter((v): v is number => v !== null);
              const bestVal =
                row.higherIsBetter && nums.length > 1
                  ? Math.max(...nums)
                  : row.lowerIsBetter && nums.length > 1
                    ? Math.min(...nums)
                    : null;
              return (
                <tr key={row.label} className="hover:bg-[#fafafa]">
                  <td className="px-4 py-2.5 text-[#171717]">
                    {row.label} <span className="text-[#737373]">({row.unit})</span>
                  </td>
                  {columns.map((col, idx) => {
                    const v = vals[idx];
                    const isBest = v !== null && bestVal !== null && v === bestVal && new Set(nums).size > 1;
                    const delta = v !== null && vals[0] !== null && idx > 0 ? v - vals[0] : null;
                    return (
                      <td
                        key={col.scenario.id}
                        className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                          isBest ? 'bg-[#ecfdf5]/60 font-semibold text-[#047857]' : 'text-black'
                        }`}
                      >
                        <div>{v !== null ? (row.format ? row.format(v) : String(v)) : '…'}</div>
                        {delta !== null && delta !== 0 && (
                          <div className="text-[11px] font-normal text-[#737373]">
                            {delta > 0 ? '+' : ''}
                            {row.format ? row.format(delta) : delta.toFixed(0)} vs A
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards (< 768px) — Configured Assumptions */}
      <div className="space-y-2.5 md:hidden" data-testid="compare-assumptions-mobile-cards">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-[#737373]">
          Configured Assumptions
        </div>
        {assumptionRows.map((row) => (
          <div
            key={row.label}
            className="rounded-[14px] border border-black/[0.06] bg-white p-3.5"
          >
            <div className="text-[12px] font-medium text-[#737373]">{row.label}</div>
            <div className="mt-2 space-y-1">
              {columns.map((col, idx) => (
                <div key={col.scenario.id} className="flex items-center justify-between text-[12px]">
                  <span className="truncate text-[#525252]">
                    {String.fromCharCode(65 + idx)} · {col.scenario.name}
                  </span>
                  <span className="ml-2 shrink-0 font-mono text-black">
                    {col.result ? row.getVal(col.result) : '…'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Assumptions Matrix (>= 768px) */}
      <div className="hidden overflow-x-auto rounded-[16px] border border-[#e5e5e5] bg-white md:block">
        <table className="w-full min-w-[680px] text-left text-[13px]">
          <thead className="border-b border-[#e5e5e5] bg-[#fafafa] text-[#737373]">
            <tr>
              <th className="px-4 py-3 font-medium">Configured Assumption</th>
              {columns.map((col, idx) => (
                <th key={col.scenario.id} className="px-4 py-3 text-right font-medium">
                  {String.fromCharCode(65 + idx)} · {col.scenario.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5e5e5]">
            {assumptionRows.map((row) => (
              <tr key={row.label}>
                <td className="px-4 py-2.5 text-[#171717]">{row.label}</td>
                {columns.map((col) => (
                  <td key={col.scenario.id} className="px-4 py-2.5 text-right font-mono text-[#525252]">
                    {col.result ? row.getVal(col.result) : '…'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {bestFulfilled !== null && columns.length >= 2 && (
        <div className="text-[12px] text-[#737373]">
          Green cells highlight the strongest result across active columns.
        </div>
      )}
    </div>
  );
}
