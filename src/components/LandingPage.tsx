/**
 * Landing page implementing DESIGN.md ("components as the canvas"):
 * - Opaque 64px sticky header (no sign-up or sign-in!)
 * - Compact opening promise with Geist 48px/1.1/-0.05em display
 * - 4-column Interface Quilt populated exclusively by live engine simulation outputs
 * - 256px white closing veil dissolving the quilt
 * - Interactive Preview Frame with dot-grid backdrop and template switcher
 * - Centered 96px single-sentence attribution footer
 */

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Play,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { COMPONENT_CATALOG, COMPONENT_TYPE_LIST } from '../domain/components';
import { createProjectFromTemplate, type TemplateMetadata } from '../domain/templates';
import { runSimulation } from '../engine/simulator';
import { formatMoney, formatPercent } from '../utils/format';
import { HourlyOrdersBarChart, InventoryAreaChart } from './Charts';

interface LandingPageProps {
  onOpenWorkspace: (templateId?: TemplateMetadata['id']) => void;
  onOpenDocs: (initialTab?: 'architecture' | 'prd' | 'limits') => void;
  savedProjectCount: number;
  installButton?: React.ReactNode;
  installBanner?: React.ReactNode;
}

type PreviewTemplateId = 'online_store' | 'oversell_violation' | 'high_capacity';

const PREVIEW_OPTIONS: Array<{
  id: PreviewTemplateId;
  label: string;
  caption: string;
}> = [
  {
    id: 'online_store',
    label: 'Online Store',
    caption: '20 units · 100 orders · 10/hr capacity · 5% payment fail',
  },
  {
    id: 'oversell_violation',
    label: 'Violation Test',
    caption: 'Oversell guard disabled to catch negative inventory invariants',
  },
  {
    id: 'high_capacity',
    label: 'High Capacity',
    caption: '120 units · 100 orders · 25/hr capacity · 3% payment fail',
  },
];

export function LandingPage({
  onOpenWorkspace,
  onOpenDocs,
  savedProjectCount,
  installButton,
  installBanner,
}: LandingPageProps) {
  const [previewId, setPreviewId] = useState<PreviewTemplateId>('online_store');
  const [quiltStock, setQuiltStock] = useState<number>(20);

  // All displayed numbers are computed live by the real discrete-event engine
  const baselineRun = useMemo(() => {
    const project = createProjectFromTemplate('online_store', 'landing-baseline');
    const scenario = {
      ...project.model.scenarios[0],
      seed: '42',
      overrides: { initialStock: quiltStock },
    };
    return { project, result: runSimulation(project.model, scenario) };
  }, [quiltStock]);

  const violationRun = useMemo(() => {
    const project = createProjectFromTemplate('oversell_violation', 'landing-violation');
    return runSimulation(project.model, project.model.scenarios[0]);
  }, []);

  const previewData = useMemo(() => {
    const project = createProjectFromTemplate(previewId, `landing-preview-${previewId}`);
    return { project, result: runSimulation(project.model, project.model.scenarios[0]) };
  }, [previewId]);

  const bMetrics = baselineRun.result.metrics;
  const recentEvents = baselineRun.result.events.slice(0, 5);
  const firstViolation = violationRun.violations[0];
  const activePreviewMeta = PREVIEW_OPTIONS.find((p) => p.id === previewId)!;

  return (
    <div id="overview" className="min-h-screen bg-white text-black">
      {/* Opaque 64px sticky header — 3 zones, no sign-up/sign-in */}
      <header className="sticky top-0 z-30 h-16 border-b border-[#e5e5e5] bg-white">
        <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-8 px-6">
          <a
            href="#overview"
            className="shrink-0 whitespace-nowrap text-[16px] font-semibold tracking-tight text-black"
          >
            Runledger
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 md:flex"
          >
            <a
              href="#overview"
              className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-[8px] px-2.5 text-[14px] font-medium text-black transition-colors hover:bg-[#f5f5f5] hover:text-[#171717]"
            >
              Overview
            </a>
            <a
              href="#examples"
              className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-[8px] px-2.5 text-[14px] font-medium text-black transition-colors hover:bg-[#f5f5f5] hover:text-[#171717]"
            >
              Examples
            </a>
            <a
              href="#components"
              className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-[8px] px-2.5 text-[14px] font-medium text-black transition-colors hover:bg-[#f5f5f5] hover:text-[#171717]"
            >
              Components
            </a>
            <button
              type="button"
              onClick={() => onOpenDocs('architecture')}
              className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-[8px] px-2.5 text-[14px] font-medium text-black transition-colors hover:bg-[#f5f5f5] hover:text-[#171717]"
            >
              Architecture
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {installButton}
            <button
              type="button"
              onClick={() => onOpenWorkspace()}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[26px] bg-black px-3.5 text-[14px] font-medium text-[#fafafa] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#737373] sm:h-[35px]"
            >
              {savedProjectCount > 0 ? 'Open Workspace' : 'Get Started'}
            </button>
          </div>
        </div>
      </header>

      {installBanner}

      <main>
        {/* Opening Promise — exact DESIGN.md scale & rhythm */}
        <section className="mx-auto max-w-[896px] px-6 pb-12 pt-20 text-center">
          <button
            type="button"
            onClick={() => onOpenDocs('limits')}
            className="inline-flex h-[22px] items-center gap-1 rounded-full bg-[#f5f5f5] px-2.5 text-[12px] font-medium text-[#171717] transition-colors hover:bg-[#eaeaea]"
          >
            <span>Local-first discrete-event engine</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>

          <h1
            className="mt-4 text-[36px] font-semibold leading-[1.1] tracking-[-0.05em] text-black sm:text-[48px]"
            style={{ textWrap: 'balance' }}
          >
            Test Your Business Before You Spend
          </h1>

          <p
            className="mx-auto mt-4 max-w-[680px] text-[17px] leading-[28px] text-black sm:text-[18px]"
            style={{ textWrap: 'balance' }}
          >
            Build operational models with visual components, run deterministic
            simulations with seeded uncertainty, catch rule violations, and
            compare scenarios right in your browser.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => onOpenWorkspace('online_store')}
              className="inline-flex h-[35px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[26px] bg-black px-4 text-[14px] font-medium text-[#fafafa] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#737373]"
            >
              <span>Open Workspace</span>
            </button>
            <a
              href="#examples"
              className="inline-flex h-[36px] shrink-0 items-center justify-center whitespace-nowrap rounded-[26px] bg-[#f5f5f5] px-4 text-[14px] font-medium text-[#171717] transition-colors hover:bg-[#ebebeb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#737373]"
            >
              Explore Examples
            </a>
          </div>
        </section>

        {/* Interface Quilt — 4 independently stacked columns backed by #f5f5f5 + 256px closing veil */}
        <section
          aria-label="Live simulation preview quilt"
          className="quilt-stage-gradient relative overflow-hidden px-6 pt-6"
        >
          <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
            {/* Column 1 */}
            <div className="flex flex-col gap-6">
              <div className="panel-shadow flex flex-col gap-5 overflow-hidden rounded-[24px] bg-white py-5">
                <div className="px-5">
                  <h2 className="text-[16px] font-medium leading-6 text-[#0a0a0a]">
                    Online Store Outcome
                  </h2>
                  <p className="mt-1 text-[14px] leading-5 text-[#737373]">
                    Live run with {quiltStock} units, 100 orders, 5% payment fail, seed 42.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 px-5">
                  <div className="rounded-[10px] bg-[#f5f5f5] p-3">
                    <div className="text-[12px] text-[#737373]">Fulfilled</div>
                    <div className="mt-1 text-[24px] font-semibold tabular-nums text-[#0a0a0a]">
                      {bMetrics.fulfilledOrders}
                    </div>
                  </div>
                  <div className="rounded-[10px] bg-[#f5f5f5] p-3">
                    <div className="text-[12px] text-[#737373]">Rejected</div>
                    <div className="mt-1 text-[24px] font-semibold tabular-nums text-[#0a0a0a]">
                      {bMetrics.rejectedOrders}
                    </div>
                  </div>
                  <div className="rounded-[10px] bg-[#f5f5f5] p-3">
                    <div className="text-[12px] text-[#737373]">Payment failed</div>
                    <div className="mt-1 text-[24px] font-semibold tabular-nums text-[#0a0a0a]">
                      {bMetrics.failedPayments}
                    </div>
                  </div>
                  <div className="rounded-[10px] bg-[#f5f5f5] p-3">
                    <div className="text-[12px] text-[#737373]">Remaining stock</div>
                    <div className="mt-1 text-[24px] font-semibold tabular-nums text-[#0a0a0a]">
                      {bMetrics.remainingInventory}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-[#e5e5e5] px-5 pt-4 text-[13px]">
                  <span className="text-[#737373]">Net margin</span>
                  <span className="font-medium tabular-nums text-[#0a0a0a]">
                    {formatMoney(bMetrics.netMargin)}
                  </span>
                </div>
              </div>

              <div className="panel-shadow flex flex-col gap-4 overflow-hidden rounded-[24px] bg-white p-5">
                <div className="flex items-center gap-2 text-[16px] font-medium text-[#0a0a0a]">
                  <ShieldCheck className="h-4 w-4 text-[#0a0a0a]" aria-hidden="true" />
                  <span>Seeded Reproducibility</span>
                </div>
                <p className="text-[14px] leading-5 text-[#737373]">
                  Same model, seed, and engine version always reproduce identical event logs.
                </p>
                <div className="grid grid-cols-2 gap-2 text-[12px]">
                  <div className="rounded-[8px] border border-[#e5e5e5] px-3 py-2">
                    <div className="text-[#737373]">Seed</div>
                    <div className="mt-0.5 font-mono font-medium text-[#0a0a0a]">42</div>
                  </div>
                  <div className="rounded-[8px] border border-[#e5e5e5] px-3 py-2">
                    <div className="text-[#737373]">Engine</div>
                    <div className="mt-0.5 font-mono font-medium text-[#0a0a0a]">1.0.0</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Column 2 */}
            <div className="flex flex-col gap-6">
              <div className="panel-shadow flex flex-col gap-5 overflow-hidden rounded-[24px] bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[16px] font-medium leading-6 text-[#0a0a0a]">
                      Try Starting Inventory
                    </h2>
                    <p className="mt-0.5 text-[14px] leading-5 text-[#737373]">
                      Adjust stock to rerun the live simulation engine.
                    </p>
                  </div>
                  <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#737373]" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex items-center justify-between text-[13px]">
                    <label htmlFor="quilt-stock-slider" className="font-medium text-[#0a0a0a]">
                      Starting stock
                    </label>
                    <span className="font-mono tabular-nums text-[#0a0a0a]">
                      {quiltStock} units
                    </span>
                  </div>
                  <input
                    id="quilt-stock-slider"
                    type="range"
                    min={5}
                    max={120}
                    step={5}
                    value={quiltStock}
                    onChange={(e) => setQuiltStock(Number(e.target.value))}
                    className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#e5e5e5] accent-black"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-[#737373] tabular-nums">
                    <span>5</span>
                    <span>60</span>
                    <span>120</span>
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-[10px] bg-[#f5f5f5] px-3 py-2.5 text-[13px]">
                  <span className="text-[#737373]">Gross revenue</span>
                  <span className="font-medium tabular-nums text-[#0a0a0a]">
                    {formatMoney(bMetrics.grossRevenue)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenWorkspace('online_store')}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] bg-black px-3 text-[13px] font-medium text-[#fafafa] transition-opacity hover:opacity-85"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Customize in Builder
                </button>
              </div>

              <div className="panel-shadow flex flex-col gap-3 overflow-hidden rounded-[24px] bg-white p-5">
                <div className="flex items-center gap-2 text-[16px] font-medium text-[#0a0a0a]">
                  <GitBranch className="h-4 w-4 text-[#0a0a0a]" aria-hidden="true" />
                  <span>Executable Flow</span>
                </div>
                <ol className="flex flex-col gap-2 text-[13px]">
                  {COMPONENT_TYPE_LIST.map((type, idx) => (
                    <li
                      key={type}
                      className="flex items-center justify-between rounded-[8px] bg-[#f5f5f5] px-3 py-2"
                    >
                      <span className="font-medium text-[#0a0a0a]">
                        {idx + 1}. {COMPONENT_CATALOG[type].label}
                      </span>
                      <span className="text-[12px] text-[#737373]">
                        {COMPONENT_CATALOG[type].ports.length} port{COMPONENT_CATALOG[type].ports.length === 1 ? '' : 's'}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Column 3 */}
            <div className="flex flex-col gap-6">
              <div className="panel-shadow flex flex-col gap-4 overflow-hidden rounded-[24px] bg-white p-5">
                <div>
                  <h2 className="text-[16px] font-medium leading-6 text-[#0a0a0a]">
                    Hourly Order Outcomes
                  </h2>
                  <p className="mt-0.5 text-[14px] leading-5 text-[#737373]">
                    {bMetrics.processedEventCount} events across {bMetrics.durationHours} simulated hours.
                  </p>
                </div>
                <HourlyOrdersBarChart buckets={baselineRun.result.hourlyBuckets} height={165} />
              </div>

              <div className="panel-shadow flex flex-col gap-3 overflow-hidden rounded-[24px] bg-white p-5">
                <div className="flex items-center gap-2 text-[16px] font-medium text-[#0a0a0a]">
                  <AlertTriangle className="h-4 w-4 text-[#dc2626]" aria-hidden="true" />
                  <span>Invariant Check Fixture</span>
                </div>
                <p className="text-[13px] leading-5 text-[#737373]">
                  When oversell protection is disabled, the engine detects negative stock immediately.
                </p>
                {firstViolation ? (
                  <div className="rounded-[10px] border border-[#fecaca] bg-[#fef2f2] p-3 text-[12px] leading-5 text-[#991b1b]">
                    <div className="font-medium">{firstViolation.invariantName}</div>
                    <div className="mt-0.5 tabular-nums">
                      {firstViolation.observedState} at {firstViolation.triggerEventId}
                    </div>
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => onOpenWorkspace('oversell_violation')}
                  className="inline-flex h-8 w-full items-center justify-center rounded-[8px] bg-[#f5f5f5] px-3 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#ebebeb]"
                >
                  Inspect violation fixture
                </button>
              </div>
            </div>

            {/* Column 4 */}
            <div className="flex flex-col gap-6">
              <div className="panel-shadow flex flex-col gap-4 overflow-hidden rounded-[24px] bg-white p-5">
                <div>
                  <h2 className="text-[16px] font-medium leading-6 text-[#0a0a0a]">
                    Bounded Rule Expressions
                  </h2>
                  <p className="mt-0.5 text-[14px] leading-5 text-[#737373]">
                    Validated safely without arbitrary code execution.
                  </p>
                </div>
                <div className="space-y-2">
                  {baselineRun.project.model.rules.map((rule) => (
                    <div key={rule.id} className="rounded-[10px] border border-[#e5e5e5] p-3">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-[#0a0a0a]">{rule.name}</span>
                        <span className="text-[12px] text-[#737373]">{rule.actionOnFalse}</span>
                      </div>
                      <code className="mt-1.5 block whitespace-normal break-words rounded-[6px] bg-[#f5f5f5] px-2 py-1.5 font-mono text-[11px] leading-4 text-[#171717]">
                        {rule.expression}
                      </code>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel-shadow flex flex-col gap-3 overflow-hidden rounded-[24px] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-medium leading-6 text-[#0a0a0a]">
                    Recent Event Queue
                  </h2>
                  <CheckCircle2 className="h-4 w-4 text-[#737373]" aria-hidden="true" />
                </div>
                <ul className="divide-y divide-[#e5e5e5] text-[12px]">
                  {recentEvents.map((ev) => (
                    <li key={ev.eventId} className="py-2 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between text-[#737373]">
                        <span className="font-mono text-[#0a0a0a]">{ev.eventId}</span>
                        <span className="tabular-nums">h{ev.timestampHours.toFixed(2)}</span>
                      </div>
                      <div className="mt-0.5 truncate text-[#737373]">{ev.summary}</div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* 256px closing veil dissolving the decorative quilt cleanly into white */}
          <div className="closing-veil pointer-events-none absolute bottom-0 left-0 right-0 h-44 sm:h-64" />
        </section>

        {/* Interactive Example Preview Frame (matches DESIGN.md Interactive Example Galleries) */}
        <section id="examples" className="mx-auto max-w-[1400px] px-6 py-20 sm:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div
                role="tablist"
                aria-label="Simulation example templates"
                className="inline-grid h-8 grid-cols-3 rounded-[10px] bg-[#f5f5f5] p-1"
              >
                {PREVIEW_OPTIONS.map((opt) => {
                  const active = opt.id === previewId;
                  return (
                    <button
                      key={opt.id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setPreviewId(opt.id)}
                      className={`inline-flex items-center justify-center whitespace-nowrap rounded-[6px] px-3 text-[12px] font-medium transition-colors ${
                        active
                          ? 'bg-white text-black shadow-xs'
                          : 'text-[#737373] hover:text-black'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-[14px] text-[#737373]">{activePreviewMeta.caption}</span>
            </div>

            <button
              type="button"
              onClick={() => onOpenWorkspace(previewId)}
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] bg-black px-3 text-[13px] font-medium text-[#fafafa] transition-opacity hover:opacity-80"
            >
              Open in Workspace
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="dot-backdrop mt-4 overflow-hidden rounded-[14px] border border-[#e5e5e5] bg-[#f5f5f5] p-4 sm:p-6">
            <div className="rounded-[12px] border border-[#e5e5e5] bg-white p-5 sm:p-6">
              <div className="flex flex-col gap-4 border-b border-[#e5e5e5] pb-5 md:flex-row md:items-end md:justify-between">
                <div>
                  <div className="text-[12px] text-[#737373]">
                    Seed {previewData.result.assumptions.seed} · Engine {previewData.result.assumptions.engineVersion} · Simulated assumptions
                  </div>
                  <h2 className="mt-1 text-[20px] font-semibold tracking-tight text-black">
                    {previewData.project.name}
                  </h2>
                  <p className="mt-1 max-w-[640px] text-[14px] text-[#737373]">
                    {previewData.project.model.description}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[13px] font-medium">
                  {previewData.result.metrics.violationCount > 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-[#dc2626]">
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      {previewData.result.metrics.violationCount} invariant violations detected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[#0a0a0a]">
                      <CheckCircle2 className="h-4 w-4 text-[#0284c7]" aria-hidden="true" />
                      All {previewData.result.metrics.invariantsEvaluated} checks passed
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                <div>
                  <div className="text-[12px] text-[#737373]">Incoming</div>
                  <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-black">
                    {previewData.result.metrics.incomingOrders}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#737373]">Fulfilled</div>
                  <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-black">
                    {previewData.result.metrics.fulfilledOrders}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#737373]">Rejected</div>
                  <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-black">
                    {previewData.result.metrics.rejectedOrders}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#737373]">Payment fail ({formatPercent(previewData.result.assumptions.failureProbability)})</div>
                  <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-black">
                    {previewData.result.metrics.failedPayments}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#737373]">Ending stock</div>
                  <div
                    className={`mt-0.5 text-[20px] font-semibold tabular-nums ${
                      previewData.result.metrics.remainingInventory < 0
                        ? 'text-[#dc2626]'
                        : 'text-black'
                    }`}
                  >
                    {previewData.result.metrics.remainingInventory}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#737373]">Net margin</div>
                  <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-black">
                    {formatMoney(previewData.result.metrics.netMargin)}
                  </div>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-[14px] font-medium text-[#0a0a0a]">
                    Orders by Simulated Hour
                  </h3>
                  <HourlyOrdersBarChart buckets={previewData.result.hourlyBuckets} height={190} />
                </div>
                <div>
                  <h3 className="mb-2 text-[14px] font-medium text-[#0a0a0a]">
                    Inventory Trajectory
                  </h3>
                  <InventoryAreaChart
                    buckets={previewData.result.hourlyBuckets}
                    startingInventory={previewData.result.assumptions.initialStock}
                    height={190}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Component Catalog Band */}
        <section
          id="components"
          className="border-t border-[#e5e5e5] bg-[#fafafa] py-16"
        >
          <div className="mx-auto max-w-[1400px] px-6 sm:px-8">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-[16px] font-medium text-black">
                  Core Business Components
                </h2>
                <p className="mt-1 max-w-[600px] text-[14px] text-[#737373]">
                  Five executable building blocks with explicit inputs, outputs,
                  validation rules, and deterministic state transitions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenWorkspace('blank')}
                className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-[8px] border border-[#e5e5e5] bg-white px-3 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f5f5f5]"
              >
                Start blank model
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
              {COMPONENT_TYPE_LIST.map((type) => {
                const def = COMPONENT_CATALOG[type];
                return (
                  <div
                    key={type}
                    className="flex flex-col justify-between rounded-[14px] border border-[#e5e5e5] bg-white p-4"
                  >
                    <div>
                      <h3 className="text-[15px] font-medium text-black">
                        {def.label}
                      </h3>
                      <p className="mt-1 text-[13px] leading-5 text-[#737373]">
                        {def.description}
                      </p>
                    </div>
                    <div className="mt-4 border-t border-[#e5e5e5] pt-3 text-[12px] text-[#737373]">
                      {def.ports.map((p) => (
                        <div key={p.id} className="flex items-center justify-between">
                          <span>{p.direction === 'in' ? 'In' : 'Out'}: {p.label}</span>
                          <span className="font-mono text-[11px] text-[#171717]">{p.dataType}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Understated 96px single-sentence attribution footer matching DESIGN.md */}
      <footer className="flex min-h-24 items-center justify-center border-t border-[#e5e5e5] bg-white px-6 py-6 text-center">
        <p className="text-[14px] leading-7 text-[#737373]">
          Local-first business simulation workbench with no account required. Review{' '}
          <button
            type="button"
            onClick={() => onOpenDocs('architecture')}
            className="font-medium text-[#737373] underline underline-offset-4 hover:text-black"
          >
            architecture
          </button>
          ,{' '}
          <button
            type="button"
            onClick={() => onOpenDocs('prd')}
            className="font-medium text-[#737373] underline underline-offset-4 hover:text-black"
          >
            PRD scope
          </button>
          , and{' '}
          <button
            type="button"
            onClick={() => onOpenDocs('limits')}
            className="font-medium text-[#737373] underline underline-offset-4 hover:text-black"
          >
            reproducibility limits
          </button>
          .
        </p>
      </footer>
    </div>
  );
}
