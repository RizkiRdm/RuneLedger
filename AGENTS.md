# Runledger — Agent Entry

Local-first, visual business simulation workbench built on a deterministic discrete-event engine.
No backend, no accounts, no sign-up/sign-in, no LLM integration in MVP.

## Route by task

| Task | Go to |
|---|---|
| Understand constraints, stack, and commands | [CONTEXT.md](CONTEXT.md) |
| Map code ownership or assess change impact | [map/AGENTS.md](map/AGENTS.md) |
| Check PRD requirement IDs and scope | [_shared/requirements-map.md](_shared/requirements-map.md) |
| Check bounded expression grammar and safety | [_shared/expression-language.md](_shared/expression-language.md) |
| Check UI visual tokens and landing layout rules | [_shared/design-tokens.md](_shared/design-tokens.md) |
| Inspect model types, components, or validation | `src/domain/` |
| Inspect scheduler, RNG, rules, invariants, engine | `src/engine/`, `src/rules/`, `src/probability/` |
| Inspect local storage and integration boundary | `src/persistence/`, `src/integrations/` |
| Inspect landing page and simulation workbench UI | `src/components/` |
| Run unit tests | `npx tsx --test src/engine/__tests__/simulation.test.ts` |
| Review waterfall build stages and checks | `stages/` |

## Non-negotiables

1. The simulation engine (`src/engine/`) is the sole source of truth for outcomes.
2. UI components never calculate or fabricate simulation metrics.
3. No `eval`, no `new Function`, no arbitrary user code execution.
4. No sign-up, sign-in, user accounts, cloud sync, or LLM API calls.
5. Every stage output ends at a verifiable check (`stages/*/check.md`).
