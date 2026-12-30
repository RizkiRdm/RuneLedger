---
type: object
universe: live
status: verified
updated: 2026-12-29
---

# Simulation Engine (`SimulationSession` / `runSimulation`)

One sentence: UI-independent discrete-event engine executing business transactions through a deterministic priority queue.

## Why this shape
Ensures reproducibility for identical `(model, scenario, engineVersion, seed)` and isolates business simulation truth from React rendering.

## Shape
- Priority queue ordered strictly by `(timestamp, priority, sequence)` (`src/engine/scheduler.ts`).
- Seeded PRNG (`mulberry32` + Bernoulli sampler) isolated in `src/probability/rng.ts`.
- Supports one-shot `runSimulation()`, stepped `createSimulationSession()` (`pause`/`resume`/`stepBatch`/`stop`), and multi-seed `runBatchExperiment()` (`src/engine/simulator.ts`).
- Enforces `maxEvents` and `maxTimeHours` limits with explicit status `limit_reached`.

## Connected to
- Consumes: `BusinessModel`, `ScenarioConfig`, `src/rules/expression.ts`, `src/probability/rng.ts`, `src/engine/invariants.ts`.
- Produces: `SimulationResult` (metrics, hourly buckets, ordered `EventRecord[]`, `InvariantViolation[]`, `ExecutionError[]`).
- Looks like but is not: UI charts/tables (pure projections of `SimulationResult`).

## If you change this
- **Hits**: `ENGINE_VERSION`, reproducibility test fixtures, `src/components/ResultsView.tsx`, `src/components/LandingPage.tsx` (live quilt).
- **Does not hit**: `src/persistence/storage.ts` schema version unless persisted result shape changes.

## Surfaces
Called by `src/engine/__tests__/simulation.test.ts`, Landing Page quilt, and Workspace Shell.

## See
`src/engine/simulator.ts`, `src/engine/scheduler.ts`, `src/probability/rng.ts`
