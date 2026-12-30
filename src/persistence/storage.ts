/**
 * Local-first project persistence (CAP-008, REQ-017).
 * Handles versioned envelopes, strict structural validation, and backup-protected writes.
 * Never silently overwrites valid user projects when encountering malformed data.
 */

import {
  MODEL_SCHEMA_VERSION,
  PROJECT_FORMAT_VERSION,
  type ProjectRecord,
} from '../domain/types';
import { validateModel } from '../domain/validation';

export const STORAGE_KEY = 'runledger.projects.v1';
export const STORAGE_BACKUP_KEY = 'runledger.projects.backup.v1';
export const ACTIVE_PROJECT_KEY = 'runledger.activeProjectId.v1';

export interface ParseResult<T> {
  ok: true;
  data: T;
}
export interface ParseFailure {
  ok: false;
  code: 'MALFORMED_JSON' | 'UNSUPPORTED_VERSION' | 'INVALID_SCHEMA';
  message: string;
  remediation: string;
}

export function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseProjectJson(rawJson: string): ParseResult<ProjectRecord> | ParseFailure {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      code: 'MALFORMED_JSON',
      message: 'The project file is not valid JSON.',
      remediation: 'Verify the file was not truncated or manually edited incorrectly.',
    };
  }

  if (!isRecordObject(parsed)) {
    return {
      ok: false,
      code: 'INVALID_SCHEMA',
      message: 'Project file must contain a JSON object at the root.',
      remediation: 'Export a fresh project file from Runledger and try again.',
    };
  }

  const version = parsed.formatVersion;
  if (typeof version !== 'number' || version !== PROJECT_FORMAT_VERSION) {
    return {
      ok: false,
      code: 'UNSUPPORTED_VERSION',
      message: `Unsupported project format version "${String(version)}" (expected ${PROJECT_FORMAT_VERSION}).`,
      remediation: `Use a project exported with format version ${PROJECT_FORMAT_VERSION}.`,
    };
  }

  if (
    typeof parsed.id !== 'string' ||
    parsed.id.trim().length === 0 ||
    typeof parsed.name !== 'string' ||
    parsed.name.trim().length === 0 ||
    !isRecordObject(parsed.model)
  ) {
    return {
      ok: false,
      code: 'INVALID_SCHEMA',
      message: 'Project file is missing required metadata (id, name, or model).',
      remediation: 'Ensure the file preserves the top-level id, name, and model fields.',
    };
  }

  const modelObj = parsed.model;
  if (
    typeof modelObj.schemaVersion !== 'number' ||
    modelObj.schemaVersion !== MODEL_SCHEMA_VERSION
  ) {
    return {
      ok: false,
      code: 'UNSUPPORTED_VERSION',
      message: `Unsupported model schema version "${String(modelObj.schemaVersion)}" (expected ${MODEL_SCHEMA_VERSION}).`,
      remediation: 'Upgrade or re-export the model using a compatible version.',
    };
  }

  if (
    !Array.isArray(modelObj.components) ||
    !Array.isArray(modelObj.connections) ||
    !Array.isArray(modelObj.rules) ||
    !Array.isArray(modelObj.invariants) ||
    !Array.isArray(modelObj.scenarios)
  ) {
    return {
      ok: false,
      code: 'INVALID_SCHEMA',
      message: 'Model is missing required collections (components, connections, rules, invariants, or scenarios).',
      remediation: 'Check that the imported file is a valid Runledger project export.',
    };
  }

  const candidate = parsed as unknown as ProjectRecord;
  const validation = validateModel(candidate.model, candidate.model.scenarios[0]);
  if (!validation.valid) {
    const firstError = validation.issues.find((i) => i.severity === 'error');
    return {
      ok: false,
      code: 'INVALID_SCHEMA',
      message: `Project model failed validation: ${firstError?.message ?? 'invalid structure'}`,
      remediation: firstError?.remediation ?? 'Fix the invalid model configuration before importing.',
    };
  }

  return {
    ok: true,
    data: {
      ...candidate,
      runsByScenario: isRecordObject(candidate.runsByScenario) ? candidate.runsByScenario : {},
      batchSummariesByScenario: isRecordObject(candidate.batchSummariesByScenario)
        ? candidate.batchSummariesByScenario
        : {},
    },
  };
}

export function serializeProject(project: ProjectRecord): string {
  return JSON.stringify(
    {
      ...project,
      formatVersion: PROJECT_FORMAT_VERSION,
      updatedAt: new Date().toISOString(),
    },
    null,
    2
  );
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadProjectsFromStorage(): {
  projects: ProjectRecord[];
  activeProjectId: string | null;
  warning?: string;
} {
  const storage = getSafeStorage();
  if (!storage) {
    return { projects: [], activeProjectId: null };
  }

  const raw = storage.getItem(STORAGE_KEY);
  const activeProjectId = storage.getItem(ACTIVE_PROJECT_KEY);
  if (!raw) {
    return { projects: [], activeProjectId };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('Root storage entry is not an array.');
    }
    const validProjects: ProjectRecord[] = [];
    let skipped = 0;
    for (const item of parsed) {
      const check = parseProjectJson(JSON.stringify(item));
      if (check.ok) {
        validProjects.push(check.data);
      } else {
        skipped += 1;
      }
    }
    return {
      projects: validProjects,
      activeProjectId,
      warning:
        skipped > 0
          ? `${skipped} saved project entry could not be validated and was skipped without overwriting backup data.`
          : undefined,
    };
  } catch {
    // Attempt backup recovery without erasing main key silently
    const backup = storage.getItem(STORAGE_BACKUP_KEY);
    if (backup) {
      try {
        const parsedBackup: unknown = JSON.parse(backup);
        if (Array.isArray(parsedBackup)) {
          const recovered: ProjectRecord[] = [];
          for (const item of parsedBackup) {
            const check = parseProjectJson(JSON.stringify(item));
            if (check.ok) {
              recovered.push(check.data);
            }
          }
          if (recovered.length > 0) {
            return {
              projects: recovered,
              activeProjectId,
              warning: 'Primary local storage appeared corrupted; loaded last valid backup snapshot.',
            };
          }
        }
      } catch {
        // Fall through to warning
      }
    }
    return {
      projects: [],
      activeProjectId: null,
      warning: 'Saved local storage data could not be read. Export backups regularly.',
    };
  }
}

export function saveProjectsToStorage(
  projects: ProjectRecord[],
  activeProjectId: string | null
): { ok: true } | { ok: false; message: string } {
  const storage = getSafeStorage();
  if (!storage) {
    return { ok: false, message: 'Local browser storage is unavailable in this environment.' };
  }

  try {
    // Atomic-style write: copy current valid payload to backup before overwriting
    const previous = storage.getItem(STORAGE_KEY);
    const trimmed = projects.map((p) => ({
      ...p,
      // Keep last 5 runs per scenario to avoid blowing localStorage quota
      runsByScenario: Object.fromEntries(
        Object.entries(p.runsByScenario).map(([k, runs]) => [k, runs.slice(0, 5)])
      ),
    }));
    const serialized = JSON.stringify(trimmed);
    if (previous) {
      storage.setItem(STORAGE_BACKUP_KEY, previous);
    }
    storage.setItem(STORAGE_KEY, serialized);
    if (activeProjectId) {
      storage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Could not save locally: ${err.message}`
          : 'Could not save projects to local storage.',
    };
  }
}
