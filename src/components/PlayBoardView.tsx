/**
 * Game-inspired single-screen Play Board.
 * Borrows proven UX patterns from Lemonade Stand (sliders + instant recap),
 * Mini Motorways (pulsing bottleneck signifiers), Factorio (X-Ray Alt-Mode overlays),
 * and Big Ambitions (slim top HUD + single #1 bottleneck alert).
 */

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Eye,
  EyeOff,
  FastForward,
  Gauge,
  Package,
  Play,
  Sliders,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type {
  BusinessModel,
  DemandSourceConfig,
  InventoryConfig,
  LedgerConfig,
  PaymentConfig,
  ProcessorConfig,
  ScenarioConfig,
  SimulationResult,
} from '../domain/types';
import { runSimulation } from '../engine/simulator';
import {
  buildDayRecap,
  computeStationHealthMap,
  type StationHealth,
} from '../engine/sweeps';
import { formatMoney, formatPercent } from '../utils/format';

type StationKey = 'demand_source' | 'inventory' | 'processor' | 'payment' | 'ledger';

interface PlayBoardViewProps {
  model: BusinessModel;
  scenarios: ScenarioConfig[];
  activeScenario: ScenarioConfig;
  latestRun: SimulationResult | null;
  isPlaying: boolean;
  playbackFrameMetrics?: {
    fulfilled: number;
    rejected: number;
    failedPayments: number;
    inventory: number;
    narrative: string;
    timeHours: number;
  } | null;
  onSelectScenario: (id: string) => void;
  onUpdateScenario: (id: string, updater: (prev: ScenarioConfig) => ScenarioConfig) => void;
  onSaveSnapshot: () => void;
  onPlayDay: () => void;
  onInstantRun: () => void;
  onApplyQuickFix: (label: string, overrides: Partial<ScenarioConfig['overrides']>) => void;
  onJumpToSweep: () => void;
  onJumpToCompare: () => void;
  onOpenProMode: () => void;
}

const STATIONS: Array<{
  key: StationKey;
  title: string;
  subtitle: string;
  Icon: typeof Users;
}> = [
  { key: 'demand_source', title: 'Customers', subtitle: 'Incoming orders', Icon: Users },
  { key: 'inventory', title: 'Stock', subtitle: 'Items & restock', Icon: Package },
  { key: 'processor', title: 'Speed', subtitle: 'Orders per hour', Icon: Gauge },
  { key: 'payment', title: 'Payments', subtitle: 'Card & retries', Icon: CreditCard },
  { key: 'ledger', title: 'Profit', subtitle: 'Price & refunds', Icon: DollarSign },
];

function healthRingClasses(health: StationHealth | undefined, selected: boolean): string {
  const ring =
    health === 'critical'
      ? 'ring-2 ring-[#dc2626] bg-[#fef2f2]/40'
      : health === 'warning'
        ? 'ring-2 ring-[#d97706] bg-[#fffbeb]/40'
        : selected
          ? 'ring-2 ring-black bg-white'
          : 'ring-1 ring-black/[0.08] bg-white hover:ring-black/25';
  return ring;
}

function healthDotColor(health: StationHealth | undefined): string {
  if (health === 'critical') return 'bg-[#dc2626]';
  if (health === 'warning') return 'bg-[#d97706]';
  return 'bg-[#059669]';
}

function MiniSparkline({ points, color }: { points: number[]; color: string }) {
  if (points.length < 2) return null;
  const w = 180;
  const h = 42;
  const min = Math.min(0, ...points);
  const max = Math.max(10, ...points);
  const span = Math.max(1, max - min);
  const d = points
    .map((val, i) => {
      const x = (i / (points.length - 1)) * w;
      const y = h - 4 - ((val - min) / span) * (h - 8);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const zeroY = h - 4 - ((0 - min) / span) * (h - 8);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[42px] w-full" aria-hidden="true">
      <line x1={0} x2={w} y1={zeroY} y2={zeroY} stroke="#e5e5e5" strokeDasharray="3 3" />
      <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PlayBoardView({
  model,
  scenarios,
  activeScenario,
  latestRun,
  isPlaying,
  playbackFrameMetrics,
  onSelectScenario,
  onUpdateScenario,
  onSaveSnapshot,
  onPlayDay,
  onInstantRun,
  onApplyQuickFix,
  onJumpToSweep,
  onJumpToCompare,
  onOpenProMode,
}: PlayBoardViewProps) {
  const [selectedStation, setSelectedStation] = useState<StationKey>('inventory');
  const [xrayMode, setXrayMode] = useState<boolean>(false);

  const demandCfg = model.components.find((c) => c.type === 'demand_source')?.config as DemandSourceConfig;
  const invCfg = model.components.find((c) => c.type === 'inventory')?.config as InventoryConfig;
  const procCfg = model.components.find((c) => c.type === 'processor')?.config as ProcessorConfig;
  const payCfg = model.components.find((c) => c.type === 'payment')?.config as PaymentConfig;
  const ledCfg = model.components.find((c) => c.type === 'ledger')?.config as LedgerConfig;
  const ov = activeScenario.overrides;
  const currency = ledCfg?.currency ?? 'USD';

  // Live preview run updates instantly as the user drags any station slider (no saved history mutated)
  const previewRun = useMemo(() => {
    try {
      return runSimulation(model, activeScenario, { recordMaxEvents: 0 });
    } catch {
      return null;
    }
  }, [model, activeScenario]);

  const effectiveRun = latestRun ?? previewRun;
  const recap = useMemo(
    () => (effectiveRun ? buildDayRecap(effectiveRun) : null),
    [effectiveRun]
  );
  const healthMap = useMemo(
    () => computeStationHealthMap(effectiveRun),
    [effectiveRun]
  );

  const totalOrders = ov.totalOrders ?? demandCfg.totalOrders;
  const arrivalWindow = ov.arrivalWindowHours ?? demandCfg.arrivalWindowHours;
  const arrivalPattern = ov.arrivalPattern ?? demandCfg.arrivalPattern;
  const initialStock = ov.initialStock ?? invCfg.initialStock;
  const enableAutoRestock = ov.enableAutoRestock ?? invCfg.enableAutoRestock;
  const restockThreshold = ov.restockThreshold ?? invCfg.restockThreshold ?? 10;
  const restockQty = ov.restockQuantity ?? invCfg.restockQuantity ?? 40;
  const restockLead = ov.restockLeadTimeHours ?? invCfg.restockLeadTimeHours ?? 1;
  const capacityPerHour = ov.capacityPerHour ?? procCfg.capacityPerHour;
  const failureProb = ov.failureProbability ?? payCfg.failureProbability;
  const retryOnFailure = ov.retryOnFailure ?? payCfg.retryOnFailure;
  const maxRetries = ov.maxPaymentRetries ?? payCfg.maxPaymentRetries ?? 1;
  const unitPrice = ov.unitPrice ?? invCfg.unitPrice;
  const unitCost = ov.unitCost ?? invCfg.unitCost;
  const refundProb = ov.refundProbability ?? ledCfg.refundProbability ?? 0;
  const restockOnReturn = ov.restockOnReturn ?? ledCfg.restockOnReturn ?? false;

  const setOverride = (patch: Partial<ScenarioConfig['overrides']>) => {
    onUpdateScenario(activeScenario.id, (prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      overrides: { ...prev.overrides, ...patch },
    }));
  };

  const sparkPoints = useMemo(() => {
    if (!previewRun) return [];
    return previewRun.hourlyBuckets.map((b) => Math.round(b.revenueCumulative - b.costCumulative));
  }, [previewRun]);

  const hudServed = playbackFrameMetrics
    ? playbackFrameMetrics.fulfilled
    : effectiveRun?.metrics.fulfilledOrders ?? 0;
  const hudLost = playbackFrameMetrics
    ? playbackFrameMetrics.rejected
    : effectiveRun?.metrics.rejectedOrders ?? 0;
  const hudStock = playbackFrameMetrics
    ? playbackFrameMetrics.inventory
    : effectiveRun?.metrics.remainingInventory ?? initialStock;
  const hudProfit = effectiveRun?.metrics.netMargin ?? 0;

  return (
    <div className="space-y-5">
      {/* Big Ambitions-inspired Slim Live HUD Strip */}
      <div className="bezel-outer-sm">
        <div className="bezel-inner-sm flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-5">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                Orders In
              </div>
              <div className="font-mono text-[19px] font-semibold tabular-nums text-black">
                {totalOrders}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                Served
              </div>
              <div className="font-mono text-[19px] font-semibold tabular-nums text-[#0284c7]">
                {hudServed}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                Lost / Out
              </div>
              <div className={`font-mono text-[19px] font-semibold tabular-nums ${hudLost > 0 ? 'text-[#d97706]' : 'text-black'}`}>
                {hudLost}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                Profit
              </div>
              <div className={`font-mono text-[19px] font-semibold tabular-nums ${hudProfit < 0 ? 'text-[#dc2626]' : 'text-black'}`}>
                {formatMoney(hudProfit, currency)}
              </div>
            </div>
            <div className="col-span-2 flex items-center gap-2.5 sm:col-span-1">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                  Health
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-[19px] font-semibold tabular-nums text-black">
                    {recap ? recap.healthScore : '--'}
                  </span>
                  <span className="text-[11px] font-medium text-[#737373]">
                    {recap?.gradeLabel ?? ''}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setXrayMode((v) => !v)}
              aria-pressed={xrayMode}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium transition-colors sm:min-h-0 sm:h-9 ${
                xrayMode
                  ? 'bg-black text-white'
                  : 'bg-[#f5f5f5] text-[#171717] hover:bg-[#e5e5e5]'
              }`}
            >
              {xrayMode ? (
                <Eye className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
              X-Ray Stats
            </button>
            <button
              type="button"
              onClick={onOpenProMode}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e5e5e5] bg-white px-3.5 text-[12px] font-medium text-[#171717] hover:bg-[#fafafa] sm:min-h-0 sm:h-9"
            >
              <Sliders className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Pro Diagram
            </button>
          </div>
        </div>
      </div>

      {/* Snapshot Quick-Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {scenarios.map((sc) => {
            const active = sc.id === activeScenario.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectScenario(sc.id)}
                className={`min-h-[38px] rounded-full px-3.5 text-[13px] font-medium transition-colors sm:min-h-0 sm:h-8 ${
                  active
                    ? 'bg-black text-white'
                    : 'bg-white text-[#525252] ring-1 ring-black/[0.08] hover:text-black'
                }`}
              >
                {sc.name}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onSaveSnapshot}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-dashed border-[#d4d4d4] bg-white px-3 text-[12px] font-medium text-[#525252] hover:border-black hover:text-black sm:min-h-0 sm:h-8"
          >
            <BookmarkPlus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            Save Snapshot
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onInstantRun}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#e5e5e5] bg-white px-4 text-[13px] font-medium text-black hover:bg-[#f5f5f5] sm:min-h-0 sm:h-9"
          >
            <FastForward className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            Instant Result
          </button>
          <button
            type="button"
            onClick={onPlayDay}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-black px-5 text-[13px] font-medium text-[#fafafa] transition-transform duration-200 ease-swift hover:opacity-90 active:scale-[0.98] sm:min-h-0 sm:h-9"
          >
            <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            Play Day
          </button>
        </div>
      </div>

      {/* Main Play Board: 5 Connected Stations + Side Slider Card */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {/* Interactive Station Flow Board */}
          <div className="bezel-outer-sm">
            <div className="bezel-inner-sm bg-[#fafafa]/60 p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="text-[12px] font-medium text-[#525252]">
                  {isPlaying && playbackFrameMetrics
                    ? `Playing hour ${playbackFrameMetrics.timeHours.toFixed(1)} — ${playbackFrameMetrics.narrative}`
                    : 'Tap any station to tweak sliders. Colors highlight bottlenecks live.'}
                </div>
                <span className="hidden items-center gap-3 text-[11px] text-[#737373] sm:inline-flex">
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#059669]" /> Healthy</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#d97706]" /> Bottleneck</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#dc2626]" /> Critical</span>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {STATIONS.map(({ key, title, subtitle, Icon }, idx) => {
                  const selected = selectedStation === key;
                  const health = healthMap[key] ?? 'healthy';
                  let primaryMetric = '';
                  let xrayDetail = '';
                  let fillPct = 100;

                  if (key === 'demand_source') {
                    primaryMetric = `${totalOrders} orders`;
                    xrayDetail = `${arrivalWindow}h · ${arrivalPattern.replace('_', ' ')}`;
                    fillPct = Math.min(100, Math.round((totalOrders / 200) * 100));
                  } else if (key === 'inventory') {
                    primaryMetric = `${initialStock} units`;
                    xrayDetail = enableAutoRestock
                      ? `Restock +${restockQty} (${restockLead}h) · left ${hudStock}`
                      : `No restock · left ${hudStock}`;
                    fillPct = Math.max(0, Math.min(100, Math.round((hudStock / Math.max(1, initialStock)) * 100)));
                  } else if (key === 'processor') {
                    primaryMetric = `${capacityPerHour}/hr`;
                    xrayDetail = `Peak ${effectiveRun?.metrics.peakOrdersInHour ?? 0}/hr · ${effectiveRun?.metrics.deferredOrders ?? 0} delayed`;
                    fillPct = Math.max(
                      10,
                      Math.min(100, Math.round(((effectiveRun?.metrics.peakOrdersInHour ?? 0) / Math.max(1, capacityPerHour)) * 100))
                    );
                  } else if (key === 'payment') {
                    primaryMetric = `${Math.round(failureProb * 100)}% fail`;
                    xrayDetail = retryOnFailure
                      ? `Retry x${maxRetries} · ${effectiveRun?.metrics.recoveredPayments ?? 0} saved`
                      : `${effectiveRun?.metrics.failedPayments ?? 0} declined`;
                    fillPct = Math.max(0, Math.min(100, 100 - Math.round(failureProb * 100)));
                  } else {
                    primaryMetric = formatMoney(hudProfit, currency);
                    xrayDetail = refundProb > 0
                      ? `${Math.round(refundProb * 100)}% refund · ${effectiveRun?.metrics.refundedOrders ?? 0} ret`
                      : `Price ${formatMoney(unitPrice, currency)} / Cost ${formatMoney(unitCost, currency)}`;
                    fillPct = hudProfit >= 0 ? Math.min(100, Math.max(20, Math.round(hudProfit / 10))) : 8;
                  }

                  return (
                    <div key={key} className="relative flex flex-col">
                      <button
                        type="button"
                        onClick={() => setSelectedStation(key)}
                        className={`relative flex h-full w-full flex-col justify-between rounded-[16px] p-3.5 text-left transition-all duration-200 ease-swift ${healthRingClasses(health, selected)}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#f5f5f5] text-black">
                            <Icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                          </span>
                          <span
                            className={`mt-1 h-2.5 w-2.5 rounded-full ${healthDotColor(health)} ${
                              health !== 'healthy' && !isPlaying ? 'animate-pulse' : ''
                            }`}
                            aria-label={`${title} status: ${health}`}
                          />
                        </div>

                        <div className="mt-3">
                          <div className="text-[11px] font-medium text-[#737373]">{subtitle}</div>
                          <div className="text-[15px] font-semibold text-black">{title}</div>
                          <div className="mt-1 font-mono text-[14px] font-semibold tabular-nums text-[#171717]">
                            {primaryMetric}
                          </div>
                        </div>

                        {xrayMode && (
                          <div className="mt-2.5 space-y-1 border-t border-black/[0.06] pt-2">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  health === 'critical'
                                    ? 'bg-[#dc2626]'
                                    : health === 'warning'
                                      ? 'bg-[#d97706]'
                                      : 'bg-[#0284c7]'
                                }`}
                                style={{ width: `${fillPct}%` }}
                              />
                            </div>
                            <div className="font-mono text-[10px] leading-tight text-[#525252]">
                              {xrayDetail}
                            </div>
                          </div>
                        )}
                      </button>
                      {idx < STATIONS.length - 1 && (
                        <ArrowRight
                          className="pointer-events-none absolute -right-2.5 top-1/2 hidden h-3.5 w-3.5 -translate-y-1/2 text-[#a3a3a3] xl:block"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Lemonade Stand + Big Ambitions Day Recap Card */}
          {recap && (
            <div
              className={`rounded-[18px] border p-5 ${
                recap.bottleneck === 'rule_violation'
                  ? 'border-[#fecaca] bg-[#fef2f2]'
                  : recap.bottleneck === 'healthy'
                    ? 'border-[#a7f3d0] bg-[#ecfdf5]/70'
                    : 'border-[#fde68a] bg-[#fffbeb]/80'
              }`}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-black shadow-xs ring-1 ring-black/[0.06]">
                    {recap.bottleneck === 'healthy' ? (
                      <CheckCircle2 className="h-5 w-5 text-[#059669]" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <AlertTriangle
                        className={`h-5 w-5 ${
                          recap.bottleneck === 'rule_violation' ? 'text-[#dc2626]' : 'text-[#d97706]'
                        }`}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[12px] font-semibold uppercase tracking-wide text-[#525252]">
                        Day Recap · {recap.healthScore}/100 ({recap.gradeLabel})
                      </span>
                    </div>
                    <h3 className="mt-1 text-[17px] font-semibold tracking-tight text-black">
                      {recap.headline}
                    </h3>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {recap.stars.map((s) => (
                        <span
                          key={s.label}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-medium text-[#171717] ring-1 ring-black/[0.06]"
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${s.ok ? 'bg-[#059669]' : 'bg-[#d97706]'}`}
                            aria-hidden="true"
                          />
                          {s.label}: <span className="font-mono text-[#525252]">{s.detail}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                  {recap.fixLabel && recap.fixOverrides && (
                    <button
                      type="button"
                      onClick={() => onApplyQuickFix(recap.fixLabel!, recap.fixOverrides!)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-black px-4 text-[13px] font-medium text-white hover:opacity-90 sm:min-h-0 sm:h-9"
                    >
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      Try fix: {recap.fixLabel}
                    </button>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onJumpToSweep}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-white px-3 text-[12px] font-medium text-black ring-1 ring-black/10 hover:bg-[#f5f5f5] sm:min-h-0 sm:h-8"
                    >
                      <TrendingUp className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      Find Best Stock
                    </button>
                    <button
                      type="button"
                      onClick={onJumpToCompare}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-white px-3 text-[12px] font-medium text-black ring-1 ring-black/10 hover:bg-[#f5f5f5] sm:min-h-0 sm:h-8"
                    >
                      Compare
                      <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Panel: Selected Station Slider Card + Live Profit Sparkline */}
        <aside className="lg:col-span-4">
          <div className="bezel-outer-sm h-full">
            <div className="bezel-inner-sm flex h-full flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                      Adjust station
                    </div>
                    <h2 className="text-[18px] font-semibold text-black">
                      {STATIONS.find((s) => s.key === selectedStation)?.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedStation('inventory')}
                    aria-label="Reset station focus"
                    className="hidden h-7 w-7 items-center justify-center rounded-full text-[#737373] hover:bg-[#f5f5f5] hover:text-black"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Live Outcome Sparkline Preview */}
                <div className="mt-4 rounded-[12px] bg-[#fafafa] p-3 ring-1 ring-black/[0.05]">
                  <div className="flex items-center justify-between text-[11px] text-[#737373]">
                    <span>Live profit curve preview</span>
                    <span className="font-mono font-semibold tabular-nums text-black">
                      {formatMoney(previewRun?.metrics.netMargin ?? 0, currency)}
                    </span>
                  </div>
                  <div className="mt-1">
                    <MiniSparkline
                      points={sparkPoints}
                      color={(previewRun?.metrics.netMargin ?? 0) >= 0 ? '#0284c7' : '#dc2626'}
                    />
                  </div>
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-[#737373] tabular-nums">
                    <span>Served: {previewRun?.metrics.fulfilledOrders ?? 0}</span>
                    <span>Missed: {previewRun?.metrics.rejectedOrders ?? 0}</span>
                  </div>
                </div>

                {/* Station-Specific Sliders */}
                <div className="mt-5 space-y-4">
                  {selectedStation === 'demand_source' && (
                    <>
                      <SliderField
                        id="pb-orders"
                        label="Customer orders"
                        value={totalOrders}
                        min={10}
                        max={300}
                        step={5}
                        display={`${totalOrders} orders`}
                        onChange={(v) => setOverride({ totalOrders: v })}
                      />
                      <SliderField
                        id="pb-window"
                        label="Open hours"
                        value={arrivalWindow}
                        min={2}
                        max={24}
                        step={1}
                        display={`${arrivalWindow} hrs`}
                        onChange={(v) => setOverride({ arrivalWindowHours: v })}
                      />
                      <div>
                        <label htmlFor="pb-pattern" className="block text-[12px] font-medium text-[#525252]">
                          Traffic wave
                        </label>
                        <select
                          id="pb-pattern"
                          value={arrivalPattern}
                          onChange={(e) =>
                            setOverride({
                              arrivalPattern: e.target.value as DemandSourceConfig['arrivalPattern'],
                            })
                          }
                          className="mt-1 h-10 w-full rounded-[10px] border border-[#e5e5e5] bg-white px-3 text-[13px] text-black focus:border-black focus:outline-none"
                        >
                          <option value="uniform">Steady pace</option>
                          <option value="launch_spike">Launch / flash-sale wave (60% peak)</option>
                          <option value="frontloaded">Busy morning (front-loaded)</option>
                          <option value="burst">Four short rushes</option>
                        </select>
                      </div>
                    </>
                  )}

                  {selectedStation === 'inventory' && (
                    <>
                      <SliderField
                        id="pb-stock"
                        label="Starting stock"
                        value={initialStock}
                        min={0}
                        max={250}
                        step={5}
                        display={`${initialStock} units`}
                        onChange={(v) => setOverride({ initialStock: v })}
                      />
                      <div className="rounded-[12px] border border-black/[0.07] bg-[#fafafa] p-3">
                        <label className="flex cursor-pointer items-center justify-between gap-2 text-[13px] font-medium text-black">
                          <span>Auto-restock delivery</span>
                          <input
                            type="checkbox"
                            checked={enableAutoRestock}
                            onChange={(e) => setOverride({ enableAutoRestock: e.target.checked })}
                            className="h-4 w-4 accent-black"
                          />
                        </label>
                        {enableAutoRestock && (
                          <div className="mt-3 space-y-3 border-t border-black/[0.06] pt-3">
                            <SliderField
                              id="pb-restock-th"
                              label="Reorder below"
                              value={restockThreshold}
                              min={0}
                              max={80}
                              step={5}
                              display={`${restockThreshold} units`}
                              onChange={(v) => setOverride({ restockThreshold: v })}
                            />
                            <SliderField
                              id="pb-restock-qty"
                              label="Delivery size"
                              value={restockQty}
                              min={10}
                              max={150}
                              step={5}
                              display={`+${restockQty} units`}
                              onChange={(v) => setOverride({ restockQuantity: v })}
                            />
                            <SliderField
                              id="pb-restock-lead"
                              label="Supplier lead time"
                              value={restockLead}
                              min={0.5}
                              max={6}
                              step={0.5}
                              display={`${restockLead}h`}
                              onChange={(v) => setOverride({ restockLeadTimeHours: v })}
                            />
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {selectedStation === 'processor' && (
                    <>
                      <SliderField
                        id="pb-cap"
                        label="Orders handled per hour"
                        value={capacityPerHour}
                        min={2}
                        max={60}
                        step={1}
                        display={`${capacityPerHour}/hr`}
                        onChange={(v) => setOverride({ capacityPerHour: v })}
                      />
                      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-[12px] border border-black/[0.07] bg-[#fafafa] p-3 text-[13px] font-medium text-black">
                        <span>Queue extra orders to next hour</span>
                        <input
                          type="checkbox"
                          checked={ov.enforceHardCapacity ?? procCfg.enforceHardCapacity}
                          onChange={(e) => setOverride({ enforceHardCapacity: e.target.checked })}
                          className="h-4 w-4 accent-black"
                        />
                      </label>
                    </>
                  )}

                  {selectedStation === 'payment' && (
                    <>
                      <SliderField
                        id="pb-fail"
                        label="Card decline chance"
                        value={Math.round(failureProb * 100)}
                        min={0}
                        max={35}
                        step={1}
                        display={formatPercent(failureProb)}
                        onChange={(v) => setOverride({ failureProbability: v / 100 })}
                      />
                      <div className="rounded-[12px] border border-black/[0.07] bg-[#fafafa] p-3">
                        <label className="flex cursor-pointer items-center justify-between gap-2 text-[13px] font-medium text-black">
                          <span>Auto-retry declined cards</span>
                          <input
                            type="checkbox"
                            checked={retryOnFailure}
                            onChange={(e) => setOverride({ retryOnFailure: e.target.checked })}
                            className="h-4 w-4 accent-black"
                          />
                        </label>
                        {retryOnFailure && (
                          <div className="mt-3 border-t border-black/[0.06] pt-3">
                            <SliderField
                              id="pb-retries"
                              label="Max retry attempts"
                              value={maxRetries}
                              min={1}
                              max={3}
                              step={1}
                              display={`${maxRetries}x`}
                              onChange={(v) => setOverride({ maxPaymentRetries: v })}
                            />
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {selectedStation === 'ledger' && (
                    <>
                      <SliderField
                        id="pb-price"
                        label="Price per order"
                        value={unitPrice}
                        min={5}
                        max={150}
                        step={1}
                        display={formatMoney(unitPrice, currency)}
                        onChange={(v) => setOverride({ unitPrice: v })}
                      />
                      <SliderField
                        id="pb-cost"
                        label="Cost per order"
                        value={unitCost}
                        min={1}
                        max={120}
                        step={1}
                        display={formatMoney(unitCost, currency)}
                        onChange={(v) => setOverride({ unitCost: v })}
                      />
                      <SliderField
                        id="pb-refund"
                        label="Refund / return rate"
                        value={Math.round(refundProb * 100)}
                        min={0}
                        max={30}
                        step={1}
                        display={formatPercent(refundProb)}
                        onChange={(v) => setOverride({ refundProbability: v / 100 })}
                      />
                      {refundProb > 0 && (
                        <label className="flex cursor-pointer items-center justify-between gap-2 rounded-[12px] border border-black/[0.07] bg-[#fafafa] p-3 text-[13px] font-medium text-black">
                          <span>Put returned items back in stock</span>
                          <input
                            type="checkbox"
                            checked={restockOnReturn}
                            onChange={(e) => setOverride({ restockOnReturn: e.target.checked })}
                            className="h-4 w-4 accent-black"
                          />
                        </label>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="mt-5 border-t border-black/[0.06] pt-3.5 text-[11px] text-[#737373]">
                Seed <span className="font-mono text-black">{activeScenario.seed}</span> · Every tweak stays strictly on your device.
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function SliderField({
  id,
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-[12px]">
        <label htmlFor={id} className="font-medium text-[#525252]">
          {label}
        </label>
        <span className="font-mono font-semibold tabular-nums text-black">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 h-2 w-full cursor-pointer appearance-none rounded-full bg-[#e5e5e5] accent-black"
      />
    </div>
  );
}
