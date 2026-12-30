/**
 * Side-by-side Scenario Comparison view (CAP-007, REQ-015).
 * Explicitly labels units, assumptions, deltas, and missing (unrun) metrics.
 */

import { useState } from 'react';
import { Play } from 'lucide-react';
import { buildComparisonTakeaway } from '../domain/insights';
import type { ScenarioConfig, SimulationResult } from '../domain/types';
import { getArrivalPatternLabel } from '../rules/visualBuilder';
import { formatMoney, formatPercent } from '../utils/format';
import { ScenarioComparisonChart } from './Charts';

interface CompareViewProps {
  scenarios: ScenarioConfig[];
  runsByScenario: Record<string, SimulationResult[]>;
  onRunScenario: (scenarioId: string) => void;
}

export function CompareView({
  scenarios,
  runsByScenario,
  onRunScenario,
}: CompareViewProps) {
  const [leftId, setLeftId] = useState<string>(scenarios[0]?.id ?? '');
  const [rightId, setRightId] = useState<string>(
    scenarios[1]?.id ?? scenarios[0]?.id ?? ''
  );

  const leftScenario = scenarios.find((s) => s.id === leftId) ?? scenarios[0];
  const rightScenario = scenarios.find((s) => s.id === rightId) ?? scenarios[0];
  const leftRun = leftScenario ? runsByScenario[leftScenario.id]?.[0] ?? null : null;
  const rightRun = rightScenario ? runsByScenario[rightScenario.id]?.[0] ?? null : null;

  const currency = leftRun?.assumptions.currency ?? rightRun?.assumptions.currency ?? 'USD';

  const metricRows: Array<{
    label: string;
    unit: string;
    getVal: (r: SimulationResult) => number;
    format?: (v: number) => string;
  }> = [
    { label: 'Incoming orders', unit: 'orders', getVal: (r) => r.metrics.incomingOrders },
    { label: 'Fulfilled orders', unit: 'orders', getVal: (r) => r.metrics.fulfilledOrders },
    { label: 'Rejected orders', unit: 'orders', getVal: (r) => r.metrics.rejectedOrders },
    { label: 'Failed payments', unit: 'payments', getVal: (r) => r.metrics.failedPayments },
    { label: 'Remaining inventory', unit: 'units', getVal: (r) => r.metrics.remainingInventory },
    {
      label: 'Gross revenue',
      unit: currency,
      getVal: (r) => r.metrics.grossRevenue,
      format: (v) => formatMoney(v, currency),
    },
    {
      label: 'Total cost',
      unit: currency,
      getVal: (r) => r.metrics.totalCost,
      format: (v) => formatMoney(v, currency),
    },
    {
      label: 'Net margin',
      unit: currency,
      getVal: (r) => r.metrics.netMargin,
      format: (v) => formatMoney(v, currency),
    },
    { label: 'Processed events', unit: 'events', getVal: (r) => r.metrics.processedEventCount },
    { label: 'Invariant violations', unit: 'violations', getVal: (r) => r.metrics.violationCount },
  ];

  const assumptionRows: Array<{
    label: string;
    getVal: (r: SimulationResult) => string;
  }> = [
    { label: 'Random seed', getVal: (r) => r.assumptions.seed },
    { label: 'Starting inventory', getVal: (r) => `${r.assumptions.initialStock} units` },
    { label: 'Incoming demand', getVal: (r) => `${r.assumptions.totalOrders} orders` },
    { label: 'Processing capacity', getVal: (r) => `${r.assumptions.capacityPerHour} / hr` },
    { label: 'Payment failure prob', getVal: (r) => formatPercent(r.assumptions.failureProbability) },
    {
      label: 'Demand timing',
      getVal: (r) => getArrivalPatternLabel(r.assumptions.arrivalPattern ?? 'uniform'),
    },
    { label: 'Oversell allowed', getVal: (r) => (r.assumptions.allowOversell ? 'Yes' : 'No') },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 rounded-[14px] border border-[#e5e5e5] bg-white p-5 md:grid-cols-2">
        <div>
          <label htmlFor="cmp-left" className="block text-[12px] font-medium text-[#737373]">
            Scenario A (baseline)
          </label>
          <div className="mt-1 flex gap-2">
            <select
              id="cmp-left"
              value={leftScenario?.id ?? ''}
              onChange={(e) => setLeftId(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-[8px] border border-[#e5e5e5] bg-white px-3 text-[14px] text-black focus:border-black focus:outline-none sm:h-9"
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {leftScenario && (
              <button
                type="button"
                onClick={() => onRunScenario(leftScenario.id)}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] bg-[#f5f5f5] px-3 text-[12px] font-medium text-[#171717] hover:bg-[#eaeaea]"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Run A
              </button>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="cmp-right" className="block text-[12px] font-medium text-[#737373]">
            Scenario B (variant)
          </label>
          <div className="mt-1 flex gap-2">
            <select
              id="cmp-right"
              value={rightScenario?.id ?? ''}
              onChange={(e) => setRightId(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-[8px] border border-[#e5e5e5] bg-white px-3 text-[14px] text-black focus:border-black focus:outline-none sm:h-9"
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {rightScenario && (
              <button
                type="button"
                onClick={() => onRunScenario(rightScenario.id)}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[8px] bg-[#f5f5f5] px-3 text-[12px] font-medium text-[#171717] hover:bg-[#eaeaea]"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Run B
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Plain-English Comparison Takeaway + Visual Comparison Charts */}
      {(() => {
        const takeaway = buildComparisonTakeaway(
          leftScenario?.name ?? 'Scenario A',
          leftRun,
          rightScenario?.name ?? 'Scenario B',
          rightRun
        );
        if (!leftRun || !rightRun || !takeaway) return null;
        return (
          <>
            <section
              aria-label="Comparison takeaway"
              className="rounded-[14px] border border-[#e5e5e5] bg-white p-5"
            >
              <h2 className="text-[15px] font-semibold tracking-tight text-black">
                {takeaway.headline}
              </h2>
              <p className="mt-1 text-[13px] leading-[20px] text-[#737373]">
                {takeaway.summary}
              </p>
              <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-[#171717]">
                {takeaway.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <span className="text-[#737373]" aria-hidden="true">·</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <ScenarioComparisonChart
                title="Order Outcomes Comparison"
                leftLabel={leftScenario?.name ?? 'Scenario A'}
                rightLabel={rightScenario?.name ?? 'Scenario B'}
                items={[
                  {
                    label: 'Fulfilled orders',
                    valueA: leftRun.metrics.fulfilledOrders,
                    valueB: rightRun.metrics.fulfilledOrders,
                    format: (v) => v.toLocaleString(),
                  },
                  {
                    label: 'Rejected orders',
                    valueA: leftRun.metrics.rejectedOrders,
                    valueB: rightRun.metrics.rejectedOrders,
                    format: (v) => v.toLocaleString(),
                  },
                  {
                    label: 'Failed payments',
                    valueA: leftRun.metrics.failedPayments,
                    valueB: rightRun.metrics.failedPayments,
                    format: (v) => v.toLocaleString(),
                  },
                ]}
              />
              <ScenarioComparisonChart
                title="Financial Outcome Comparison"
                leftLabel={leftScenario?.name ?? 'Scenario A'}
                rightLabel={rightScenario?.name ?? 'Scenario B'}
                items={[
                  {
                    label: 'Gross revenue',
                    valueA: leftRun.metrics.grossRevenue,
                    valueB: rightRun.metrics.grossRevenue,
                    format: (v) => formatMoney(v, currency),
                  },
                  {
                    label: 'Total cost',
                    valueA: leftRun.metrics.totalCost,
                    valueB: rightRun.metrics.totalCost,
                    format: (v) => formatMoney(v, currency),
                  },
                  {
                    label: 'Net margin',
                    valueA: leftRun.metrics.netMargin,
                    valueB: rightRun.metrics.netMargin,
                    format: (v) => formatMoney(v, currency),
                  },
                ]}
              />
            </div>
          </>
        );
      })()}

      {/* Outcomes Comparison (Mobile Cards < 768px, Desktop Table >= 768px) */}
      <div className="bezel-outer-sm">
        <div className="bezel-inner-sm overflow-hidden">
          <div className="border-b border-[#f0f0f0] px-5 py-3 md:hidden">
            <h3 className="text-[14px] font-semibold text-black">Outcome Comparison</h3>
            <p className="text-[12px] text-[#737373]">
              A: {leftScenario?.name ?? 'Scenario A'} · B: {rightScenario?.name ?? 'Scenario B'}
            </p>
          </div>
          <div className="divide-y divide-[#f0f0f0] md:hidden" data-testid="compare-outcomes-mobile-cards">
            {metricRows.map((row) => {
              const va = leftRun ? row.getVal(leftRun) : null;
              const vb = rightRun ? row.getVal(rightRun) : null;
              const fmt = row.format ?? ((v: number) => v.toLocaleString());
              const delta = va !== null && vb !== null ? vb - va : null;
              const sign = delta !== null && delta > 0 ? '+' : '';
              return (
                <div key={row.label} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-black">
                      {row.label}{' '}
                      <span className="font-normal text-[#737373]">({row.unit})</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-[#f5f5f5] px-2.5 py-0.5 font-mono text-[12px] font-semibold tabular-nums text-black">
                      {delta !== null ? `${sign}${fmt(delta)}` : '—'}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-[12px]">
                    <div className="rounded-[10px] bg-[#fafafa] px-3 py-2">
                      <div className="text-[#737373]">Scenario A</div>
                      <div className="mt-0.5 font-mono font-medium tabular-nums text-[#171717]">
                        {va !== null ? fmt(va) : 'Not run'}
                      </div>
                    </div>
                    <div className="rounded-[10px] bg-[#fafafa] px-3 py-2">
                      <div className="text-[#737373]">Scenario B</div>
                      <div className="mt-0.5 font-mono font-medium tabular-nums text-[#171717]">
                        {vb !== null ? fmt(vb) : 'Not run'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="border-b border-[#e5e5e5] bg-[#fafafa] text-[12px] font-medium text-[#737373]">
                <tr>
                  <th className="px-5 py-3">Simulated Outcome</th>
                  <th className="px-5 py-3 text-right">
                    {leftScenario?.name ?? 'Scenario A'}
                  </th>
                  <th className="px-5 py-3 text-right">
                    {rightScenario?.name ?? 'Scenario B'}
                  </th>
                  <th className="px-5 py-3 text-right">Delta (B − A)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e5]">
                {metricRows.map((row) => {
                  const va = leftRun ? row.getVal(leftRun) : null;
                  const vb = rightRun ? row.getVal(rightRun) : null;
                  const fmt = row.format ?? ((v: number) => v.toLocaleString());
                  const delta = va !== null && vb !== null ? vb - va : null;
                  const sign = delta !== null && delta > 0 ? '+' : '';
                  return (
                    <tr key={row.label}>
                      <td className="px-5 py-3 font-medium text-black">
                        {row.label}{' '}
                        <span className="font-normal text-[#737373]">({row.unit})</span>
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-[#171717]">
                        {va !== null ? fmt(va) : <span className="text-[#737373]">Not run</span>}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-[#171717]">
                        {vb !== null ? fmt(vb) : <span className="text-[#737373]">Not run</span>}
                      </td>
                      <td className="px-5 py-3 text-right font-medium tabular-nums text-[#171717]">
                        {delta !== null ? (
                          `${sign}${fmt(delta)}`
                        ) : (
                          <span className="font-normal text-[#737373]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Assumptions Comparison (Mobile Cards < 768px, Desktop Table >= 768px) */}
      <div className="bezel-outer-sm">
        <div className="bezel-inner-sm overflow-hidden">
          <div className="border-b border-[#f0f0f0] px-5 py-3 md:hidden">
            <h3 className="text-[14px] font-semibold text-black">Assumption Differences</h3>
          </div>
          <div className="divide-y divide-[#f0f0f0] md:hidden" data-testid="compare-assumptions-mobile-cards">
            {assumptionRows.map((row) => (
              <div key={row.label} className="p-4">
                <div className="text-[13px] font-semibold text-black">{row.label}</div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[12px]">
                  <div className="rounded-[10px] bg-[#fafafa] px-3 py-2">
                    <div className="text-[#737373]">Scenario A</div>
                    <div className="mt-0.5 font-mono tabular-nums text-[#171717]">
                      {leftRun ? row.getVal(leftRun) : 'Not run'}
                    </div>
                  </div>
                  <div className="rounded-[10px] bg-[#fafafa] px-3 py-2">
                    <div className="text-[#737373]">Scenario B</div>
                    <div className="mt-0.5 font-mono tabular-nums text-[#171717]">
                      {rightRun ? row.getVal(rightRun) : 'Not run'}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="border-b border-[#e5e5e5] bg-[#fafafa] text-[12px] font-medium text-[#737373]">
                <tr>
                  <th className="px-5 py-3">Configured Assumption</th>
                  <th className="px-5 py-3 text-right">Scenario A</th>
                  <th className="px-5 py-3 text-right">Scenario B</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e5]">
                {assumptionRows.map((row) => (
                  <tr key={row.label}>
                    <td className="px-5 py-2.5 text-[#171717]">{row.label}</td>
                    <td className="px-5 py-2.5 text-right font-mono text-[12px] tabular-nums text-[#171717]">
                      {leftRun ? row.getVal(leftRun) : 'Not run'}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-[12px] tabular-nums text-[#171717]">
                      {rightRun ? row.getVal(rightRun) : 'Not run'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
