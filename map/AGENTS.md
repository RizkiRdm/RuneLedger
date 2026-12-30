# System Map — Catalog

Walkable edit graph for Runledger. Source code under `src/` is the source of truth.

## Name collisions (Product term ↔ Code type)

| Product term | Code type / module |
|---|---|
| Business Model | `BusinessModel` (`src/domain/types.ts`) |
| Component | `ModelComponent` (`src/domain/types.ts`), catalog in `src/domain/components.ts` |
| Scenario | `ScenarioConfig` (`src/domain/types.ts`) |
| Simulation Run | `SimulationResult` (`src/domain/types.ts`) |
| Rule / Condition | `BusinessRule` (`src/domain/types.ts`), evaluator in `src/rules/expression.ts` |
| Invariant / Integrity Check | `InvariantDefinition` + `InvariantViolation` (`src/engine/invariants.ts`) |
| Project File | `ProjectEnvelope` (`src/persistence/storage.ts`) |

## Routes

- How to walk the map: [CONTEXT.md](CONTEXT.md)
- Live object cards: [objects/_index.md](objects/_index.md)
- Change-impact index: [effects/CONTEXT.md](effects/CONTEXT.md)
