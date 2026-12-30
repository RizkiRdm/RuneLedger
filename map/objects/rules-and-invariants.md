---
type: object
universe: live
status: verified
updated: 2026-12-29
---

# Rules & Invariants (`evaluateExpression` / `checkInvariants`)

One sentence: Safe bounded expression evaluator and integrity checker separating rule outcomes from invalid business states.

## Why this shape
Prevents arbitrary code execution (`eval`/`new Function` banned) and guarantees that ordinary business rejections (out of stock, payment declined) are never confused with broken business invariants (negative inventory, exceeded capacity).

## Shape
- Recursive-descent parser with depth, length, and step budgets (`src/rules/expression.ts`).
- Built-in + custom expression invariants evaluated at engine checkpoints (`src/engine/invariants.ts`).
- Each `InvariantViolation` records `invariantId`, `label`, `timestamp`, `triggerEventId`, `triggerEventType`, `componentId`, `componentName`, `observed`, `expected`.

## Connected to
- Consumed by: `src/domain/validation.ts` (static parse check), `src/engine/simulator.ts` (runtime check).
- Documented in: `../../_shared/expression-language.md`.

## If you change this
- **Hits**: `src/domain/validation.ts`, `src/engine/invariants.ts`, `src/engine/__tests__/simulation.test.ts`.
- **Does not hit**: `src/probability/rng.ts`, `src/persistence/storage.ts`.

## Surfaces
Rule editor inside Model Builder Inspector, Invariant Violations panel in Results view.

## See
`src/rules/expression.ts`, `src/engine/invariants.ts`
