# Stage 03 — Simulation Engine & Automated Tests

## Inputs
- `../02_contracts/check.md`
- `../../src/domain/`

## Output
Deterministic scheduler, seeded PRNG, bounded expression evaluator, invariant checker, simulation session runner, and `node:test` suite (`src/engine/__tests__/simulation.test.ts`).

## Check
Run `npx tsx --test src/engine/__tests__/simulation.test.ts`. Result recorded in `check.md`.
