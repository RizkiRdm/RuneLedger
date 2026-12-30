# Runledger — Workspace Context

One job: orient contributors to the product scope, modular monolith boundaries, stack rationale, and verification commands.

## Product constraints

- Local-first: works offline in the browser with `localStorage` and JSON import/export.
- Zero authentication: no sign-up, sign-in, or user accounts.
- Zero LLM in MVP: deterministic rules and seeded discrete-event execution only.
- Decision-support framing: simulated outcomes reflect configured assumptions, not guaranteed real-world forecasts.

## Stack choice (Stage 1)

Kept the existing React 19 + Vite 8 + Tailwind CSS v4 + TypeScript 7 stack instead of replacing it.
- Why: supports a fast visual workbench, zero-backend browser execution, clean separation of pure TypeScript simulation modules from React UI, and built-in `node:test` verification via `tsx`.
- Packaging: builds to a static bundle via `npm run build` (`dist/`), runnable locally or packaged later as a desktop shell without altering `src/engine/`.

## Directory map

- `src/domain/` — Data contracts, component catalog, templates, and model validation.
- `src/rules/` — Bounded recursive-descent expression parser and evaluator.
- `src/probability/` — Deterministic seeded PRNG (`mulberry32`) and Bernoulli sampling.
- `src/engine/` — Event scheduler, invariant checker, discrete-event simulator, session runner, and automated tests.
- `src/persistence/` — Versioned `localStorage` storage with backup recovery and strict validation.
- `src/integrations/` — Isolated JSON and CSV import/export adapters with explicit permission metadata.
- `src/components/` — Landing page and visual workbench UI (`DESIGN.md`: monochrome Geist + interface quilt).
- `map/` — ICM system map of live nouns and change-impact index.
- `_shared/` — Stable factory references (requirements, expression grammar, design tokens).
- `stages/` — Numbered waterfall build stages with `CONTEXT.md` and `check.md`.

## Commands

- Install: `npm install`
- Dev server: `npm run dev` (managed by platform on port 3000)
- Type check: `npm run lint` (`tsc --noEmit`)
- Build: `npm run build` (`vite build`)
- Unit tests: `npx tsx --test src/engine/__tests__/simulation.test.ts`
