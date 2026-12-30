# Runledger v3.0 — Workspace Context

One job: orient contributors to product scope, modular monolith boundaries, stack rationale, packaging, and verification commands for **Runledger v3.0** (simulation engine `ENGINE_VERSION = "1.0.0"` preserved for seed reproducibility).

## Product constraints

- Local-first: **IndexedDB** (`runledger-db`) on web/PWA (auto-migrating legacy `localStorage`), **SQLite** (`runledger.db`) on `.sh` daemon and Tauri v2 desktop, plus JSON/CSV import/export.
- Zero authentication: no sign-up, sign-in, or user accounts.
- Zero LLM: deterministic rules, plain-English template takeaways, and seeded discrete-event execution only.
- Decision-support framing: simulated outcomes reflect configured assumptions, not guaranteed real-world forecasts.

## Stack choice

Built on **React 19 + Vite 8 + Tailwind CSS v4 + TypeScript 7**, extended in v3.0 with:
- **`animejs` (`^3.2.2`)**: pooled physical order spheres riding real React Flow SVG connector paths (`anime.path()`), elastic spawns, floating ticks, and crimson violation shakes.
- **`@xyflow/react` (`^13.1.0`)**: desktop snap-aligned node graph canvas paired with mobile card lists.
- **`motion`**: UI transitions, Double-Bezel playback bar, FAQ accordion, and morphing mobile drawer (`prefers-reduced-motion` compliant).
- **`vite-plugin-pwa`**: installable app manifest, service worker offline caching, and unified update trigger feeding `UpdateBanner`.
- **Docusaurus v3 (`docs-site/`)**: standalone React/MDX documentation site (`routeBasePath: '/'`, `blog: false`).
- **Tauri v2 (`src-tauri/`) + `.sh` daemon (`scripts/`)**: dual local desktop packaging with tray/control-panel background operation and GitHub Releases auto-update.

## Directory map

- `src/domain/` — Data contracts, component catalog, templates, validation, deterministic takeaways (`insights.ts`), and bidirectional React Flow adapter (`flowAdapter.ts`).
- `src/rules/` — Bounded recursive-descent expression parser/evaluator plus synced visual dropdown rule builder (`visualBuilder.ts`).
- `src/probability/` — Deterministic seeded PRNG (`mulberry32`) and Bernoulli sampling.
- `src/engine/` — Event scheduler, invariant checker, discrete-event simulator, playback compiler (`playback.ts`), and Anime.js token journey compiler (`tokenJourneys.ts`).
- `src/persistence/` — Shared SQLite schema (`sqliteSchema.ts`), unified async repository (`repository.ts`), and legacy `localStorage` fallback/migration (`storage.ts`).
- `src/updates/` — Semver/manifest helpers (`version.ts`) and unified updater hook (`useAppUpdater.ts`).
- `src/components/` — Soft Structuralism primitives, standalone Landing Page, WorkspaceShell (guided 4-step bar + Undo delete + UpdateBanner), React Flow + `AnimeTokenOverlay`, mobile card views (`ResultsView`, `CompareView`), and modals.
- `src-tauri/` — Official Tauri v2 scaffold (`Cargo.toml`, `tauri.conf.json`, `capabilities/default.json`, `migrations/001_init.sql`, `src/lib.rs`).
- `scripts/` — POSIX `install.sh`, `runledger.sh`, and loopback `127.0.0.1` `daemon/server.mjs` with `/panel` Control Panel.
- `docs-site/` — Standalone Docusaurus v3 React/MDX documentation site.
- `.github/workflows/release.yml` — Signed Tauri v2 GitHub Releases + `latest.json` workflow.
- `public/version.json` — Release version manifest.

## Commands

- Install: `npm install`
- Dev server: `npm run dev` (managed by platform on port 3000)
- Type check: `npm run lint` (`tsc --noEmit`)
- Build: `npm run build` (`vite build`)
- Unit tests: `npx --yes tsx --test src/persistence/__tests__/repository.test.ts src/updates/__tests__/version.test.ts src/engine/__tests__/tokenJourneys.test.ts src/engine/__tests__/simulation.test.ts src/engine/__tests__/playback.test.ts src/domain/__tests__/flowAdapter.test.ts src/domain/__tests__/insights.test.ts src/rules/__tests__/visualBuilder.test.ts src/pwa/__tests__/state.test.ts`
- Shell syntax check: `bash -n scripts/install.sh scripts/runledger.sh`
