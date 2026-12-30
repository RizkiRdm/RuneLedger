/**
 * Runledger v2.0 — Polished monochrome SaaS landing page.
 * Strictly local-first: zero sign-up, zero sign-in, zero fake pricing or testimonials.
 * Every simulation metric and chart is computed live by the real discrete-event engine.
 */

import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  GitBranch,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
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

const WORKFLOW_STEPS = [
  {
    num: '01.',
    title: 'Map your flow',
    description:
      'Connect demand, inventory, processing speed, payments, and costs on an interactive node graph with snap alignment.',
  },
  {
    num: '02.',
    title: 'Tune what-ifs',
    description:
      'Duplicate a baseline to test extra stock, launch demand waves, or payment failure risk with a reproducible seed.',
  },
  {
    num: '03.',
    title: 'Watch it run',
    description:
      'See order pulses travel through every step from start to finish at 1x, 2x, or 4x speed—or skip straight to results.',
  },
  {
    num: '04.',
    title: 'Decide with clarity',
    description:
      'Read plain-English takeaways, inspect rule violations immediately, and compare scenarios with visual bar charts.',
  },
];

const FAQ_ITEMS = [
  {
    question: 'Do I need an account or credit card to use Runledger?',
    answer:
      'No. There is no sign-up, login, subscription, or cloud account. Open the workspace and start modeling immediately in your browser.',
  },
  {
    question: 'Where is my business data saved?',
    answer:
      'All models, scenarios, and run snapshots stay exclusively in your browser local storage on your device. You can export or import JSON backups anytime.',
  },
  {
    question: 'Does Runledger work offline or as an installed app?',
    answer:
      'Yes. After your first visit, you can install Runledger on desktop or mobile and keep building and simulating without an internet connection.',
  },
  {
    question: 'Why does the same seed always give the same numbers?',
    answer:
      'The discrete-event engine uses a seeded random generator. Running the same model, scenario, seed, and engine version reproduces the exact same event order and outcomes every time.',
  },
  {
    question: 'Does Runledger use AI or predict guaranteed real-world profit?',
    answer:
      'No. Runledger uses deterministic rules and transparent math only. It is a decision-support tool for testing assumptions before spending real money—not a guaranteed forecast.',
  },
];

const MINI_PIPELINE = [
  'Demand',
  'Inventory',
  'Processor',
  'Payment',
  'Ledger',
];

export function LandingPage({
  onOpenWorkspace,
  onOpenDocs,
  savedProjectCount,
  installButton,
  installBanner,
}: LandingPageProps) {
  const prefersReduced = useReducedMotion();
  const [previewId, setPreviewId] = useState<PreviewTemplateId>('online_store');
  const [heroStock, setHeroStock] = useState<number>(20);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Live simulation data directly from the deterministic engine
  const heroRun = useMemo(() => {
    const project = createProjectFromTemplate('online_store', 'landing-hero');
    const scenario = {
      ...project.model.scenarios[0],
      seed: '42',
      overrides: { initialStock: heroStock },
    };
    return runSimulation(project.model, scenario);
  }, [heroStock]);

  const compareBaseline = useMemo(() => {
    const project = createProjectFromTemplate('online_store', 'landing-cmp-a');
    return runSimulation(project.model, project.model.scenarios[0]);
  }, []);

  const compareHigherStock = useMemo(() => {
    const project = createProjectFromTemplate('online_store', 'landing-cmp-b');
    return runSimulation(project.model, project.model.scenarios[1] ?? project.model.scenarios[0]);
  }, []);

  const launchWaveRun = useMemo(() => {
    const project = createProjectFromTemplate('online_store', 'landing-wave');
    const scenario = {
      ...project.model.scenarios[0],
      seed: '42',
      overrides: { arrivalPattern: 'launch_spike' as const },
    };
    return runSimulation(project.model, scenario);
  }, []);

  const violationRun = useMemo(() => {
    const project = createProjectFromTemplate('oversell_violation', 'landing-violation');
    return runSimulation(project.model, project.model.scenarios[0]);
  }, []);

  const previewData = useMemo(() => {
    const project = createProjectFromTemplate(previewId, `landing-preview-${previewId}`);
    return { project, result: runSimulation(project.model, project.model.scenarios[0]) };
  }, [previewId]);

  const firstViolation = violationRun.violations[0];
  const activePreviewMeta = PREVIEW_OPTIONS.find((p) => p.id === previewId)!;
  const marginGain = compareHigherStock.metrics.netMargin - compareBaseline.metrics.netMargin;
  const fulfilledGain =
    compareHigherStock.metrics.fulfilledOrders - compareBaseline.metrics.fulfilledOrders;

  return (
    <div id="overview" className="min-h-screen bg-white text-black">
      {/* Strict 3-zone sticky top bar */}
      <header className="sticky top-0 z-30 h-16 border-b border-[#e5e5e5] bg-white">
        <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-8 px-6">
          <a
            href="#overview"
            className="shrink-0 whitespace-nowrap text-[16px] font-semibold tracking-tight text-black"
          >
            Runledger
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-[14px] font-medium text-[#525252] md:flex"
          >
            <a href="#features" className="whitespace-nowrap shrink-0 hover:text-black transition-colors">
              Features
            </a>
            <a href="#workflow" className="whitespace-nowrap shrink-0 hover:text-black transition-colors">
              How it works
            </a>
            <a href="#examples" className="whitespace-nowrap shrink-0 hover:text-black transition-colors">
              Examples
            </a>
            <a href="#faq" className="whitespace-nowrap shrink-0 hover:text-black transition-colors">
              FAQ
            </a>
            <button
              type="button"
              onClick={() => onOpenDocs('architecture')}
              className="whitespace-nowrap shrink-0 hover:text-black transition-colors"
            >
              Docs
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {installButton}
            <button
              type="button"
              onClick={() => onOpenWorkspace()}
              className="inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-[26px] bg-black px-4 text-[13px] font-medium text-[#fafafa] transition-opacity hover:opacity-80 sm:h-9"
            >
              {savedProjectCount > 0 ? 'Open Workspace' : 'Start Modeling'}
            </button>
          </div>
        </div>
      </header>

      {installBanner}

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-[1200px] px-6 pb-16 pt-16 sm:pt-24">
          <div className="mx-auto max-w-[780px] text-center">
            <div className="text-[13px] text-[#737373]">
              Local-first · No account required · Deterministic engine
            </div>

            <h1
              className="mt-4 text-[38px] font-semibold leading-[1.08] tracking-[-0.045em] text-black sm:text-[56px]"
              style={{ textWrap: 'balance' }}
            >
              Stress-test your business before you spend a dollar
            </h1>

            <p
              className="mx-auto mt-5 max-w-[620px] text-[17px] leading-[28px] text-[#525252] sm:text-[18px]"
              style={{ textWrap: 'balance' }}
            >
              Build visual operations models, watch simulated orders flow step by step,
              catch costly rule violations early, and compare what-if plans right in your browser.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenWorkspace('online_store')}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[26px] bg-black px-5 text-[14px] font-medium text-[#fafafa] transition-opacity hover:opacity-85"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href="#examples"
                className="inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-[26px] border border-[#e5e5e5] bg-white px-5 text-[14px] font-medium text-[#171717] transition-colors hover:bg-[#f5f5f5]"
              >
                Explore live demo
              </a>
            </div>
          </div>

          {/* Live Interactive Hero Workbench Preview */}
          <div className="dot-backdrop mt-14 rounded-[18px] border border-[#e5e5e5] bg-[#fafafa] p-4 sm:p-6">
            <div className="rounded-[14px] border border-[#e5e5e5] bg-white p-5 sm:p-6">
              <div className="flex flex-col gap-4 border-b border-[#e5e5e5] pb-5 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="text-[12px] text-[#737373]">
                    Live engine preview · 100 orders · 10/hr capacity · 5% payment fail · seed 42
                  </div>
                  <h2 className="mt-1 text-[18px] font-semibold tracking-tight text-black">
                    Try adjusting starting stock
                  </h2>
                </div>

                <div className="w-full max-w-[320px]">
                  <div className="flex items-center justify-between text-[13px]">
                    <label htmlFor="hero-stock-slider" className="font-medium text-black">
                      Starting stock
                    </label>
                    <span className="font-mono font-medium tabular-nums text-black">
                      {heroStock} units
                    </span>
                  </div>
                  <input
                    id="hero-stock-slider"
                    type="range"
                    min={5}
                    max={120}
                    step={5}
                    value={heroStock}
                    onChange={(e) => setHeroStock(Number(e.target.value))}
                    className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#e5e5e5] accent-black"
                  />
                </div>
              </div>

              {/* Animated mini node pipeline preview */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2 rounded-[10px] bg-[#fafafa] px-4 py-3 sm:flex-nowrap sm:justify-between sm:gap-0">
                {MINI_PIPELINE.map((label, idx) => (
                  <div
                    key={label}
                    className={`flex items-center ${idx < MINI_PIPELINE.length - 1 ? 'sm:flex-1' : 'shrink-0'}`}
                  >
                    <motion.div
                      animate={
                        prefersReduced
                          ? undefined
                          : { opacity: [0.72, 1, 0.72] }
                      }
                      transition={{
                        duration: 2.8,
                        repeat: Infinity,
                        delay: idx * 0.42,
                        ease: 'easeInOut',
                      }}
                      className="shrink-0 rounded-[8px] border border-[#e5e5e5] bg-white px-3 py-1.5 text-[12px] font-medium text-black"
                    >
                      {label}
                    </motion.div>
                    {idx < MINI_PIPELINE.length - 1 && (
                      <div className="flex flex-1 items-center justify-center px-2" aria-hidden="true">
                        <span className="hidden h-px flex-1 bg-[#e5e5e5] sm:block" />
                        <ArrowRight className="mx-1 h-3.5 w-3.5 shrink-0 text-[#a3a3a3]" />
                        <span className="hidden h-px flex-1 bg-[#e5e5e5] sm:block" />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Real engine outcome metrics */}
              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-[10px] bg-[#fafafa] p-4">
                  <div className="text-[12px] text-[#737373]">Fulfilled orders</div>
                  <div className="mt-1 text-[28px] font-semibold tracking-tight tabular-nums text-black">
                    {heroRun.metrics.fulfilledOrders}
                  </div>
                </div>
                <div className="rounded-[10px] bg-[#fafafa] p-4">
                  <div className="text-[12px] text-[#737373]">Missed (out of stock)</div>
                  <div className="mt-1 text-[28px] font-semibold tracking-tight tabular-nums text-black">
                    {heroRun.metrics.rejectedOrders}
                  </div>
                </div>
                <div className="rounded-[10px] bg-[#fafafa] p-4">
                  <div className="text-[12px] text-[#737373]">Payment failures</div>
                  <div className="mt-1 text-[28px] font-semibold tracking-tight tabular-nums text-black">
                    {heroRun.metrics.failedPayments}
                  </div>
                </div>
                <div className="rounded-[10px] bg-[#fafafa] p-4">
                  <div className="text-[12px] text-[#737373]">Net margin</div>
                  <div className="mt-1 text-[28px] font-semibold tracking-tight tabular-nums text-black">
                    {formatMoney(heroRun.metrics.netMargin)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Grid — Core Capabilities */}
        <section id="features" className="border-t border-[#e5e5e5] bg-[#fafafa] py-20">
          <div className="mx-auto max-w-[1200px] px-6">
            <div className="max-w-[640px]">
              <div className="text-[13px] font-medium text-[#737373]">Capabilities</div>
              <h2
                className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-black sm:text-[36px]"
                style={{ textWrap: 'balance' }}
              >
                Built for clarity, not spreadsheets or guesswork
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-12">
              {/* Bento 1 (wide): Interactive React Flow Node Graph */}
              <div className="flex flex-col justify-between rounded-[16px] border border-[#e5e5e5] bg-white p-6 md:col-span-7">
                <div>
                  <div className="flex items-center gap-2 text-[14px] font-medium text-[#737373]">
                    <GitBranch className="h-4 w-4 text-black" aria-hidden="true" />
                    Interactive node graph
                  </div>
                  <h3 className="mt-2 text-[20px] font-semibold tracking-tight text-black">
                    Drag, snap, zoom, and wire operations visually
                  </h3>
                  <p className="mt-1.5 max-w-[520px] text-[14px] leading-6 text-[#525252]">
                    Powered by React Flow on desktop with minimap, zoom controls, typed port validation, and full Undo/Redo. On mobile, switch effortlessly to a touch-friendly card list.
                  </p>
                </div>

                <div className="mt-6 grid grid-cols-3 gap-2.5 rounded-[12px] border border-[#e5e5e5] bg-[#fafafa] p-4 text-[12px]">
                  <div className="rounded-[8px] border border-[#e5e5e5] bg-white p-2.5">
                    <div className="text-[#737373]">Demand</div>
                    <div className="mt-0.5 font-semibold text-black tabular-nums">100 / 10h</div>
                  </div>
                  <div className="rounded-[8px] border border-black bg-white p-2.5">
                    <div className="text-[#737373]">Inventory</div>
                    <div className="mt-0.5 font-semibold text-black tabular-nums">20 units</div>
                  </div>
                  <div className="rounded-[8px] border border-[#e5e5e5] bg-white p-2.5">
                    <div className="text-[#737373]">Processor</div>
                    <div className="mt-0.5 font-semibold text-black tabular-nums">10 / hr</div>
                  </div>
                </div>
              </div>

              {/* Bento 2 (narrow): Live Animated Simulation Runs */}
              <div className="flex flex-col justify-between rounded-[16px] border border-[#e5e5e5] bg-white p-6 md:col-span-5">
                <div>
                  <div className="flex items-center gap-2 text-[14px] font-medium text-[#737373]">
                    <Play className="h-4 w-4 text-black" aria-hidden="true" />
                    Animated playback
                  </div>
                  <h3 className="mt-2 text-[20px] font-semibold tracking-tight text-black">
                    Watch every run unfold from node one
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-6 text-[#525252]">
                    Pulses travel edge by edge using real engine events. Run at 1x, 2x, or 4x speed, pause mid-run, or skip straight to results anytime.
                  </p>
                </div>

                <div className="mt-6 space-y-2 rounded-[12px] border border-[#e5e5e5] bg-[#fafafa] p-4">
                  <div className="flex items-center justify-between text-[12px] text-[#737373] tabular-nums">
                    <span>Playback progress</span>
                    <span className="font-mono text-black">1x · 2x · 4x</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                    <motion.div
                      animate={prefersReduced ? { scaleX: 0.72 } : { scaleX: [0.15, 0.92, 0.15] }}
                      transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                      className="h-full w-full origin-left rounded-full bg-[#0284c7]"
                    />
                  </div>
                </div>
              </div>

              {/* Bento 3 (narrow): Guided Visual Rule Builder */}
              <div className="flex flex-col justify-between rounded-[16px] border border-[#e5e5e5] bg-white p-6 md:col-span-5">
                <div>
                  <div className="flex items-center gap-2 text-[14px] font-medium text-[#737373]">
                    <SlidersHorizontal className="h-4 w-4 text-black" aria-hidden="true" />
                    No-code rule builder
                  </div>
                  <h3 className="mt-2 text-[20px] font-semibold tracking-tight text-black">
                    Plain-English rules with dropdowns
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-6 text-[#525252]">
                    Edit stock guards and capacity limits without syntax—or toggle into Expression mode for custom safe formulas.
                  </p>
                </div>

                <div className="mt-6 rounded-[10px] border border-[#e5e5e5] bg-[#fafafa] p-3.5 text-[12px] text-[#171717]">
                  Pass when <strong className="font-semibold">current stock</strong> is{' '}
                  <strong className="font-semibold">at least</strong>{' '}
                  <strong className="font-semibold">order size</strong>, unless overselling is turned on.
                </div>
              </div>

              {/* Bento 4 (wide): Launch / Flash-Sale Demand Waves */}
              <div className="flex flex-col justify-between rounded-[16px] border border-[#e5e5e5] bg-white p-6 md:col-span-7">
                <div>
                  <div className="flex items-center gap-2 text-[14px] font-medium text-[#737373]">
                    <BarChart3 className="h-4 w-4 text-black" aria-hidden="true" />
                    Peak demand modeling
                  </div>
                  <h3 className="mt-2 text-[20px] font-semibold tracking-tight text-black">
                    Simulate launch spikes and flash-sale surges
                  </h3>
                  <p className="mt-1.5 max-w-[520px] text-[14px] leading-6 text-[#525252]">
                    Switch demand timing from steady flow to a 60% peak launch wave and spot bottlenecks before launch day.
                  </p>
                </div>
                <div className="mt-4">
                  <HourlyOrdersBarChart buckets={launchWaveRun.hourlyBuckets} height={140} />
                </div>
              </div>

              {/* Bento 5 (half): Automatic Violation Detection */}
              <div className="flex flex-col justify-between rounded-[16px] border border-[#e5e5e5] bg-white p-6 md:col-span-6">
                <div>
                  <div className="flex items-center gap-2 text-[14px] font-medium text-[#737373]">
                    <AlertTriangle className="h-4 w-4 text-[#dc2626]" aria-hidden="true" />
                    Invariant checker
                  </div>
                  <h3 className="mt-2 text-[20px] font-semibold tracking-tight text-black">
                    Catch broken business rules instantly
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-6 text-[#525252]">
                    Separates normal rejections from impossible outcomes like negative inventory, pinpointing the exact trigger event.
                  </p>
                </div>
                {firstViolation && (
                  <div className="mt-5 rounded-[10px] border border-[#fecaca] bg-[#fef2f2] p-3.5 text-[12px] leading-5 text-[#991b1b]">
                    <div className="font-medium">{firstViolation.invariantName}</div>
                    <div className="mt-0.5 tabular-nums">
                      {firstViolation.observedState} at {firstViolation.triggerEventId}
                    </div>
                  </div>
                )}
              </div>

              {/* Bento 6 (half): Side-by-Side Scenario Comparison */}
              <div className="flex flex-col justify-between rounded-[16px] border border-[#e5e5e5] bg-white p-6 md:col-span-6">
                <div>
                  <div className="flex items-center gap-2 text-[14px] font-medium text-[#737373]">
                    <CheckCircle2 className="h-4 w-4 text-[#0284c7]" aria-hidden="true" />
                    Decision comparison
                  </div>
                  <h3 className="mt-2 text-[20px] font-semibold tracking-tight text-black">
                    Plain-English takeaways & visual deltas
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-6 text-[#525252]">
                    Compare Baseline (20 units) against Higher Stock (50 units) with live engine deltas side by side.
                  </p>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 rounded-[10px] border border-[#e5e5e5] bg-[#fafafa] p-3.5 text-[13px]">
                  <div>
                    <div className="text-[12px] text-[#737373]">Extra fulfilled</div>
                    <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-black">
                      +{fulfilledGain}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] text-[#737373]">Net margin gain</div>
                    <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-black">
                      +{formatMoney(marginGain)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works — 4 editorial steps */}
        <section id="workflow" className="mx-auto max-w-[1200px] px-6 py-20">
          <div className="max-w-[600px]">
            <div className="text-[13px] font-medium text-[#737373]">How it works</div>
            <h2
              className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-black sm:text-[36px]"
              style={{ textWrap: 'balance' }}
            >
              From blank idea to confident scenario in minutes
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 border-t border-[#e5e5e5] pt-8 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((step) => (
              <div key={step.num}>
                <div className="font-mono text-[13px] font-medium text-[#737373] tabular-nums">
                  {step.num}
                </div>
                <h3 className="mt-2 text-[17px] font-semibold text-black">{step.title}</h3>
                <p className="mt-1.5 text-[14px] leading-6 text-[#525252]">{step.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Template Sandbox */}
        <section id="examples" className="border-t border-[#e5e5e5] bg-[#fafafa] py-20">
          <div className="mx-auto max-w-[1200px] px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <div
                  role="tablist"
                  aria-label="Simulation example templates"
                  className="inline-grid h-9 grid-cols-3 rounded-[10px] bg-[#eaeaea] p-1"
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
                          active ? 'bg-white text-black shadow-xs' : 'text-[#525252] hover:text-black'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[13px] text-[#737373]">{activePreviewMeta.caption}</span>
              </div>

              <button
                type="button"
                onClick={() => onOpenWorkspace(previewId)}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[26px] bg-black px-4 text-[13px] font-medium text-[#fafafa] transition-opacity hover:opacity-85"
              >
                Open template
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 rounded-[14px] border border-[#e5e5e5] bg-white p-5 sm:p-6">
              <div className="flex flex-col gap-4 border-b border-[#e5e5e5] pb-5 md:flex-row md:items-end md:justify-between">
                <div>
                  <div className="text-[12px] text-[#737373]">
                    Seed {previewData.result.assumptions.seed} · Engine{' '}
                    {previewData.result.assumptions.engineVersion} · Simulated assumptions
                  </div>
                  <h2 className="mt-1 text-[20px] font-semibold tracking-tight text-black">
                    {previewData.project.name}
                  </h2>
                  <p className="mt-1 max-w-[640px] text-[14px] text-[#525252]">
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
                  <div className="text-[12px] text-[#737373]">
                    Payment fail ({formatPercent(previewData.result.assumptions.failureProbability)})
                  </div>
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

        {/* FAQ Accordion */}
        <section id="faq" className="mx-auto max-w-[820px] px-6 py-20">
          <div className="text-center">
            <div className="text-[13px] font-medium text-[#737373]">FAQ</div>
            <h2
              className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-black sm:text-[36px]"
              style={{ textWrap: 'balance' }}
            >
              Common questions
            </h2>
          </div>

          <div className="mt-10 divide-y divide-[#e5e5e5] border-y border-[#e5e5e5]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 py-5 text-left"
                  >
                    <span className="text-[15px] font-medium text-black">{item.question}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#737373] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="pb-5 text-[14px] leading-6 text-[#525252]">{item.answer}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>

        {/* Closing CTA Band */}
        <section className="border-t border-[#e5e5e5] bg-[#fafafa] py-16">
          <div className="mx-auto max-w-[720px] px-6 text-center">
            <h2
              className="text-[28px] font-semibold tracking-[-0.03em] text-black sm:text-[34px]"
              style={{ textWrap: 'balance' }}
            >
              Ready to test your next launch plan?
            </h2>
            <p className="mt-3 text-[15px] text-[#525252]">
              Start from a built-in template or build your own operational flow from scratch—locally and privately.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenWorkspace('online_store')}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-[26px] bg-black px-5 text-[14px] font-medium text-[#fafafa] transition-opacity hover:opacity-85"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkspace('blank')}
                className="inline-flex h-10 items-center justify-center rounded-[26px] border border-[#e5e5e5] bg-white px-5 text-[14px] font-medium text-[#171717] transition-colors hover:bg-[#f5f5f5]"
              >
                Start blank model
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet single-sentence attribution footer */}
      <footer className="flex min-h-24 items-center justify-center border-t border-[#e5e5e5] bg-white px-6 py-6 text-center">
        <p className="text-[14px] leading-7 text-[#737373]">
          Runledger v2.0 · Local-first business simulation workbench with no account required. Review{' '}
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
