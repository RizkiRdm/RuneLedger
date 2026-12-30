-- Runledger v3.0 SQLite Initial Migration (mirrors src/persistence/sqliteSchema.ts)
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  template_id TEXT,
  format_version INTEGER NOT NULL DEFAULT 1,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  scenario_id TEXT NOT NULL,
  scenario_name TEXT NOT NULL,
  status TEXT NOT NULL,
  seed TEXT NOT NULL,
  engine_version TEXT NOT NULL,
  metrics_json TEXT NOT NULL,
  assumptions_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS run_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  event_id TEXT NOT NULL,
  timestamp_hours REAL NOT NULL,
  outcome TEXT NOT NULL,
  component_name TEXT NOT NULL,
  summary TEXT NOT NULL,
  inventory_after REAL,
  details_json TEXT NOT NULL,
  FOREIGN KEY (run_id) REFERENCES runs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_runs_project ON runs(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_run_events_run_seq ON run_events(run_id, sequence ASC);
CREATE INDEX IF NOT EXISTS idx_run_events_outcome ON run_events(run_id, outcome);
