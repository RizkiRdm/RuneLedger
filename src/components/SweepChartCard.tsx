/**
 * Decision Finder: Automatic Stock & Capacity Sweep Chart.
 * Surfaces Peak Profit and Break-Even threshold with 1-click "Save winning scenario".
 */

import { useMemo, useState } from 'react';
import { BookmarkPlus, TrendingUp } from 'lucide-react';
import type { BusinessModel, ScenarioConfig } from '../domain/types';
import { runParameterSweep, type SweepParameter, type SweepResult } from '../engine/sweeps';
import { formatMoney } from '../utils/format';

interface SweepChartCardProps {
  model: BusinessModel;
  scenario: ScenarioConfig;
  currency: 'USD' | 'EUR' | 'GBP';
  onCreateWinningScenario: (name: string, overrides: Partial<ScenarioConfig['overrides']>) => void;
  onSweepComputed?: (sweep: SweepResult) => void;
}

export function SweepChartCard({
  model,
  scenario,
  currency,
  onCreateWinningScenario,
  onSweepComputed,
}: SweepChartCardProps) {
  const [param, setParam] = useState<SweepParameter>('initialStock');

  const sweep = useMemo(() => {
    const res = runParameterSweep(model, scenario, param);
    return res;
  }, [model, scenario, param]);

  const w = 960;
  const h = 230;
  const pad = { l: 72, r: 28, t: 30, b: 34 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;

  const ys = sweep.points.map((p) => p.netMargin);
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(10, ...ys);
  const rangeY = Math.max(1, maxY - minY);
  const denom = Math.max(1, sweep.points.length - 1);

  const coords = sweep.points.map((p, i) => ({
    x: pad.l + (i / denom) * plotW,
    y: pad.t + plotH - ((p.netMargin - minY) / rangeY) * plotH,
    p,
  }));
  const zeroY = pad.t + plotH - ((0 - minY) / rangeY) * plotH;
  const line = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const peak = coords.find((c) => c.p.value === sweep.optimalPoint.value);
  const breakEven = sweep.breakEvenPoint
    ? coords.find((c) => c.p.value === sweep.breakEvenPoint!.value)
    : undefined;

  return (
    <div className="bezel-outer-sm">
      <div className="bezel-inner-sm p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#737373]">
              <TrendingUp className="h-3.5 w-3.5 text-[#0284c7]" strokeWidth={1.75} aria-hidden="true" />
              Decision Finder · Auto Sweep
            </div>
            <h3 className="mt-0.5 text-[17px] font-semibold text-black">
              Best {sweep.label.toLowerCase()}:{' '}
              <span className="font-mono text-[#047857]">
                {sweep.optimalPoint.value} {sweep.unit}
              </span>{' '}
              ({formatMoney(sweep.optimalPoint.netMargin, currency)})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-[#f5f5f5] p-1">
              <button
                type="button"
                onClick={() => {
                  setParam('initialStock');
                  if (onSweepComputed) {
                    onSweepComputed(runParameterSweep(model, scenario, 'initialStock'));
                  }
                }}
                className={`h-8 rounded-full px-3 text-[12px] font-medium transition-colors ${
                  param === 'initialStock' ? 'bg-black text-white' : 'text-[#525252] hover:text-black'
                }`}
              >
                Stock
              </button>
              <button
                type="button"
                onClick={() => {
                  setParam('capacityPerHour');
                  if (onSweepComputed) {
                    onSweepComputed(runParameterSweep(model, scenario, 'capacityPerHour'));
                  }
                }}
                className={`h-8 rounded-full px-3 text-[12px] font-medium transition-colors ${
                  param === 'capacityPerHour' ? 'bg-black text-white' : 'text-[#525252] hover:text-black'
                }`}
              >
                Speed
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                onCreateWinningScenario(
                  `Best ${param === 'initialStock' ? 'Stock' : 'Speed'} (${sweep.optimalPoint.value})`,
                  { [param]: sweep.optimalPoint.value }
                )
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-black px-3.5 text-[12px] font-medium text-white hover:opacity-90 sm:min-h-0 sm:h-9"
            >
              <BookmarkPlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Save winner
            </button>
          </div>
        </div>

        <p className="mt-2 text-[13px] text-[#525252]">
          {sweep.breakEvenPoint
            ? `Break-even starts at ${sweep.breakEvenPoint.value} ${sweep.unit}. Profit peaks at ${sweep.optimalPoint.value} ${sweep.unit} with ${sweep.optimalPoint.fulfilledOrders} completed orders.`
            : 'No break-even point inside this range—try raising unit price or lowering fixed cost.'}
        </p>

        <div className="mt-4 overflow-x-auto">
          <svg
            viewBox={`0 0 ${w} ${h}`}
            className="h-auto max-h-[260px] w-full min-w-[320px]"
            role="img"
            aria-label={`Profit sweep chart across ${sweep.label}`}
          >
            <line
              x1={pad.l}
              x2={w - pad.r}
              y1={zeroY}
              y2={zeroY}
              stroke="#d4d4d4"
              strokeDasharray="4 4"
            />
            {breakEven && (
              <>
                <line
                  x1={breakEven.x}
                  x2={breakEven.x}
                  y1={pad.t}
                  y2={pad.t + plotH}
                  stroke="#0284c7"
                  strokeDasharray="3 3"
                  strokeOpacity={0.65}
                />
                <text
                  x={breakEven.x + 6}
                  y={pad.t + 12}
                  className="fill-[#0369a1] font-mono text-[11px]"
                >
                  Break-even: {breakEven.p.value}
                </text>
              </>
            )}
            <polyline fill="none" stroke="#0284c7" strokeWidth={2.5} points={line} />
            {coords.map((c) => {
              const isPeak = c.p.value === sweep.optimalPoint.value;
              return (
                <circle
                  key={c.p.value}
                  cx={c.x}
                  cy={c.y}
                  r={isPeak ? 5.5 : 3.5}
                  fill={isPeak ? '#059669' : '#0284c7'}
                  stroke="#fff"
                  strokeWidth={isPeak ? 2 : 0}
                />
              );
            })}
            {peak && (
              <text
                x={peak.x}
                y={Math.max(15, peak.y - 12)}
                textAnchor={peak.x > w - 160 ? 'end' : peak.x < 130 ? 'start' : 'middle'}
                className="fill-[#047857] font-mono text-[12px] font-semibold"
              >
                Peak: {peak.p.value} {sweep.unit}
              </text>
            )}
            <text x={pad.l - 10} y={pad.t + 5} textAnchor="end" className="fill-[#737373] font-mono text-[12px]">
              {formatMoney(maxY, currency)}
            </text>
            <text x={pad.l - 10} y={pad.t + plotH} textAnchor="end" className="fill-[#737373] font-mono text-[12px]">
              {formatMoney(minY, currency)}
            </text>
            <text x={pad.l} y={h - 10} className="fill-[#737373] font-mono text-[12px]">
              {sweep.points[0]?.value ?? 0} {sweep.unit}
            </text>
            <text x={w - pad.r} y={h - 10} textAnchor="end" className="fill-[#737373] font-mono text-[12px]">
              {sweep.points[sweep.points.length - 1]?.value ?? 0} {sweep.unit}
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}
