# Runledger v2.0 — Workspace Context

One job: orient contributors to the product scope, modular monolith boundaries, stack rationale, and verification commands for **Runledger v2.0** (simulation engine `ENGINE_VERSION = "1.0.0"` preserved for seed reproducibility).

## Product constraints

- Local-first: works offline in the browser with `localStorage`, installable PWA support, and JSON/CSV import/export.
- Zero authentication: no sign-up, sign-in, or user accounts.
- Zero LLM: deterministic rules, plain-English template takeaways, and seeded discrete-event execution only.
- Decision-support framing: simulated outcomes reflect configured assumptions, not guaranteed real-world forecasts.

## Stack choice

Built on **React 19 + Vite 8 + Tailwind CSS v4 + TypeScript 7**, extended in v2.0 with:
- **`@xyflow/react` (v13)**: desktop interactive node graph canvas with snap-to-grid dragging, pan/zoom, minimap, and typed handle wiring (paired with a touch-friendly mobile card-list view).
- **`motion`**: compositor-friendly node activation feedback, traveling simulation pulses, FAQ transitions, and spotlight tour choreography (`prefers-reduced-motion` compliant).
- **`vite-plugin-pwa`**: installable app manifest, service worker offline caching, and non-intrusive client notifications.

## Directory map

- `src/domain/` — Data contracts, component catalog, templates, validation, deterministic takeaways (`insights.ts`), and pure React Flow adapter (`flowAdapter.ts`).
- `src/rules/` — Bounded recursive-descent expression parser/evaluator plus synced visual dropdown rule builder (`visualBuilder.ts`).
- `src/probability/` — Deterministic seeded PRNG (`mulberry32`) and Bernoulli sampling.
- `src/engine/` — Event scheduler, invariant checker, discrete-event simulator (`launch_spike` demand waves supported), session runner, and deterministic playback frame compiler (`playback.ts`).
- `src/onboarding/` — End-to-end spotlight tour step definitions and `localStorage` persistence.
- `src/pwa/` — Install state machine and client notification helpers.
- `src/persistence/` — Versioned `localStorage` storage with backup recovery and strict validation.
- `src/integrations/` — Isolated JSON and CSV import/export adapters with explicit permission metadata.
- `src/components/` — Monochrome SaaS landing page, React Flow canvas, Motion playback bar, spotlight tour overlay, rule editor, charts, and workbench views.
- `docs/screenshots/` — Refreshed v2.0 user-guide screenshots embedded in `README.md`.
- `map/` — ICM system map of live nouns and change-impact index.
- `_shared/` — Stable factory references (requirements, expression grammar, design tokens).
- `stages/` — Numbered waterfall build stages with `CONTEXT.md` and `check.md`.

## Commands

- Install: `npm install`
- Dev server: `npm run dev` (managed by platform on port 3000)
- Type check: `npm run lint` (`tsc --noEmit`)
- Build: `npm run build` (`vite build`)
- Unit tests: `npx tsx --test src/engine/__tests__/simulation.test.ts src/engine/__tests__/playback.test.ts src/domain/__tests__/flowAdapter.test.ts src/domain/__tests__/insights.test.ts src/rules/__tests__/visualBuilder.test.ts src/pwa/__tests__/state.test.ts`
