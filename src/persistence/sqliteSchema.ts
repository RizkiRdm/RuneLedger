/**
 * Canonical SQLite schema shared by Tauri v2 desktop (`runledger.db`)
 * and the local `.sh` background daemon (`~/.runledger/data/runledger.db`).
 * Mirrors the object stores used by IndexedDB on web/PWA.
 */

export const SQLITE_SCHEMA_VERSION = 1;

export const SQLITE_INIT_SQL = `
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  format_version INTEGER NOT NULL,
  template_id TEXT,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS runs (
  run_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  scenario_id TEXT NOT NULL,
  status TEXT NOT NULL,
  seed TEXT NOT NULL,
  fulfilled_orders INTEGER NOT NULL DEFAULT 0,
  rejected_orders INTEGER NOT NULL DEFAULT 0,
  failed_payments INTEGER NOT NULL DEFAULT 0,
  violation_count INTEGER NOT NULL DEFAULT 0,
  net_margin REAL NOT NULL DEFAULT 0,
  summary_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_runs_project_scenario
  ON runs (project_id, scenario_id, created_at DESC);

CREATE TABLE IF NOT EXISTS run_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  event_id TEXT NOT NULL,
  timestamp_hours REAL NOT NULL,
  component_id TEXT,
  outcome TEXT NOT NULL,
  summary TEXT NOT NULL,
  inventory_after REAL,
  payload_json TEXT NOT NULL,
  FOREIGN KEY (run_id) REFERENCES runs(run_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_run_events_lookup
  ON run_events (run_id, outcome, sequence);
`.trim();
