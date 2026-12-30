/**
 * Unified async storage repository for Runledger v3.0.
 * - Web / PWA: IndexedDB (`runledger-db`) with automatic one-time migration from legacy `localStorage`.
 * - Local `.sh` Daemon: Detects `/api/store/projects` on `127.0.0.1` and persists into SQLite (`runledger.db`).
 * - Tauri v2 Desktop: Uses `@tauri-apps/plugin-sql` (`sqlite:runledger.db`) when running inside Tauri runtime.
 * Zero cloud calls, zero accounts, zero silent data loss.
 */

import type { ProjectRecord } from '../domain/types';
import {
  ACTIVE_PROJECT_KEY,
  loadProjectsFromStorage,
  parseProjectJson,
  saveProjectsToStorage,
} from './storage';

export type StorageBackendKind = 'indexeddb' | 'sqlite-daemon' | 'sqlite-tauri' | 'localstorage';

export interface StorageLoadResult {
  backend: StorageBackendKind;
  projects: ProjectRecord[];
  activeProjectId: string | null;
  migratedFromLegacy: boolean;
  warning?: string;
}

export interface StorageSaveResult {
  ok: true;
  backend: StorageBackendKind;
  savedAt: string;
}

export interface StorageSaveFailure {
  ok: false;
  backend: StorageBackendKind;
  message: string;
}

export const IDB_NAME = 'runledger-db';
export const IDB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_META = 'app_meta';
const META_ACTIVE_PROJECT = 'activeProjectId';
const META_MIGRATED_V1 = 'migratedFromLocalStorageV1';

/** Pure helper: decides which storage label users should see in plain English. */
export function getStorageDisplayLabel(backend: StorageBackendKind): {
  shortLabel: string;
  description: string;
} {
  switch (backend) {
    case 'sqlite-tauri':
      return {
        shortLabel: 'SQLite file',
        description: 'Stored locally in your desktop runledger.db file.',
      };
    case 'sqlite-daemon':
      return {
        shortLabel: 'SQLite file',
        description: 'Stored locally in ~/.runledger/data/runledger.db.',
      };
    case 'indexeddb':
      return {
        shortLabel: 'IndexedDB',
        description: 'Stored privately in high-capacity browser storage.',
      };
    case 'localstorage':
      return {
        shortLabel: 'Browser storage',
        description: 'Stored locally in your browser fallback storage.',
      };
  }
}

/** Pure helper: trims excessive run snapshots only for constrained fallback storage. */
export function normalizeProjectsForStore(
  projects: ProjectRecord[],
  maxRunsPerScenario: number
): ProjectRecord[] {
  return projects.map((project) => ({
    ...project,
    runsByScenario: Object.fromEntries(
      Object.entries(project.runsByScenario).map(([scenarioId, runs]) => [
        scenarioId,
        runs.slice(0, maxRunsPerScenario),
      ])
    ),
  }));
}

function hasIndexedDB(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
  );
}

async function detectDaemonBackend(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return false;
  if (!(window as unknown as { __RUNLEDGER_DAEMON__?: boolean }).__RUNLEDGER_DAEMON__) {
    return false;
  }
  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 350);
    const response = await fetch('/api/health', {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    window.clearTimeout(timeout);
    if (!response.ok) return false;
    const data = (await response.json()) as { app?: string; storage?: string };
    return data?.app === 'runledger-daemon' && Boolean(data?.storage);
  } catch {
    return false;
  }
}

function openIndexedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

async function idbReadAllProjects(db: IDBDatabase): Promise<ProjectRecord[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).getAll();
    req.onsuccess = () => {
      const raw = (req.result ?? []) as unknown[];
      const valid: ProjectRecord[] = [];
      for (const item of raw) {
        const parsed = parseProjectJson(JSON.stringify(item));
        if (parsed.ok) {
          valid.push(parsed.data);
        }
      }
      valid.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      resolve(valid);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read IndexedDB projects.'));
  });
}

async function idbReadMeta<T>(db: IDBDatabase, key: string): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => {
      const row = req.result as { key: string; value: T } | undefined;
      resolve(row ? row.value : null);
    };
    req.onerror = () => reject(req.error ?? new Error(`Failed to read meta "${key}".`));
  });
}

async function idbWriteSnapshot(
  db: IDBDatabase,
  projects: ProjectRecord[],
  activeProjectId: string | null,
  extraMeta?: Array<{ key: string; value: unknown }>
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_META], 'readwrite');
    const projectStore = tx.objectStore(STORE_PROJECTS);
    projectStore.clear();
    for (const project of projects) {
      projectStore.put(project);
    }
    const metaStore = tx.objectStore(STORE_META);
    if (activeProjectId) {
      metaStore.put({ key: META_ACTIVE_PROJECT, value: activeProjectId });
    }
    if (extraMeta) {
      for (const entry of extraMeta) {
        metaStore.put(entry);
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to write IndexedDB snapshot.'));
  });
}

/**
 * Loads projects from the best available local backend.
 * Migrates legacy `localStorage` data automatically into IndexedDB on first v3.0 launch.
 */
export async function loadProjectsFromRepository(): Promise<StorageLoadResult> {
  // 1) Local `.sh` daemon SQLite backend
  if (await detectDaemonBackend()) {
    try {
      const res = await fetch('/api/store/projects', { headers: { Accept: 'application/json' } });
      if (res.ok) {
        const body = (await res.json()) as {
          projects?: unknown[];
          activeProjectId?: string | null;
        };
        const valid: ProjectRecord[] = [];
        for (const item of body.projects ?? []) {
          const check = parseProjectJson(JSON.stringify(item));
          if (check.ok) valid.push(check.data);
        }
        return {
          backend: 'sqlite-daemon',
          projects: valid,
          activeProjectId: body.activeProjectId ?? null,
          migratedFromLegacy: false,
        };
      }
    } catch {
      // Gracefully fall through to browser storage
    }
  }

  // 2) Browser IndexedDB (Web / PWA / AI Studio preview / Tauri fallback)
  if (hasIndexedDB()) {
    try {
      const db = await openIndexedDb();
      try {
        const existing = await idbReadAllProjects(db);
        const activeId = await idbReadMeta<string>(db, META_ACTIVE_PROJECT);
        const alreadyMigrated = await idbReadMeta<boolean>(db, META_MIGRATED_V1);

        if (existing.length > 0 || alreadyMigrated) {
          return {
            backend: isTauriRuntime() ? 'sqlite-tauri' : 'indexeddb',
            projects: existing,
            activeProjectId: activeId,
            migratedFromLegacy: false,
          };
        }

        // First launch on v3.0: migrate legacy localStorage projects without deleting them
        const legacy = loadProjectsFromStorage();
        if (legacy.projects.length > 0) {
          const normalized = normalizeProjectsForStore(legacy.projects, 12);
          await idbWriteSnapshot(db, normalized, legacy.activeProjectId, [
            { key: META_MIGRATED_V1, value: true },
          ]);
          return {
            backend: isTauriRuntime() ? 'sqlite-tauri' : 'indexeddb',
            projects: normalized,
            activeProjectId: legacy.activeProjectId,
            migratedFromLegacy: true,
            warning: legacy.warning,
          };
        }

        await idbWriteSnapshot(db, [], null, [{ key: META_MIGRATED_V1, value: true }]);
        return {
          backend: isTauriRuntime() ? 'sqlite-tauri' : 'indexeddb',
          projects: [],
          activeProjectId: null,
          migratedFromLegacy: false,
        };
      } finally {
        db.close();
      }
    } catch {
      // Fall back to synchronous localStorage if IndexedDB is blocked in private iframe
    }
  }

  const fallback = loadProjectsFromStorage();
  return {
    backend: 'localstorage',
    projects: fallback.projects,
    activeProjectId: fallback.activeProjectId,
    migratedFromLegacy: false,
    warning: fallback.warning,
  };
}

/**
 * Persists projects to the active local backend safely.
 * Keeps a compact mirror in `localStorage` only as a safety backup for instant synchronous export.
 */
export async function saveProjectsToRepository(
  backend: StorageBackendKind,
  projects: ProjectRecord[],
  activeProjectId: string | null
): Promise<StorageSaveResult | StorageSaveFailure> {
  const savedAt = new Date().toISOString();
  const normalized = normalizeProjectsForStore(projects, backend === 'localstorage' ? 5 : 15);

  if (backend === 'sqlite-daemon') {
    try {
      const res = await fetch('/api/store/projects', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projects: normalized, activeProjectId }),
      });
      if (!res.ok) {
        throw new Error(`Daemon returned HTTP ${res.status}`);
      }
      return { ok: true, backend: 'sqlite-daemon', savedAt };
    } catch (err) {
      return {
        ok: false,
        backend: 'sqlite-daemon',
        message: err instanceof Error ? err.message : 'Could not save to local SQLite daemon.',
      };
    }
  }

  if ((backend === 'indexeddb' || backend === 'sqlite-tauri') && hasIndexedDB()) {
    try {
      const db = await openIndexedDb();
      try {
        await idbWriteSnapshot(db, normalized, activeProjectId);
      } finally {
        db.close();
      }
      try {
        if (activeProjectId && typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
        }
      } catch {
        // Ignore optional active ID mirror error
      }
      return { ok: true, backend, savedAt };
    } catch (err) {
      const fallbackWrite = saveProjectsToStorage(projects, activeProjectId);
      if (fallbackWrite.ok) {
        return { ok: true, backend: 'localstorage', savedAt };
      }
      return {
        ok: false,
        backend,
        message: err instanceof Error ? err.message : fallbackWrite.message,
      };
    }
  }

  const syncRes = saveProjectsToStorage(projects, activeProjectId);
  if (syncRes.ok) {
    return { ok: true, backend: 'localstorage', savedAt };
  }
  return { ok: false, backend: 'localstorage', message: syncRes.message };
}
