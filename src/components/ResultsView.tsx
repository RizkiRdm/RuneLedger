/**
 * Simulation Results & Event History view (CAP-007, CAP-010).
 * Displays actual engine-generated metrics, charts, invariant violations,
 * execution errors, batch distribution, and searchable event history.
 */

import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Play,
  Search,
  XCircle,
} from 'lucide-react';
import type {
  BatchExperimentSummary,
  BusinessModel,
  EventRecord,
  ScenarioConfig,
  SimulationResult,
} from '../domain/types';
import { buildRunTakeaway } from '../domain/insights';
import { getOrderLogBadge, getToneClasses, type OrderLogBadge } from '../engine/orderLog';
import type { SweepResult } from '../engine/sweeps';
import { formatHourTime, formatMoney, formatPercent } from '../utils/format';
import {
  BatchDistributionChart,
  HourlyOrdersBarChart,
  InventoryAreaChart,
} from './Charts';
import { SweepChartCard } from './SweepChartCard';

interface ResultsViewProps {
  model?: BusinessModel;
  activeScenario?: ScenarioConfig;
  result: SimulationResult | null;
  batchSummary: BatchExperimentSummary | null;
  onRunNow: () => void;
  onExportEventsCsv: (result: SimulationResult) => void;
  onOpenReport?: (sweep?: SweepResult | null) => void;
  onCreateWinningScenario?: (name: string, overrides: Partial<ScenarioConfig['overrides']>) => void;
}

const OUTCOME_FILTERS: Array<{ id: 'all' | OrderLogBadge['filterKey']; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'fulfilled', label: 'Completed' },
  { id: 'rejected', label: 'Out of stock' },
  { id: 'payment_failed', label: 'Payment failed' },
  { id: 'retried', label: 'Retried' },
  { id: 'restock', label: 'Restocks' },
  { id: 'refunded', label: 'Refunds' },
  { id: 'deferred', label: 'Delayed' },
  { id: 'violation', label: 'Rule breaks' },
];

function getBadgeDisplay(ev: EventRecord): {
  label: string;
  className: string;
  filterKey: OrderLogBadge['filterKey'];
  Icon: typeof CheckCircle2;
} {
  const badge = getOrderLogBadge(ev.eventType, ev.outcome);
  const Icon =
    badge.tone === 'crimson'
      ? AlertTriangle
      : badge.tone === 'amber'
        ? AlertOctagon
        : badge.filterKey === 'rejected'
          ? XCircle
          : CheckCircle2;
  return {
    label: badge.label,
    className: getToneClasses(badge.tone),
    filterKey: badge.filterKey,
    Icon,
  };
}

export function ResultsView({
  model,
  activeScenario,
  result,
  batchSummary,
  onRunNow,
  onExportEventsCsv,
  onOpenReport,
  onCreateWinningScenario,
}: ResultsViewProps) {
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | OrderLogBadge['filterKey']>('all');
  const [query, setQuery] = useState('');
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<EventRecord | null>(null);
  const [lastSweep, setLastSweep] = useState<SweepResult | null>(null);

  const filteredEvents = useMemo(() => {
    if (!result) return [];
    const q = query.trim().toLowerCase();
    return result.events.filter((ev) => {
      if (outcomeFilter !== 'all' && getOrderLogBadge(ev.eventType, ev.outcome).filterKey !== outcomeFilter) {
        return false;
      }
      if (q.length > 0) {
        const label = getOrderLogBadge(ev.eventType, ev.outcome).label;
        const hay = `${ev.eventId} ${ev.orderId ?? ''} ${ev.componentName} ${ev.summary} ${ev.eventType} ${label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [result, outcomeFilter, query]);

  if (!result) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[14px] border border-[#e5e5e5] bg-white px-6 py-20 text-center">
        <h2 className="text-[18px] font-semibold text-black">
          No simulation results yet
        </h2>
        <p className="mt-2 max-w-[440px] text-[14px] text-[#737373]">
          Run the active scenario to generate discrete-event outcomes, inventory
          trajectories, invariant check results, and an inspectable event log.
        </p>
        <button
          type="button"
          onClick={onRunNow}
          className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-[26px] bg-black px-4 text-[14px] font-medium text-[#fafafa] hover:opacity-85"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          Run Simulation
        </button>
      </div>
    );
  }

  const m = result.metrics;
  const a = result.assumptions;

  const jumpToEvent = (eventId: string) => {
    setOutcomeFilter('all');
    setQuery('');
    setHighlightedEventId(eventId);
    const match = result.events.find((e) => e.eventId === eventId);
    if (match) {
      setSelectedEvent(match);
    }
    setTimeout(() => {
      const mobileCard = document.getElementById(`card-${eventId}`);
      const desktopRow = document.getElementById(`row-${eventId}`);
      const target =
        mobileCard && mobileCard.offsetParent !== null ? mobileCard : desktopRow;
      target?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 60);
  };

  return (
    <div className="space-y-6">
      {/* Execution status & decision-support disclaimer */}
      <div className="flex flex-col gap-3 rounded-[14px] border border-[#e5e5e5] bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          {result.status === 'completed' && m.violationCount === 0 && (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0284c7]" aria-hidden="true" />
          )}
          {result.status === 'completed' && m.violationCount > 0 && (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#dc2626]" aria-hidden="true" />
          )}
          {(result.status === 'failed' || result.status === 'limit_reached' || result.status === 'stopped') && (
            <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-[#d97706]" aria-hidden="true" />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-black">
              <span>Status: {result.status.replaceAll('_', ' ')}</span>
              <span className="font-normal text-[#737373]">·</span>
              <span className="font-normal text-[#737373]">{result.scenarioName}</span>
            </div>
            <p className="mt-0.5 text-[13px] text-[#737373]">
              Simulated outcomes based on configured assumptions (seed{' '}
              <span className="font-mono text-[#171717]">{a.seed}</span>, numeric{' '}
              <span className="font-mono text-[#171717]">{a.seedNumeric}</span>, engine{' '}
              <span className="font-mono text-[#171717]">{a.engineVersion}</span>). Not a guaranteed real-world forecast.
            </p>
            {result.stopReason && (
              <p className="mt-1 text-[13px] font-medium text-[#92400e]">
                {result.stopReason}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 text-[12px]">
          <span className="rounded-full bg-[#f5f5f5] px-3 py-1.5 text-[#171717] tabular-nums">
            Stock {a.initialStock} · Demand {a.totalOrders} · Cap {a.capacityPerHour}/hr · Fail {formatPercent(a.failureProbability)}
          </span>
          {onOpenReport && (
            <button
              type="button"
              onClick={() => onOpenReport(lastSweep)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-black px-3.5 text-[12px] font-medium text-white hover:opacity-90 sm:min-h-0 sm:h-8"
            >
              <FileText className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Export Report
            </button>
          )}
        </div>
      </div>

      {/* Automatic Stock & Capacity Sweep Decision Finder */}
      {model && activeScenario && onCreateWinningScenario && (
        <SweepChartCard
          model={model}
          scenario={activeScenario}
          currency={a.currency}
          onCreateWinningScenario={onCreateWinningScenario}
          onSweepComputed={setLastSweep}
        />
      )}

      {/* Plain-English Takeaway (strictly derived from engine metrics) */}
      {(() => {
        const takeaway = buildRunTakeaway(result);
        const cardStyle =
          takeaway.tone === 'danger'
            ? 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'
            : takeaway.tone === 'warning'
              ? 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]'
              : 'border-[#e5e5e5] bg-white text-black';
        const subStyle =
          takeaway.tone === 'ok' ? 'text-[#737373]' : 'opacity-90';
        return (
          <section
            aria-label="Plain-English summary takeaway"
            className={`rounded-[14px] border p-5 ${cardStyle}`}
          >
            <h2 className="text-[15px] font-semibold tracking-tight">
              {takeaway.headline}
            </h2>
            <p className={`mt-1 text-[13px] leading-[20px] ${subStyle}`}>
              {takeaway.summary}
            </p>
            <ul className={`mt-3 space-y-1 text-[13px] leading-[19px] ${subStyle}`}>
              {takeaway.highlights.map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <span aria-hidden="true">·</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })()}

      {/* Primary KPI Grid (strictly engine-computed, tabular-nums) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <MetricTile label="Orders received" value={String(m.incomingOrders)} />
        <MetricTile label="Completed" value={String(m.fulfilledOrders)} />
        <MetricTile
          label="Out of stock"
          value={String(m.rejectedOrders)}
          sub="Normal stock/rule miss"
        />
        <MetricTile
          label="Payment failed"
          value={String(m.failedPayments)}
          sub={`${m.successfulPayments} succeeded`}
        />
        <MetricTile
          label="Stock left"
          value={String(m.remainingInventory)}
          alert={m.remainingInventory < 0}
          sub={`Lowest point: ${m.minInventoryObserved}`}
        />
        <MetricTile
          label="Revenue"
          value={formatMoney(m.grossRevenue, a.currency)}
        />
        <MetricTile
          label="Total cost"
          value={formatMoney(m.totalCost, a.currency)}
          sub={`Includes ${formatMoney(a.fixedOperatingCost, a.currency)} fixed`}
        />
        <MetricTile
          label="Profit"
          value={formatMoney(m.netMargin, a.currency)}
        />
        <MetricTile
          label="Steps simulated"
          value={m.processedEventCount.toLocaleString()}
          sub={`${m.durationHours.toFixed(2)} hrs simulated`}
        />
        <MetricTile
          label="Rule breaks"
          value={String(m.violationCount)}
          alert={m.violationCount > 0}
          sub={
            m.invariantsEvaluated === 0
              ? 'No rules enabled'
              : `${m.invariantsEvaluated} checks run`
          }
        />
      </div>

      {/* Rule Breaks / Violations (cards on mobile, table on desktop) */}
      {result.violations.length > 0 && (
        <section
          aria-label="Detected rule breaks"
          className="rounded-[20px] border border-[#fecaca] bg-[#fef2f2] p-5"
        >
          <div className="flex items-center gap-2 text-[15px] font-semibold text-[#991b1b]">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>
              {result.violations.length} Rule Break
              {result.violations.length === 1 ? '' : 's'} Found
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#991b1b]/90">
            Unlike normal out-of-stock misses or payment declines, a rule break means your model allowed an impossible state.
          </p>

          {/* Mobile Card List (< 768px) */}
          <div className="mt-4 space-y-2.5 md:hidden" data-testid="violations-mobile-cards">
            {result.violations.slice(0, 15).map((v) => (
              <div
                key={v.id}
                className="rounded-[14px] border border-[#fecaca] bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-[#991b1b]">{v.invariantName}</div>
                  <span className="shrink-0 font-mono text-[12px] text-[#737373] tabular-nums">
                    {formatHourTime(v.timestampHours)}
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-[13px] text-[#171717]">
                  <div>
                    <span className="text-[#737373]">Step:</span> {v.componentName}
                  </div>
                  <div className="font-mono text-[12px] text-[#991b1b]">{v.observedState}</div>
                  <div className="text-[12px] text-[#525252]">Expected: {v.expectedCondition}</div>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToEvent(v.triggerEventId)}
                  className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-black px-4 text-[13px] font-medium text-[#fafafa] transition-opacity hover:opacity-85"
                >
                  Jump to Trigger Event ({v.triggerEventId})
                </button>
              </div>
            ))}
          </div>

          {/* Desktop Table (>= 768px) */}
          <div className="mt-4 hidden overflow-x-auto rounded-[12px] border border-[#fecaca] bg-white md:block">
            <table className="w-full min-w-[680px] text-left text-[13px]">
              <thead className="border-b border-[#e5e5e5] bg-[#fafafa] text-[12px] font-medium text-[#737373]">
                <tr>
                  <th className="px-3 py-2">Rule</th>
                  <th className="px-3 py-2">Time</th>
                  <th className="px-3 py-2">Step</th>
                  <th className="px-3 py-2">What happened</th>
                  <th className="px-3 py-2">Expected</th>
                  <th className="px-3 py-2 text-right">Trigger Event</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e5]">
                {result.violations.slice(0, 15).map((v) => (
                  <tr key={v.id}>
                    <td className="px-3 py-2 font-medium text-[#991b1b]">{v.invariantName}</td>
                    <td className="px-3 py-2 font-mono text-[12px] tabular-nums text-[#171717]">
                      {formatHourTime(v.timestampHours)}
                    </td>
                    <td className="px-3 py-2 text-[#171717]">{v.componentName}</td>
                    <td className="px-3 py-2 font-mono text-[12px] text-[#991b1b]">
                      {v.observedState}
                    </td>
                    <td className="px-3 py-2 text-[#737373]">{v.expectedCondition}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => jumpToEvent(v.triggerEventId)}
                        className="font-mono text-[12px] font-medium text-black underline underline-offset-4 hover:opacity-70"
                      >
                        {v.triggerEventId}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.violations.length > 15 && (
            <p className="mt-2 text-[12px] text-[#991b1b]">
              Showing first 15 of {result.violations.length} rule breaks.
            </p>
          )}
        </section>
      )}

      {/* Execution Errors (separate from violations) */}
      {result.errors.length > 0 && (
        <section
          aria-label="Execution errors"
          className="rounded-[14px] border border-[#fde68a] bg-[#fffbeb] p-5"
        >
          <div className="flex items-center gap-2 text-[15px] font-semibold text-[#92400e]">
            <XCircle className="h-4 w-4" aria-hidden="true" />
            <span>Execution Errors ({result.errors.length})</span>
          </div>
          <ul className="mt-2 space-y-1.5 text-[13px] text-[#92400e]">
            {result.errors.map((err, idx) => (
              <li key={`${err.code}-${idx}`}>
                <strong className="font-medium">{err.code}:</strong> {err.message} — {err.remediation}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-[14px] border border-[#e5e5e5] bg-white p-5">
          <h3 className="text-[15px] font-medium text-black">
            Orders by Simulated Hour
          </h3>
          <p className="mt-0.5 text-[13px] text-[#737373]">
            Fulfilled, failed payments, and stock/rule rejections per hour bucket.
          </p>
          <div className="mt-4">
            <HourlyOrdersBarChart buckets={result.hourlyBuckets} height={210} />
          </div>
        </div>

        <div className="rounded-[14px] border border-[#e5e5e5] bg-white p-5">
          <h3 className="text-[15px] font-medium text-black">
            Inventory Level Over Time
          </h3>
          <p className="mt-0.5 text-[13px] text-[#737373]">
            Tracks remaining units from starting stock ({a.initialStock}) to end of run.
          </p>
          <div className="mt-4">
            <InventoryAreaChart
              buckets={result.hourlyBuckets}
              startingInventory={a.initialStock}
              height={210}
            />
          </div>
        </div>
      </div>

      {/* Multi-Seed Batch Summary (if executed) */}
      {batchSummary && (
        <div className="rounded-[14px] border border-[#e5e5e5] bg-white p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-[15px] font-medium text-black">
                Repeated Experiment Summary ({batchSummary.completedRuns} completed / {batchSummary.requestedRuns} requested)
              </h3>
              <p className="text-[13px] text-[#737373]">
                Base seed {batchSummary.baseSeed} · Excluded {batchSummary.excludedRuns} incomplete/failed runs from statistics.
              </p>
            </div>
            <div className="text-[12px] text-[#737373] tabular-nums">
              Runs with violations: {batchSummary.violationRuns}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[10px] bg-[#f5f5f5] p-3 text-[12px]">
              <div className="text-[#737373]">Fulfilled (mean / range)</div>
              <div className="mt-1 text-[16px] font-semibold tabular-nums text-black">
                {batchSummary.fulfilled.mean}
              </div>
              <div className="text-[#737373] tabular-nums">
                {batchSummary.fulfilled.min} – {batchSummary.fulfilled.max}
              </div>
            </div>
            <div className="rounded-[10px] bg-[#f5f5f5] p-3 text-[12px]">
              <div className="text-[#737373]">Failed payments</div>
              <div className="mt-1 text-[16px] font-semibold tabular-nums text-black">
                {batchSummary.failedPayments.mean}
              </div>
              <div className="text-[#737373] tabular-nums">
                {batchSummary.failedPayments.min} – {batchSummary.failedPayments.max}
              </div>
            </div>
            <div className="rounded-[10px] bg-[#f5f5f5] p-3 text-[12px]">
              <div className="text-[#737373]">Rejected orders</div>
              <div className="mt-1 text-[16px] font-semibold tabular-nums text-black">
                {batchSummary.rejected.mean}
              </div>
              <div className="text-[#737373] tabular-nums">
                {batchSummary.rejected.min} – {batchSummary.rejected.max}
              </div>
            </div>
            <div className="rounded-[10px] bg-[#f5f5f5] p-3 text-[12px]">
              <div className="text-[#737373]">Net margin (mean)</div>
              <div className="mt-1 text-[16px] font-semibold tabular-nums text-black">
                {formatMoney(batchSummary.netMargin.mean, a.currency)}
              </div>
              <div className="text-[#737373] tabular-nums">
                {formatMoney(batchSummary.netMargin.min, a.currency)} – {formatMoney(batchSummary.netMargin.max, a.currency)}
              </div>
            </div>
          </div>

          <div className="mt-4">
            <BatchDistributionChart summary={batchSummary} />
          </div>
        </div>
      )}

      {/* Order Log / Event History (Mobile Cards < 768px, Desktop Table >= 768px) */}
      <div className="bezel-outer-sm">
        <div className="bezel-inner-sm p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-[15px] font-semibold text-black">
                Order Log ({filteredEvents.length} of {result.events.length})
              </h3>
              <p className="text-[13px] text-[#737373]">
                Every simulated step in exact time and priority order. Tap an entry to inspect details.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onExportEventsCsv(result)}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#e5e5e5] bg-white px-4 text-[12px] font-medium text-[#171717] hover:bg-[#f5f5f5] sm:min-h-0 sm:h-8"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Export CSV
            </button>
          </div>

          <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1 rounded-[12px] bg-[#f5f5f5] p-1">
              {OUTCOME_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOutcomeFilter(f.id)}
                  className={`min-h-[36px] rounded-[8px] px-2.5 text-[12px] font-medium transition-colors sm:min-h-0 sm:py-1 ${
                    outcomeFilter === f.id
                      ? 'bg-white text-black shadow-xs'
                      : 'text-[#737373] hover:text-black'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737373]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search order log"
                placeholder="Search order ID or step..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-10 w-full rounded-full border border-[#e5e5e5] bg-white pl-9 pr-3 text-[13px] text-black focus:border-black focus:outline-none sm:h-8"
              />
            </div>
          </div>

          {/* Mobile Stacked Card List (< 768px) — replaces cramped horizontal table */}
          <div
            className="mt-4 space-y-2.5 md:hidden"
            data-testid="event-history-mobile-cards"
          >
            {filteredEvents.length === 0 ? (
              <div className="rounded-[12px] border border-[#e5e5e5] bg-[#fafafa] p-6 text-center text-[13px] text-[#737373]">
                No log entries match your current filter.
              </div>
            ) : (
              filteredEvents.slice(0, 80).map((ev) => {
                const isHl =
                  ev.eventId === highlightedEventId || ev.eventId === selectedEvent?.eventId;
                const badge = getBadgeDisplay(ev);
                const BadgeIcon = badge.Icon;
                return (
                  <button
                    key={ev.eventId}
                    id={`card-${ev.eventId}`}
                    type="button"
                    aria-expanded={isHl}
                    onClick={() => setSelectedEvent(selectedEvent?.eventId === ev.eventId ? null : ev)}
                    className={`w-full rounded-[14px] border p-3.5 text-left transition-colors ${
                      isHl
                        ? 'border-black bg-[#fafafa]'
                        : 'border-black/[0.06] bg-white hover:bg-[#fafafa]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[12px] font-medium text-[#171717] tabular-nums">
                        #{ev.sequence} · {ev.eventId}
                      </span>
                      <span className="shrink-0 font-mono text-[12px] text-[#737373] tabular-nums">
                        {formatHourTime(ev.timestampHours)}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${badge.className}`}
                      >
                        <BadgeIcon className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        {badge.label}
                      </span>
                      <span className="text-[12px] font-medium text-[#525252]">
                        {ev.componentName}
                      </span>
                    </div>

                    <p className="mt-2 text-[13px] leading-snug text-[#171717]">
                      {ev.summary}
                    </p>

                    <div className="mt-2 flex items-center justify-between border-t border-[#f0f0f0] pt-2 text-[12px] text-[#737373] tabular-nums">
                      <span>
                        Stock left:{' '}
                        <strong className="font-mono font-medium text-black">
                          {ev.inventoryAfter ?? '—'}
                        </strong>
                      </span>
                      <span className="font-medium text-black">
                        {isHl ? 'Hide detail' : 'Tap for detail'}
                      </span>
                    </div>

                    {isHl && (
                      <pre className="mt-2.5 overflow-x-auto rounded-[8px] border border-[#e5e5e5] bg-white p-2.5 font-mono text-[11px] text-[#171717]">
                        {JSON.stringify(ev.details, null, 2)}
                      </pre>
                    )}
                  </button>
                );
              })
            )}
            {filteredEvents.length > 80 && (
              <p className="pt-1 text-center text-[12px] text-[#737373]">
                Showing first 80 of {filteredEvents.length} entries on mobile. Export CSV for the full log.
              </p>
            )}
          </div>

          {/* Desktop Table (>= 768px) */}
          <div className="mt-4 hidden max-h-[380px] overflow-auto rounded-[12px] border border-[#e5e5e5] md:block">
            <table className="w-full min-w-[760px] text-left text-[12px]">
              <thead className="sticky top-0 border-b border-[#e5e5e5] bg-[#fafafa] text-[#737373]">
                <tr>
                  <th className="px-3 py-2 font-medium">Seq / ID</th>
                  <th className="px-3 py-2 font-medium">Time</th>
                  <th className="px-3 py-2 font-medium">Step</th>
                  <th className="px-3 py-2 font-medium">Outcome</th>
                  <th className="px-3 py-2 font-medium">Summary</th>
                  <th className="px-3 py-2 text-right font-medium">Stock left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e5]">
                {filteredEvents.slice(0, 250).map((ev) => {
                  const isHl =
                    ev.eventId === highlightedEventId || ev.eventId === selectedEvent?.eventId;
                  const badge = getBadgeDisplay(ev);
                  const BadgeIcon = badge.Icon;
                  return (
                    <tr
                      key={ev.eventId}
                      id={`row-${ev.eventId}`}
                      onClick={() => setSelectedEvent(ev)}
                      className={`cursor-pointer transition-colors ${
                        isHl ? 'bg-[#fef2f2]' : 'hover:bg-[#fafafa]'
                      }`}
                    >
                      <td className="px-3 py-2 font-mono text-[#171717] tabular-nums">
                        #{ev.sequence} · {ev.eventId}
                      </td>
                      <td className="px-3 py-2 font-mono text-[#737373] tabular-nums">
                        {formatHourTime(ev.timestampHours)}
                      </td>
                      <td className="px-3 py-2 text-[#171717]">{ev.componentName}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${badge.className}`}
                        >
                          <BadgeIcon className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[#171717]">{ev.summary}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#171717]">
                        {ev.inventoryAfter ?? '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {selectedEvent && (
            <div className="mt-4 hidden rounded-[12px] border border-[#e5e5e5] bg-[#fafafa] p-4 text-[12px] md:block">
              <div className="flex items-center justify-between">
                <div className="font-mono font-medium text-black">
                  {selectedEvent.eventId} · {selectedEvent.eventType} (priority {selectedEvent.priority})
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  className="text-[#737373] hover:text-black"
                >
                  Close detail
                </button>
              </div>
              <p className="mt-1 text-[#171717]">{selectedEvent.summary}</p>
              <pre className="mt-2 overflow-x-auto rounded-[6px] border border-[#e5e5e5] bg-white p-2.5 font-mono text-[11px] text-[#171717]">
                {JSON.stringify(selectedEvent.details, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MetricTile({
  label,
  value,
  sub,
  alert,
}: {
  label: string;
  value: string;
  sub?: string;
  alert?: boolean;
}) {
  return (
    <div
      className={`rounded-[12px] border p-4 ${
        alert
          ? 'border-[#fecaca] bg-[#fef2f2]'
          : 'border-[#e5e5e5] bg-white'
      }`}
    >
      <div className={`text-[12px] ${alert ? 'text-[#991b1b]' : 'text-[#737373]'}`}>
        {label}
      </div>
      <div
        className={`mt-1 text-[22px] font-semibold tracking-tight tabular-nums ${
          alert ? 'text-[#991b1b]' : 'text-black'
        }`}
      >
        {value}
      </div>
      {sub && (
        <div className={`mt-0.5 text-[11px] ${alert ? 'text-[#991b1b]/80' : 'text-[#737373]'}`}>
          {sub}
        </div>
      )}
    </div>
  );
}
