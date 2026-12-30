# Requirements Traceability Map

Reference home for preserved PRD IDs from the attached PRD. Source attachment remains at `public/assets/aistudio/PRD_50d874e3.md`.

## Capabilities and implementation homes

| PRD ID | Capability | MVP Module(s) | Status |
|---|---|---|---|
| CAP-001 | Visual Business Model Builder | `src/domain/types.ts`, `src/domain/validation.ts`, `src/components/ModelBuilderView.tsx` | Live |
| CAP-002 | Business Component System | `src/domain/components.ts` (demand, inventory, processor, payment, ledger) | Live |
| CAP-003 | Business Rules & State Transitions | `src/rules/expression.ts`, `src/engine/simulator.ts` | Live |
| CAP-004 | Hybrid Discrete-Event Simulation | `src/engine/scheduler.ts`, `src/engine/simulator.ts` | Live |
| CAP-005 | Probabilistic Experiments | `src/probability/rng.ts`, `src/engine/simulator.ts` (multi-seed batch) | Live |
| CAP-006 | Interactive Simulation Controls | `createSimulationSession()` (`start`, `pause`, `resume`, `step`, `stop`) | Live |
| CAP-007 | Scenario Comparison & Results | `src/components/ResultsView.tsx`, `src/components/CompareView.tsx` | Live |
| CAP-008 | Local Project Persistence | `src/persistence/storage.ts` | Live |
| CAP-009 | Integration Plugin Boundary | `src/integrations/boundary.ts` (JSON & CSV adapters) | Live |
| CAP-010 | Simulation Integrity Checking | `src/engine/invariants.ts` | Live |

## Requirement IDs covered

- Model construction: `REQ-001`, `REQ-002`, `REQ-003`, `REQ-004`
- Simulation execution: `REQ-005`, `REQ-006`, `REQ-007`, `REQ-008`
- Probability & reproducibility: `REQ-009`, `REQ-010`, `REQ-011`
- Results & integrity: `REQ-012`, `REQ-013`, `REQ-014`, `REQ-015`, `REQ-016`
- Persistence & extensibility: `REQ-017`, `REQ-018`, `REQ-019`, `REQ-020`

## Explicit exclusions preserved

- No sign-up, sign-in, accounts, cloud sync, or collaboration.
- No LLM, AI assistant, or autonomous recommendations.
- No live payment, banking, POS, or accounting integration.
- No arbitrary code execution or open plugin marketplace.
