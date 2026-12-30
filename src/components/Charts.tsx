/**
 * Lightweight monochrome + sky-blue SVG charts following DESIGN.md:
 * pale sky-blue and medium-blue translucent fills, thin outlines, faint horizontal rules.
 */

import type { BatchExperimentSummary, HourlyBucket } from '../domain/types';

export function HourlyOrdersBarChart({
  buckets,
  height = 180,
}: {
  buckets: HourlyBucket[];
  height?: number;
}) {
  if (buckets.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg bg-[#f5f5f5] text-[13px] text-[#737373]"
        style={{ height }}
      >
        No hourly data yet
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...buckets.map((b) => b.fulfilled + b.rejected + b.paymentFailed)
  );
  const viewWidth = 480;
  const viewHeight = height;
  const padLeft = 28;
  const padRight = 10;
  const padTop = 12;
  const padBottom = 24;
  const plotW = viewWidth - padLeft - padRight;
  const plotH = viewHeight - padTop - padBottom;
  const slotW = plotW / buckets.length;
  const barW = Math.min(28, Math.max(6, slotW * 0.62));

  const yTicks = [0, Math.round(maxVal / 2), maxVal];

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Hourly orders breakdown chart showing fulfilled, rejected, and payment failed counts"
      >
        {yTicks.map((tick) => {
          const y = padTop + plotH - (tick / maxVal) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={viewWidth - padRight}
                y1={y}
                y2={y}
                stroke="#e5e5e5"
                strokeWidth={1}
              />
              <text
                x={padLeft - 6}
                y={y + 4}
                textAnchor="end"
                className="fill-[#737373] text-[10px] tabular-nums"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {buckets.map((b, idx) => {
          const cx = padLeft + idx * slotW + slotW / 2;
          const x = cx - barW / 2;
          const hFul = (b.fulfilled / maxVal) * plotH;
          const hPay = (b.paymentFailed / maxVal) * plotH;
          const hRej = (b.rejected / maxVal) * plotH;
          const yFul = padTop + plotH - hFul;
          const yPay = yFul - hPay;
          const yRej = yPay - hRej;

          return (
            <g key={b.hour}>
              {hFul > 0 && (
                <rect
                  x={x}
                  y={yFul}
                  width={barW}
                  height={hFul}
                  rx={2}
                  fill="#0284c7"
                />
              )}
              {hPay > 0 && (
                <rect
                  x={x}
                  y={yPay}
                  width={barW}
                  height={hPay}
                  rx={1}
                  fill="#f59e0b"
                />
              )}
              {hRej > 0 && (
                <rect
                  x={x}
                  y={yRej}
                  width={barW}
                  height={hRej}
                  rx={2}
                  fill="#cbd5e1"
                />
              )}
              {(buckets.length <= 12 || idx % Math.ceil(buckets.length / 8) === 0) && (
                <text
                  x={cx}
                  y={viewHeight - 6}
                  textAnchor="middle"
                  className="fill-[#737373] text-[10px] tabular-nums"
                >
                  h{b.hour}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-4 text-[12px] text-[#737373]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-[#0284c7]" />
          Fulfilled
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-[#f59e0b]" />
          Payment failed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-[#cbd5e1]" />
          Rejected (stock)
        </span>
      </div>
    </div>
  );
}

export function InventoryAreaChart({
  buckets,
  startingInventory,
  height = 180,
}: {
  buckets: HourlyBucket[];
  startingInventory: number;
  height?: number;
}) {
  if (buckets.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg bg-[#f5f5f5] text-[13px] text-[#737373]"
        style={{ height }}
      >
        No inventory trajectory yet
      </div>
    );
  }

  const points = [
    { label: 'start', value: startingInventory },
    ...buckets.map((b) => ({ label: `h${b.hour}`, value: b.inventoryEnd })),
  ];
  const minVal = Math.min(0, ...points.map((p) => p.value));
  const maxVal = Math.max(1, startingInventory, ...points.map((p) => p.value));
  const span = Math.max(1, maxVal - minVal);

  const viewWidth = 480;
  const viewHeight = height;
  const padLeft = 36;
  const padRight = 12;
  const padTop = 14;
  const padBottom = 24;
  const plotW = viewWidth - padLeft - padRight;
  const plotH = viewHeight - padTop - padBottom;

  const toX = (idx: number) =>
    padLeft + (points.length === 1 ? plotW / 2 : (idx / (points.length - 1)) * plotW);
  const toY = (v: number) => padTop + plotH - ((v - minVal) / span) * plotH;

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(1)} ${toY(p.value).toFixed(1)}`)
    .join(' ');
  const zeroY = toY(0);
  const areaPath = `${linePath} L ${toX(points.length - 1).toFixed(1)} ${zeroY.toFixed(1)} L ${toX(0).toFixed(1)} ${zeroY.toFixed(1)} Z`;

  const hasNegative = minVal < 0;

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Inventory level over simulated time with zero-stock invariant threshold"
      >
        {[maxVal, 0, ...(hasNegative ? [minVal] : [])].map((tick) => {
          const y = toY(tick);
          const isZero = tick === 0;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={viewWidth - padRight}
                y1={y}
                y2={y}
                stroke={isZero && hasNegative ? '#dc2626' : '#e5e5e5'}
                strokeDasharray={isZero && hasNegative ? '4 3' : undefined}
                strokeWidth={1}
              />
              <text
                x={padLeft - 6}
                y={y + 4}
                textAnchor="end"
                className={`text-[10px] tabular-nums ${isZero && hasNegative ? 'fill-[#dc2626] font-medium' : 'fill-[#737373]'}`}
              >
                {tick}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={hasNegative ? 'rgba(220, 38, 38, 0.08)' : 'rgba(56, 189, 248, 0.18)'} />
        <path
          d={linePath}
          fill="none"
          stroke={hasNegative ? '#dc2626' : '#0284c7'}
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {points.map((p, idx) =>
          points.length <= 14 || idx % Math.ceil(points.length / 8) === 0 || idx === points.length - 1 ? (
            <text
              key={p.label}
              x={toX(idx)}
              y={viewHeight - 6}
              textAnchor="middle"
              className="fill-[#737373] text-[10px] tabular-nums"
            >
              {p.label}
            </text>
          ) : null
        )}
      </svg>
      <div className="mt-2 flex items-center justify-between text-[12px] text-[#737373]">
        <span>Ending stock per simulated hour</span>
        {hasNegative ? (
          <span className="font-medium text-[#dc2626]">
            Dropped below 0 invariant ({minVal} min)
          </span>
        ) : (
          <span>Stayed within non-negative invariant</span>
        )}
      </div>
    </div>
  );
}

export function BatchDistributionChart({ summary }: { summary: BatchExperimentSummary }) {
  const values = summary.samples
    .filter((s) => s.status === 'completed')
    .map((s) => s.fulfilledOrders);
  if (values.length === 0) {
    return null;
  }

  const maxV = Math.max(1, ...values);
  const viewWidth = 480;
  const viewHeight = 128;
  const padX = 24;
  const padTop = 12;
  const padBottom = 22;
  const plotW = viewWidth - padX * 2;
  const plotH = viewHeight - padTop - padBottom;
  const barW = Math.max(4, (plotW / values.length) * 0.72);

  return (
    <svg
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      className="w-full h-auto"
      role="img"
      aria-label="Fulfilled orders across repeated seeded runs"
    >
      <line x1={padX} x2={viewWidth - padX} y1={padTop + plotH} y2={padTop + plotH} stroke="#e5e5e5" />
      {values.map((v, i) => {
        const x = padX + (i / values.length) * plotW + 2;
        const h = (v / maxV) * plotH;
        const y = padTop + plotH - h;
        return (
          <rect
            key={`${summary.samples[i]?.seed ?? i}`}
            x={x}
            y={y}
            width={barW}
            height={h}
            rx={2}
            fill="rgba(2, 132, 199, 0.72)"
          />
        );
      })}
      <text x={padX} y={viewHeight - 5} className="fill-[#737373] text-[10px] tabular-nums">
        Seed {summary.samples[0]?.seed}
      </text>
      <text
        x={viewWidth - padX}
        y={viewHeight - 5}
        textAnchor="end"
        className="fill-[#737373] text-[10px] tabular-nums"
      >
        Seed {summary.samples[summary.samples.length - 1]?.seed}
      </text>
    </svg>
  );
}

export interface ComparisonBarSeries {
  label: string;
  valueA: number;
  valueB: number;
  format: (v: number) => string;
}

export function ScenarioComparisonChart({
  title,
  leftLabel,
  rightLabel,
  items,
}: {
  title: string;
  leftLabel: string;
  rightLabel: string;
  items: ComparisonBarSeries[];
}) {
  const maxAbs = Math.max(
    1,
    ...items.flatMap((i) => [Math.abs(i.valueA), Math.abs(i.valueB)])
  );

  return (
    <div className="rounded-[14px] border border-[#e5e5e5] bg-white p-5">
      <div className="space-y-1.5">
        <h3 className="text-[14px] font-medium text-black">{title}</h3>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#737373]">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] bg-[#171717]" aria-hidden="true" />
            <span className="max-w-[220px] truncate">{leftLabel}</span>
          </span>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] bg-[#0284c7]" aria-hidden="true" />
            <span className="max-w-[220px] truncate">{rightLabel}</span>
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {items.map((item) => {
          const pctA = Math.min(100, (Math.abs(item.valueA) / maxAbs) * 100);
          const pctB = Math.min(100, (Math.abs(item.valueB) / maxAbs) * 100);
          return (
            <div key={item.label} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 text-[12px]">
                <span className="font-medium text-black">{item.label}</span>
                <span className="tabular-nums text-[#737373]">
                  {item.format(item.valueA)} vs {item.format(item.valueB)}
                </span>
              </div>
              <div className="space-y-1">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f5f5f5]">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      item.valueA < 0 ? 'bg-[#dc2626]' : 'bg-[#171717]'
                    }`}
                    style={{ width: `${pctA}%` }}
                    role="img"
                    aria-label={`${leftLabel} ${item.label}: ${item.format(item.valueA)}`}
                  />
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f5f5f5]">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      item.valueB < 0 ? 'bg-[#dc2626]' : 'bg-[#0284c7]'
                    }`}
                    style={{ width: `${pctB}%` }}
                    role="img"
                    aria-label={`${rightLabel} ${item.label}: ${item.format(item.valueB)}`}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

