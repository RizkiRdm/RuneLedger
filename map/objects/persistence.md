---
type: object
universe: live
status: verified
updated: 2026-12-29
---

# Persistence & Integration Boundary (`ProjectEnvelope` / `IntegrationAdapter`)

One sentence: Versioned local-first storage and isolated import/export adapter boundary.

## Why this shape
Keeps corrupted or unsupported files from overwriting valid user projects and separates future trusted integrations from the core engine.

## Shape
- `formatVersion: 1` envelope with project metadata + `model` (`src/persistence/storage.ts`).
- Structural validation on load/import rejects malformed JSON, unknown versions, and invalid models without mutating current state.
- Atomic-style `localStorage` write with previous-snapshot backup key.
- Built-in adapters for JSON project import/export and CSV export (`src/integrations/boundary.ts`).

## Connected to
- Validates using: `src/domain/validation.ts`.
- Looks like but is not: backend API or cloud sync (explicitly out of scope).

## If you change this
- **Hits**: `FORMAT_VERSION`, migration handling, `src/components/ImportExportModal.tsx`, persistence tests.
- **Does not hit**: `src/engine/simulator.ts`, `src/probability/rng.ts`.

## Surfaces
Projects drawer, Save button, Import/Export modal.

## See
`src/persistence/storage.ts`, `src/integrations/boundary.ts`
