/**
 * Runledger v3.0 — Standalone Soft Structuralism SaaS landing page.
 * Pure product front door separated from the workbench: no accounts, no sign-up,
 * no fake pricing or testimonials. Compact preview uses live deterministic engine math.
 */

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  Download,
  ExternalLink,
  Gamepad2,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { createProjectFromTemplate, type TemplateMetadata } from '../domain/templates';
import { runSimulation } from '../engine/simulator';
import {
  APP_VERSION,
  buildDesktopDownloadLinks,
  DEFAULT_UPDATE_MANIFEST_URL,
  GITHUB_RELEASES_PAGE_URL,
  isConfiguredRepo,
  ONE_LINE_INSTALL_CMD,
  parseReleaseManifest,
  type ReleaseManifest,
} from '../updates/version';
import { formatMoney } from '../utils/format';
import { HourlyOrdersBarChart } from './Charts';
import {
  DoubleBezelCard,
  EyebrowBadge,
  IslandButton,
  RevealOnScroll,
} from './primitives';

interface LandingPageProps {
  onOpenWorkspace: (templateId?: TemplateMetadata['id']) => void;
  onOpenDocs: (initialTab?: 'architecture' | 'prd' | 'limits') => void;
  savedProjectCount: number;
  installButton?: React.ReactNode;
  installBanner?: React.ReactNode;
}

const NAV_LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#workflow', label: 'How it works' },
  { href: '#install', label: 'Install' },
  { href: '#faq', label: 'FAQ' },
];

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Build your flow',
    description:
      'Connect demand, stock, processing speed, payments, and costs on a snap-aligned visual diagram or mobile card list.',
  },
  {
    num: '02',
    title: 'Set your test',
    description:
      'Duplicate a baseline to test launch waves, extra stock, or payment failure risk. Advanced options stay tucked away until needed.',
  },
  {
    num: '03',
    title: 'Watch orders move',
    description:
      'See pooled order tokens ride every connector with Anime.js physics at 0.5x–4x speed—pause anytime or skip straight to results.',
  },
  {
    num: '04',
    title: 'Compare & decide',
    description:
      'Read plain-English takeaways, jump directly to any rule break, and compare scenarios with mobile-friendly cards and charts.',
  },
];

const FAQ_ITEMS = [
  {
    question: 'Do I need an account or subscription?',
    answer:
      'No. Runledger has zero sign-up, login, cloud accounts, or hidden fees. Launch the workspace and test scenarios privately on your device.',
  },
  {
    question: 'Where is my data stored?',
    answer:
      'On web and installed PWA, Runledger saves projects and large histories locally in IndexedDB (automatically migrating older browser storage). On desktop or the local runner daemon, it persists to a local SQLite database file.',
  },
  {
    question: 'How do updates work after I install Runledger?',
    answer:
      'When a new release ships, Runledger checks GitHub Releases (or the PWA service worker) and shows a calm update banner. Click Update & Restart to swap in the new version without touching your saved data.',
  },
  {
    question: 'How is this landing page separated from the docs and app?',
    answer:
      'This landing page introduces Runledger cleanly on its own. Full step-by-step guides live in the standalone Docusaurus documentation site under docs-site/, and the workbench launches inside the app view.',
  },
  {
    question: 'Does Runledger guarantee real-world profit or use AI?',
    answer:
      'No. It runs transparent, deterministic rules with seeded randomness so every test is repeatable. Treat outputs as decision support for checking assumptions before spending money.',
  },
];

const INSTALL_CMD = ONE_LINE_INSTALL_CMD;

const MINI_PIPELINE = ['Demand', 'Stock', 'Speed', 'Payment', 'Ledger'];

export function LandingPage({
  onOpenWorkspace,
  onOpenDocs,
  savedProjectCount,
  installButton,
  installBanner,
}: LandingPageProps) {
  const prefersReduced = useReducedMotion();
  const [heroStock, setHeroStock] = useState<number>(20);
  const [releaseInfo, setReleaseInfo] = useState<ReleaseManifest | null>(null);

  useEffect(() => {
    if (!isConfiguredRepo()) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    fetch(DEFAULT_UPDATE_MANIFEST_URL, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: unknown) => {
        const parsed = parseReleaseManifest(json);
        if (parsed) setReleaseInfo(parsed);
      })
      .catch(() => {
        // Offline or release feed not yet published; stay quiet with zero console noise.
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const releaseVersion = releaseInfo?.version ?? APP_VERSION;
  const fallbackDownloads = buildDesktopDownloadLinks(undefined, releaseVersion);
  const windowsExeUrl = releaseInfo?.windowsExeUrl ?? fallbackDownloads.windowsExeUrl;
  const linuxDebUrl = releaseInfo?.linuxDebUrl ?? fallbackDownloads.linuxDebUrl;
  const repoConfigured = isConfiguredRepo();
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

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

  const firstViolation = violationRun.violations[0];
  const marginGain = compareHigherStock.metrics.netMargin - compareBaseline.metrics.netMargin;
  const fulfilledGain =
    compareHigherStock.metrics.fulfilledOrders - compareBaseline.metrics.fulfilledOrders;

  const handleCopyCommand = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(INSTALL_CMD).then(() => {
        setCopiedCmd(true);
        window.setTimeout(() => setCopiedCmd(false), 2000);
      });
    }
  };

  return (
    <div id="overview" className="min-h-[100dvh] bg-white text-black">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Floating Glass Island Navbar */}
      <header className="fixed left-1/2 top-4 z-40 w-[calc(100%-24px)] max-w-[980px] -translate-x-1/2">
        <div className="island-shadow flex h-14 items-center justify-between gap-4 rounded-full bg-white/80 px-3 pl-5 backdrop-blur-2xl ring-1 ring-black/[0.06]">
          <a
            href="#overview"
            className="shrink-0 whitespace-nowrap text-[15px] font-semibold tracking-tight text-black"
          >
            Runledger
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-[13px] font-medium text-[#525252] md:flex"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="shrink-0 whitespace-nowrap transition-colors duration-200 hover:text-black"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => onOpenDocs('architecture')}
              className="shrink-0 whitespace-nowrap transition-colors duration-200 hover:text-black"
            >
              Docs
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden sm:block">{installButton}</div>
            <button
              type="button"
              onClick={() => onOpenWorkspace()}
              className="inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-black px-4 text-[13px] font-medium text-[#fafafa] transition-transform duration-300 ease-swift hover:opacity-90 active:scale-[0.98]"
            >
              {savedProjectCount > 0 ? 'Launch App' : 'Open App'}
            </button>

            {/* Morphing Hamburger Button (Mobile) */}
            <button
              type="button"
              aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
              className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#f5f5f5] text-black md:hidden"
            >
              <span
                className={`absolute h-[1.5px] w-4 rounded-full bg-black transition-transform duration-300 ease-swift ${
                  drawerOpen ? 'translate-y-0 rotate-45' : '-translate-y-1.5'
                }`}
              />
              <span
                className={`absolute h-[1.5px] w-4 rounded-full bg-black transition-transform duration-300 ease-swift ${
                  drawerOpen ? 'translate-y-0 -rotate-45' : 'translate-y-1.5'
                }`}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Frosted Full-Screen Mobile Overlay Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
            className="fixed inset-0 z-30 flex flex-col justify-center bg-white/95 px-8 backdrop-blur-2xl md:hidden"
          >
            <nav aria-label="Mobile navigation" className="space-y-6">
              {NAV_LINKS.map((link, idx) => (
                <motion.a
                  key={link.href}
                  href={link.href}
                  onClick={() => setDrawerOpen(false)}
                  initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.34,
                    delay: idx * 0.05,
                    ease: [0.32, 0.72, 0, 1],
                  }}
                  className="block text-[32px] font-semibold tracking-[-0.03em] text-black"
                >
                  {link.label}
                </motion.a>
              ))}
              <motion.button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenDocs('architecture');
                }}
                initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.34, delay: 0.22, ease: [0.32, 0.72, 0, 1] }}
                className="block text-[32px] font-semibold tracking-[-0.03em] text-[#525252]"
              >
                Docs
              </motion.button>
            </nav>
            <div className="mt-10 flex flex-wrap gap-3">
              {installButton}
              <IslandButton
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenWorkspace('online_store');
                }}
              >
                Launch Runledger
              </IslandButton>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {installBanner && <div className="pt-20">{installBanner}</div>}

      <main id="main-content">
        {/* Hero Section */}
        <section className="mx-auto max-w-[1200px] px-6 pb-24 pt-32 sm:pb-28 sm:pt-40">
          <div className="mx-auto max-w-[800px] text-center">
            <EyebrowBadge>Runledger v{APP_VERSION} · Local-First Simulation</EyebrowBadge>

            <h1
              className="mt-6 text-[40px] font-semibold leading-[1.06] tracking-[-0.045em] text-black sm:text-[60px]"
              style={{ textWrap: 'balance' }}
            >
              Stress-test your operations before spending a dollar
            </h1>

            <p
              className="mx-auto mt-6 max-w-[600px] text-[17px] leading-[28px] text-[#525252] sm:text-[18px]"
              style={{ textWrap: 'balance' }}
            >
              Model real workflows visually, watch simulated orders travel through every step,
              catch rule breaks early, and keep every file privately on your own device.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <IslandButton
                type="button"
                onClick={() => onOpenWorkspace('online_store')}
                className="min-h-[48px]"
              >
                Launch Workspace
              </IslandButton>
              <a
                href="#install"
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-white px-6 text-[14px] font-medium text-[#171717] ring-1 ring-black/10 transition-colors hover:bg-[#f5f5f5]"
              >
                Install options
              </a>
            </div>
          </div>

          {/* Compact Live Engine Preview in Soft Structuralism Double-Bezel Frame */}
          <RevealOnScroll className="mt-16" delayMs={80}>
            <DoubleBezelCard innerClassName="p-6 sm:p-8">
              <div className="flex flex-col gap-5 border-b border-[#f0f0f0] pb-6 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#737373]">
                    Live Deterministic Preview · Seed 42
                  </div>
                  <h2 className="mt-1.5 text-[20px] font-semibold tracking-tight text-black">
                    Slide starting stock to preview outcomes
                  </h2>
                </div>

                <div className="w-full max-w-[320px]">
                  <div className="flex items-center justify-between text-[13px]">
                    <label htmlFor="hero-stock-slider" className="font-medium text-black">
                      Starting stock
                    </label>
                    <span className="font-mono font-semibold tabular-nums text-black">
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

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2 rounded-[14px] bg-[#fafafa] px-4 py-3.5 sm:flex-nowrap sm:justify-between sm:gap-0">
                {MINI_PIPELINE.map((label, idx) => (
                  <div
                    key={label}
                    className={`flex items-center ${idx < MINI_PIPELINE.length - 1 ? 'sm:flex-1' : 'shrink-0'}`}
                  >
                    <div className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-medium text-black ring-1 ring-black/[0.06]">
                      {label}
                    </div>
                    {idx < MINI_PIPELINE.length - 1 && (
                      <div className="flex flex-1 items-center justify-center px-2" aria-hidden="true">
                        <span className="hidden h-px flex-1 bg-[#e5e5e5] sm:block" />
                        <ArrowRight className="mx-1 h-3.5 w-3.5 shrink-0 text-[#a3a3a3]" strokeWidth={1.5} />
                        <span className="hidden h-px flex-1 bg-[#e5e5e5] sm:block" />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-[14px] bg-[#fafafa] p-4">
                  <div className="text-[12px] text-[#737373]">Completed</div>
                  <div className="mt-1 text-[28px] font-semibold tracking-tight tabular-nums text-black">
                    {heroRun.metrics.fulfilledOrders}
                  </div>
                </div>
                <div className="rounded-[14px] bg-[#fafafa] p-4">
                  <div className="text-[12px] text-[#737373]">Out of stock</div>
                  <div className="mt-1 text-[28px] font-semibold tracking-tight tabular-nums text-black">
                    {heroRun.metrics.rejectedOrders}
                  </div>
                </div>
                <div className="rounded-[14px] bg-[#fafafa] p-4">
                  <div className="text-[12px] text-[#737373]">Payment failed</div>
                  <div className="mt-1 text-[28px] font-semibold tracking-tight tabular-nums text-black">
                    {heroRun.metrics.failedPayments}
                  </div>
                </div>
                <div className="rounded-[14px] bg-[#fafafa] p-4">
                  <div className="text-[12px] text-[#737373]">Profit</div>
                  <div className="mt-1 text-[28px] font-semibold tracking-tight tabular-nums text-black">
                    {formatMoney(heroRun.metrics.netMargin)}
                  </div>
                </div>
              </div>
            </DoubleBezelCard>
          </RevealOnScroll>
        </section>

        {/* Soft Structuralism Bento Capabilities */}
        <section id="features" className="border-t border-black/[0.06] bg-[#fafafa] py-24 sm:py-28">
          <div className="mx-auto max-w-[1200px] px-6">
            <RevealOnScroll>
              <div className="max-w-[640px]">
                <EyebrowBadge>Capabilities</EyebrowBadge>
                <h2
                  className="mt-4 text-[30px] font-semibold tracking-[-0.03em] text-black sm:text-[40px]"
                  style={{ textWrap: 'balance' }}
                >
                  Built for calm clarity across desktop and mobile
                </h2>
              </div>
            </RevealOnScroll>

            <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-12">
              <RevealOnScroll className="md:col-span-7">
                <DoubleBezelCard className="h-full" innerClassName="flex flex-col justify-between p-6 sm:p-7">
                  <div>
                    <div className="flex items-center gap-2 text-[13px] font-medium text-[#737373]">
                      <Gamepad2 className="h-4 w-4 text-black" strokeWidth={1.5} aria-hidden="true" />
                      Game-inspired Play Board
                    </div>
                    <h3 className="mt-2.5 text-[21px] font-semibold tracking-tight text-black">
                      Spot bottlenecks in 3 seconds, not spreadsheets
                    </h3>
                    <p className="mt-2 max-w-[520px] text-[14px] leading-6 text-[#525252]">
                      Tap any station to tweak sliders with an instant profit sparkline, toggle X-Ray Stats overlays, press Play Day, and get a Health Score with one-click fixes.
                    </p>
                  </div>
                  <div className="mt-6 flex flex-wrap gap-2">
                    {['1. Build', '2. Test', '3. Results', '4. Compare'].map((step, idx) => (
                      <span
                        key={step}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-medium ${
                          idx === 0
                            ? 'bg-black text-white'
                            : 'bg-[#fafafa] text-[#525252] ring-1 ring-black/[0.06]'
                        }`}
                      >
                        {step}
                      </span>
                    ))}
                  </div>
                </DoubleBezelCard>
              </RevealOnScroll>

              <RevealOnScroll className="md:col-span-5" delayMs={60}>
                <DoubleBezelCard className="h-full" innerClassName="flex flex-col justify-between p-6 sm:p-7">
                  <div>
                    <div className="flex items-center gap-2 text-[13px] font-medium text-[#737373]">
                      <Play className="h-4 w-4 text-black" strokeWidth={1.5} aria-hidden="true" />
                      Anime.js v3 playback
                    </div>
                    <h3 className="mt-2.5 text-[21px] font-semibold tracking-tight text-black">
                      Watch orders ride every curve
                    </h3>
                    <p className="mt-2 text-[14px] leading-6 text-[#525252]">
                      Pooled order spheres follow live React Flow connectors with elastic spawns, floating margin ticks, amber payment recoils, and crimson violation shakes.
                    </p>
                  </div>
                  <div className="mt-6 flex items-center justify-between rounded-[12px] bg-[#fafafa] px-4 py-3 font-mono text-[12px] text-[#525252]">
                    <span>0.5x · 1x · 2x · 4x</span>
                    <span className="font-semibold text-black">Pause / Skip</span>
                  </div>
                </DoubleBezelCard>
              </RevealOnScroll>

              <RevealOnScroll className="md:col-span-5">
                <DoubleBezelCard className="h-full" innerClassName="flex flex-col justify-between p-6 sm:p-7">
                  <div>
                    <div className="flex items-center gap-2 text-[13px] font-medium text-[#737373]">
                      <Smartphone className="h-4 w-4 text-black" strokeWidth={1.5} aria-hidden="true" />
                      Mobile card views
                    </div>
                    <h3 className="mt-2.5 text-[21px] font-semibold tracking-tight text-black">
                      Zero awkward sideways scrolling
                    </h3>
                    <p className="mt-2 text-[14px] leading-6 text-[#525252]">
                      Order Log, Rule Breaks, and Scenario Compare tables automatically switch to crisp tappable cards on phones with 44px touch targets.
                    </p>
                  </div>
                  <div className="mt-6 rounded-[12px] bg-[#fafafa] p-3.5 text-[12px] text-[#171717]">
                    <div className="flex items-center justify-between font-mono text-[11px] text-[#737373]">
                      <span>#14 · ev-14</span>
                      <span>h02.4</span>
                    </div>
                    <div className="mt-1 font-medium text-black">Order fulfilled · Stock left: 6</div>
                  </div>
                </DoubleBezelCard>
              </RevealOnScroll>

              <RevealOnScroll className="md:col-span-7" delayMs={60}>
                <DoubleBezelCard className="h-full" innerClassName="flex flex-col justify-between p-6 sm:p-7">
                  <div>
                    <div className="flex items-center gap-2 text-[13px] font-medium text-[#737373]">
                      <BarChart3 className="h-4 w-4 text-black" strokeWidth={1.5} aria-hidden="true" />
                      Launch demand waves
                    </div>
                    <h3 className="mt-2.5 text-[21px] font-semibold tracking-tight text-black">
                      Spot flash-sale bottlenecks early
                    </h3>
                    <p className="mt-2 max-w-[520px] text-[14px] leading-6 text-[#525252]">
                      Switch from steady pace to a 60% peak launch wave and inspect hourly order pressure before running a real promotion.
                    </p>
                  </div>
                  <div className="mt-4">
                    <HourlyOrdersBarChart buckets={launchWaveRun.hourlyBuckets} height={136} />
                  </div>
                </DoubleBezelCard>
              </RevealOnScroll>

              <RevealOnScroll className="md:col-span-4">
                <DoubleBezelCard className="h-full" innerClassName="p-6">
                  <Database className="h-4 w-4 text-black" strokeWidth={1.5} aria-hidden="true" />
                  <h3 className="mt-3 text-[17px] font-semibold text-black">
                    IndexedDB + SQLite storage
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-6 text-[#525252]">
                    High-capacity browser IndexedDB on web/PWA and local SQLite files on desktop or daemon.
                  </p>
                </DoubleBezelCard>
              </RevealOnScroll>

              <RevealOnScroll className="md:col-span-4" delayMs={40}>
                <DoubleBezelCard className="h-full" innerClassName="p-6">
                  <SlidersHorizontal className="h-4 w-4 text-black" strokeWidth={1.5} aria-hidden="true" />
                  <h3 className="mt-3 text-[17px] font-semibold text-black">
                    No-code dropdown rules
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-6 text-[#525252]">
                    Write stock and capacity rules with plain dropdowns, or switch into safe Expression mode.
                  </p>
                </DoubleBezelCard>
              </RevealOnScroll>

              <RevealOnScroll className="md:col-span-4" delayMs={80}>
                <DoubleBezelCard className="h-full" innerClassName="p-6">
                  <RefreshCw className="h-4 w-4 text-black" strokeWidth={1.5} aria-hidden="true" />
                  <h3 className="mt-3 text-[17px] font-semibold text-black">
                    One-click Update & Restart
                  </h3>
                  <p className="mt-1.5 text-[14px] leading-6 text-[#525252]">
                    Installed apps check GitHub Releases and swap in updates cleanly without touching your data.
                  </p>
                </DoubleBezelCard>
              </RevealOnScroll>

              <RevealOnScroll className="md:col-span-6">
                <DoubleBezelCard className="h-full" innerClassName="flex flex-col justify-between p-6">
                  <div>
                    <AlertTriangle className="h-4 w-4 text-[#dc2626]" strokeWidth={1.5} aria-hidden="true" />
                    <h3 className="mt-3 text-[18px] font-semibold text-black">
                      Catch impossible states immediately
                    </h3>
                    <p className="mt-1.5 text-[14px] leading-6 text-[#525252]">
                      Separates routine out-of-stock misses from real rule breaks like negative inventory.
                    </p>
                  </div>
                  {firstViolation && (
                    <div className="mt-4 rounded-[12px] border border-[#fecaca] bg-[#fef2f2] p-3 text-[12px] text-[#991b1b]">
                      <div className="font-semibold">{firstViolation.invariantName}</div>
                      <div className="mt-0.5 font-mono tabular-nums">
                        {firstViolation.observedState} · {firstViolation.triggerEventId}
                      </div>
                    </div>
                  )}
                </DoubleBezelCard>
              </RevealOnScroll>

              <RevealOnScroll className="md:col-span-6" delayMs={50}>
                <DoubleBezelCard className="h-full" innerClassName="flex flex-col justify-between p-6">
                  <div>
                    <CheckCircle2 className="h-4 w-4 text-[#0284c7]" strokeWidth={1.5} aria-hidden="true" />
                    <h3 className="mt-3 text-[18px] font-semibold text-black">
                      Clear what-if deltas
                    </h3>
                    <p className="mt-1.5 text-[14px] leading-6 text-[#525252]">
                      Compare Baseline (20 units) vs. Higher Stock (50 units) with live engine differences.
                    </p>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-[12px] bg-[#fafafa] p-3.5 text-[13px]">
                    <div>
                      <div className="text-[12px] text-[#737373]">Extra completed</div>
                      <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-black">
                        +{fulfilledGain}
                      </div>
                    </div>
                    <div>
                      <div className="text-[12px] text-[#737373]">Profit gain</div>
                      <div className="mt-0.5 text-[20px] font-semibold tabular-nums text-black">
                        +{formatMoney(marginGain)}
                      </div>
                    </div>
                  </div>
                </DoubleBezelCard>
              </RevealOnScroll>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="mx-auto max-w-[1200px] px-6 py-24 sm:py-28">
          <RevealOnScroll>
            <div className="max-w-[600px]">
              <EyebrowBadge>How it works</EyebrowBadge>
              <h2
                className="mt-4 text-[30px] font-semibold tracking-[-0.03em] text-black sm:text-[40px]"
                style={{ textWrap: 'balance' }}
              >
                From rough idea to confident comparison in four steps
              </h2>
            </div>
          </RevealOnScroll>

          <div className="mt-12 grid grid-cols-1 gap-8 border-t border-black/[0.06] pt-10 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((step, idx) => (
              <RevealOnScroll key={step.num} delayMs={idx * 45}>
                <div className="font-mono text-[12px] font-medium text-[#737373] tabular-nums">
                  {step.num}
                </div>
                <h3 className="mt-2.5 text-[18px] font-semibold text-black">{step.title}</h3>
                <p className="mt-2 text-[14px] leading-6 text-[#525252]">{step.description}</p>
              </RevealOnScroll>
            ))}
          </div>
        </section>

        {/* Install Runledger — PWA + .sh Background Daemon + Tauri v2 Desktop */}
        <section id="install" className="border-t border-black/[0.06] bg-[#fafafa] py-24 sm:py-28">
          <div className="mx-auto max-w-[1200px] px-6">
            <RevealOnScroll>
              <div className="max-w-[680px]">
                <EyebrowBadge>Install Runledger</EyebrowBadge>
                <h2
                  className="mt-4 text-[30px] font-semibold tracking-[-0.03em] text-black sm:text-[40px]"
                  style={{ textWrap: 'balance' }}
                >
                  Run it in your browser, in the background, or as a desktop app
                </h2>
                <p className="mt-3 text-[15px] leading-7 text-[#525252]">
                  Choose the local setup that fits your device. All options keep your data privately on your machine with zero account required.
                </p>
              </div>
            </RevealOnScroll>

            <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-3">
              <RevealOnScroll>
                <DoubleBezelCard className="h-full" innerClassName="flex flex-col justify-between p-6">
                  <div>
                    <Download className="h-5 w-5 text-black" strokeWidth={1.5} aria-hidden="true" />
                    <h3 className="mt-3 text-[19px] font-semibold text-black">
                      Web & Phone App (PWA)
                    </h3>
                    <p className="mt-2 text-[14px] leading-6 text-[#525252]">
                      Works right now offline with IndexedDB storage and automatic Service Worker update notifications.
                    </p>
                  </div>
                  <div className="mt-6">
                    <button
                      type="button"
                      onClick={() => onOpenWorkspace('online_store')}
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-black px-4 text-[13px] font-medium text-[#fafafa] hover:opacity-90"
                    >
                      Launch in Browser
                    </button>
                  </div>
                </DoubleBezelCard>
              </RevealOnScroll>

              <RevealOnScroll delayMs={60}>
                <DoubleBezelCard className="h-full" innerClassName="flex flex-col justify-between p-6">
                  <div>
                    <Terminal className="h-5 w-5 text-black" strokeWidth={1.5} aria-hidden="true" />
                    <h3 className="mt-3 text-[19px] font-semibold text-black">
                      One-Line Terminal Runner
                    </h3>
                    <p className="mt-2 text-[14px] leading-6 text-[#525252]">
                      No <span className="font-mono text-[12px]">git clone</span> needed. Downloads the latest GitHub Release bundle directly, runs quietly on <span className="font-mono text-[12px]">127.0.0.1</span>, and opens the local Control Panel (<span className="font-mono text-[12px]">/panel</span>).
                    </p>
                  </div>
                  <div className="mt-5 flex items-center justify-between gap-2 rounded-[12px] bg-[#fafafa] px-3 py-2.5 ring-1 ring-black/[0.06]">
                    <code className="truncate font-mono text-[11px] text-black">{INSTALL_CMD}</code>
                    <button
                      type="button"
                      onClick={handleCopyCommand}
                      aria-label="Copy install command"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-black ring-1 ring-black/[0.08] hover:bg-[#f5f5f5]"
                    >
                      {copiedCmd ? (
                        <Check className="h-3.5 w-3.5 text-[#0284c7]" strokeWidth={2} />
                      ) : (
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] text-[#737373]">
                    {repoConfigured
                      ? `Installs latest Runledger v${releaseVersion} from GitHub.`
                      : 'Replace OWNER/REPO with your GitHub repository slug after publishing.'}
                  </p>
                </DoubleBezelCard>
              </RevealOnScroll>

              <RevealOnScroll delayMs={120}>
                <DoubleBezelCard className="h-full" innerClassName="flex flex-col justify-between p-6">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Database className="h-5 w-5 text-black" strokeWidth={1.5} aria-hidden="true" />
                      <span className="rounded-full bg-[#f5f5f5] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#525252] tabular-nums">
                        v{releaseVersion}
                      </span>
                    </div>
                    <h3 className="mt-3 text-[19px] font-semibold text-black">
                      Desktop App (Tauri v2)
                    </h3>
                    <p className="mt-2 text-[14px] leading-6 text-[#525252]">
                      Auto-built by GitHub Actions with system tray background mode, local SQLite database, and signed one-click updates.
                    </p>
                  </div>
                  <div className="mt-5 flex flex-col gap-2">
                    <a
                      href={repoConfigured ? windowsExeUrl : GITHUB_RELEASES_PAGE_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[42px] w-full items-center justify-between rounded-full bg-black px-4 text-[13px] font-medium text-[#fafafa] transition-opacity hover:opacity-90"
                    >
                      <span>Download for Windows (.exe)</span>
                      <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </a>
                    <a
                      href={repoConfigured ? linuxDebUrl : GITHUB_RELEASES_PAGE_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[42px] w-full items-center justify-between rounded-full bg-white px-4 text-[13px] font-medium text-black ring-1 ring-black/10 transition-colors hover:bg-[#f5f5f5]"
                    >
                      <span>Download for Linux (.deb)</span>
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    </a>
                  </div>
                </DoubleBezelCard>
              </RevealOnScroll>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-[820px] px-6 py-24 sm:py-28">
          <RevealOnScroll>
            <div className="text-center">
              <EyebrowBadge>FAQ</EyebrowBadge>
              <h2
                className="mt-4 text-[30px] font-semibold tracking-[-0.03em] text-black sm:text-[40px]"
                style={{ textWrap: 'balance' }}
              >
                Common questions
              </h2>
            </div>
          </RevealOnScroll>

          <div className="mt-12 divide-y divide-black/[0.08] border-y border-black/[0.08]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="flex min-h-[60px] w-full items-center justify-between gap-4 py-5 text-left"
                  >
                    <span className="text-[15px] font-medium text-black">{item.question}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#737373] transition-transform duration-300 ease-swift ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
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

        {/* Closing CTA */}
        <section className="border-t border-black/[0.06] bg-[#fafafa] py-20">
          <div className="mx-auto max-w-[700px] px-6 text-center">
            <h2
              className="text-[30px] font-semibold tracking-[-0.03em] text-black sm:text-[38px]"
              style={{ textWrap: 'balance' }}
            >
              Ready to test your next launch plan?
            </h2>
            <p className="mt-3 text-[15px] text-[#525252]">
              Launch privately with built-in templates—no sign-up needed.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <IslandButton
                type="button"
                onClick={() => onOpenWorkspace('online_store')}
                className="min-h-[48px]"
              >
                Launch Workspace
              </IslandButton>
              <button
                type="button"
                onClick={() => onOpenDocs('architecture')}
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-white px-6 text-[14px] font-medium text-[#171717] ring-1 ring-black/10 transition-colors hover:bg-[#f5f5f5]"
              >
                Read Documentation
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="flex min-h-24 items-center justify-center border-t border-black/[0.06] bg-white px-6 py-8 text-center">
        <p className="text-[13px] leading-7 text-[#737373]">
          Runledger v{APP_VERSION} · Local-first business simulation workbench with zero accounts required.{' '}
          <button
            type="button"
            onClick={() => onOpenWorkspace()}
            className="font-medium text-black underline underline-offset-4 hover:opacity-70"
          >
            Launch App
          </button>{' '}
          ·{' '}
          <button
            type="button"
            onClick={() => onOpenDocs('architecture')}
            className="font-medium text-[#737373] underline underline-offset-4 hover:text-black"
          >
            Architecture & Docs
          </button>{' '}
          ·{' '}
          <button
            type="button"
            onClick={() => onOpenDocs('limits')}
            className="font-medium text-[#737373] underline underline-offset-4 hover:text-black"
          >
            Reproducibility Limits
          </button>
          .
        </p>
      </footer>
    </div>
  );
}
