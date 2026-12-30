# Stage 06 — Final Verification

## Inputs
- `../03_engine/check.md`
- `../04_interface/check.md`
- `../05_persistence/check.md`

## Checks
1. Unit tests: `npx tsx --test src/engine/__tests__/simulation.test.ts`
2. Type check: `npm run lint` (`tsc --noEmit`)
3. Production build: `npm run build` (`vite build`)
4. Browser visual & interactive verification at `1440x900` and `390x844`.

## Result
See `check.md`.
