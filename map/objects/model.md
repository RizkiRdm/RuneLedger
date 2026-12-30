---
type: object
universe: live
status: verified
updated: 2026-12-29
---

# Business Model (`BusinessModel`)

One sentence: Versioned container describing components, typed connections, rules, invariants, and scenarios for one project.

## Why this shape
Separates editable model structure from simulation runtime state so runs always operate on an immutable snapshot and saved projects stay clean after errors or resource-limit stops.

## Shape
- Owns `schemaVersion`, `components[]`, `connections[]`, `rules[]`, `invariants[]`, `scenarios[]` (`src/domain/types.ts`).
- Built-in catalog (`demand_source`, `inventory`, `processor`, `payment`, `ledger`) defines ports, default config, and field validation (`src/domain/components.ts`).
- Validated before execution by `validateProject()` / `validateModel()` (`src/domain/validation.ts`).

## Connected to
- Owns: `ModelComponent`, `Connection`, `BusinessRule`, `InvariantDefinition`, `ScenarioConfig`.
- Consumed by: `src/engine/simulator.ts`, `src/persistence/storage.ts`, `src/components/ModelBuilderView.tsx`.
- Looks like but is not: `SimulationResult` (runtime output, never mutates the model).

## If you change this
- **Hits**: `src/domain/validation.ts`, `src/domain/templates.ts`, `src/engine/simulator.ts`, `src/persistence/storage.ts`, `src/engine/__tests__/simulation.test.ts`.
- **Does not hit**: `src/probability/rng.ts`, `src/engine/scheduler.ts`.

## Surfaces
Read/written by Model Builder UI, Scenario UI, Persistence, Import/Export adapter, and Simulation Engine.

## See
`src/domain/types.ts`, `src/domain/components.ts`, `src/domain/validation.ts`
