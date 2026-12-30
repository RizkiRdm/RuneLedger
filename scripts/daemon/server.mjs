/**
 * Runledger Local Background Daemon Server (Loopback-only 127.0.0.1)
 * - Serves built app assets from `dist/`
 * - Exposes a local Control Panel at `/panel` (Open, Status, Check Update, Stop)
 * - Persists projects into ~/.runledger/data/ (SQLite via node:sqlite when available, atomic JSON fallback)
 * - Protects mutating control endpoints with `X-Runledger-Action` header check
 */

import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_HOME = process.env.RUNLEDGER_HOME || path.join(os.homedir(), '.runledger');
const DATA_DIR = path.join(APP_HOME, 'data');
const DIST_DIR = process.env.RUNLEDGER_DIST || path.resolve(__dirname, '../../dist');
const HOST = '127.0.0.1';
const PORT = Number(process.env.RUNLEDGER_PORT || 4173);
const APP_VERSION = process.env.RUNLEDGER_VERSION || '3.0.0';
const UPDATE_MANIFEST_URL = process.env.RUNLEDGER_UPDATE_URL || '';

fs.mkdirSync(DATA_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
};

// Initialize local SQLite database if Node provides built-in node:sqlite, otherwise atomic JSON file
let storageEngine = 'json-fallback';
let sqliteDb = null;
const SQLITE_PATH = path.join(DATA_DIR, 'runledger.db');
const JSON_FALLBACK_PATH = path.join(DATA_DIR, 'store.json');

try {
  const sqliteMod = await import('node:sqlite');
  if (sqliteMod?.DatabaseSync) {
    sqliteDb = new sqliteMod.DatabaseSync(SQLITE_PATH);
    sqliteDb.exec(`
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
    `);
    storageEngine = 'sqlite';
  }
} catch {
  storageEngine = 'json-fallback';
}

function readStore() {
  if (sqliteDb) {
    const rows = sqliteDb.prepare('SELECT payload_json FROM projects ORDER BY updated_at DESC').all();
    const meta = sqliteDb.prepare('SELECT value FROM app_meta WHERE key = ?').get('activeProjectId');
    return {
      projects: rows.map((r) => JSON.parse(String(r.payload_json))),
      activeProjectId: meta ? String(meta.value) : null,
    };
  }
  if (!fs.existsSync(JSON_FALLBACK_PATH)) {
    return { projects: [], activeProjectId: null };
  }
  return JSON.parse(fs.readFileSync(JSON_FALLBACK_PATH, 'utf8'));
}

function writeStore(payload) {
  const projects = Array.isArray(payload?.projects) ? payload.projects : [];
  const activeProjectId = typeof payload?.activeProjectId === 'string' ? payload.activeProjectId : null;
  const now = new Date().toISOString();

  if (sqliteDb) {
    sqliteDb.exec('BEGIN IMMEDIATE');
    try {
      sqliteDb.exec('DELETE FROM projects');
      const insert = sqliteDb.prepare(`
        INSERT INTO projects (id, name, template_id, format_version, payload_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const proj of projects) {
        insert.run(
          String(proj.id),
          String(proj.name ?? 'Untitled'),
          proj.templateId ? String(proj.templateId) : null,
          Number(proj.formatVersion ?? 1),
          JSON.stringify(proj),
          String(proj.createdAt ?? now),
          String(proj.updatedAt ?? now)
        );
      }
      if (activeProjectId) {
        sqliteDb
          .prepare(
            `INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
          )
          .run('activeProjectId', activeProjectId, now);
      }
      sqliteDb.exec('COMMIT');
    } catch (err) {
      sqliteDb.exec('ROLLBACK');
      throw err;
    }
    return;
  }

  const tmpPath = `${JSON_FALLBACK_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify({ projects, activeProjectId, updatedAt: now }, null, 2));
  fs.renameSync(tmpPath, JSON_FALLBACK_PATH);
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readRequestBody(req, limitBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function renderPanelHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Runledger Control Panel</title>
  <style>
    :root { font-family: ui-sans-serif, -apple-system, system-ui, sans-serif; color: #0a0a0a; background: #fafafa; }
    body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px; }
    .outer { background: #f2f2f4; padding: 6px; border-radius: 28px; box-shadow: 0 24px 60px -28px rgba(0,0,0,.16); max-width: 460px; width: 100%; }
    .inner { background: #fff; border-radius: 22px; padding: 28px; box-shadow: inset 0 1px 0 rgba(255,255,255,.9), 0 0 0 1px rgba(0,0,0,.05); }
    .badge { display: inline-block; font-size: 10px; letter-spacing: .18em; text-transform: uppercase; background: #f4f4f5; padding: 4px 10px; border-radius: 999px; color: #525252; }
    h1 { margin: 12px 0 6px; font-size: 24px; letter-spacing: -.03em; }
    p { margin: 0 0 18px; color: #525252; font-size: 14px; line-height: 1.5; }
    .meta { background: #fafafa; border-radius: 14px; padding: 14px; font-size: 13px; margin-bottom: 18px; }
    .row { display: flex; justify-content: space-between; padding: 4px 0; }
    .actions { display: grid; gap: 10px; }
    button, a.btn { display: inline-flex; align-items: center; justify-content: center; height: 44px; border-radius: 999px; border: none; font-size: 14px; font-weight: 500; text-decoration: none; cursor: pointer; }
    .primary { background: #0a0a0a; color: #fff; }
    .secondary { background: #f4f4f5; color: #0a0a0a; }
    .danger { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
    #msg { margin-top: 14px; font-size: 13px; color: #525252; min-height: 20px; }
  </style>
</head>
<body>
  <div class="outer">
    <div class="inner">
      <span class="badge">Local Background Runner</span>
      <h1>Runledger Panel</h1>
      <p>Control your local Runledger instance running privately on 127.0.0.1:${PORT}.</p>
      <div class="meta">
        <div class="row"><span>Status</span><strong style="color:#0284c7">Running</strong></div>
        <div class="row"><span>Version</span><strong>v${APP_VERSION}</strong></div>
        <div class="row"><span>Storage</span><strong>${storageEngine === 'sqlite' ? 'SQLite (runledger.db)' : 'Local JSON Store'}</strong></div>
        <div class="row"><span>Data folder</span><strong style="font-size:11px">~/.runledger/data</strong></div>
      </div>
      <div class="actions">
        <a class="btn primary" href="/">Open Runledger</a>
        <button class="secondary" id="check-btn" type="button">Check for Updates</button>
        <button class="danger" id="stop-btn" type="button">Stop Running</button>
      </div>
      <div id="msg" role="status"></div>
    </div>
  </div>
  <script>
    const msg = document.getElementById('msg');
    document.getElementById('check-btn').onclick = async () => {
      msg.textContent = 'Checking release feed...';
      try {
        const res = await fetch('/api/update/check');
        const data = await res.json();
        msg.textContent = data.updateAvailable
          ? 'Update v' + data.latest.version + ' is available. Run "runledger update" to install.'
          : 'You are on the latest version (v' + data.currentVersion + ').';
      } catch {
        msg.textContent = 'Could not reach update feed right now.';
      }
    };
    document.getElementById('stop-btn').onclick = async () => {
      msg.textContent = 'Stopping Runledger background server...';
      try {
        await fetch('/api/control/stop', { method: 'POST', headers: { 'X-Runledger-Action': 'stop' } });
        msg.textContent = 'Runledger stopped. Run "runledger start" anytime to reopen.';
      } catch {
        msg.textContent = 'Server stopped.';
      }
    };
  </script>
</body>
</html>`;
}

function compareSemver(a, b) {
  const pa = String(a).replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = reqUrl.pathname;

  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, {
      app: 'runledger-daemon',
      version: APP_VERSION,
      storage: storageEngine,
      dataDir: DATA_DIR,
      pid: process.pid,
    });
  }

  if (pathname === '/api/store/projects' && req.method === 'GET') {
    try {
      return sendJson(res, 200, readStore());
    } catch (err) {
      return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Read error' });
    }
  }

  if (pathname === '/api/store/projects' && req.method === 'PUT') {
    try {
      const raw = await readRequestBody(req);
      const parsed = JSON.parse(raw);
      writeStore(parsed);
      return sendJson(res, 200, { ok: true, storage: storageEngine });
    } catch (err) {
      return sendJson(res, 400, { error: err instanceof Error ? err.message : 'Write error' });
    }
  }

  if (pathname === '/api/update/check' && req.method === 'GET') {
    if (!UPDATE_MANIFEST_URL) {
      return sendJson(res, 200, {
        currentVersion: APP_VERSION,
        updateAvailable: false,
        latest: null,
      });
    }
    try {
      const response = await fetch(UPDATE_MANIFEST_URL, { headers: { Accept: 'application/json' } });
      if (!response.ok) {
        return sendJson(res, 200, { currentVersion: APP_VERSION, updateAvailable: false, latest: null });
      }
      const latest = await response.json();
      const updateAvailable = latest?.version && compareSemver(latest.version, APP_VERSION) > 0;
      return sendJson(res, 200, { currentVersion: APP_VERSION, updateAvailable, latest });
    } catch {
      return sendJson(res, 200, { currentVersion: APP_VERSION, updateAvailable: false, latest: null });
    }
  }

  if (pathname === '/api/update/apply' && req.method === 'POST') {
    if (req.headers['x-runledger-action'] !== 'update') {
      return sendJson(res, 403, { error: 'Missing X-Runledger-Action header' });
    }
    const helper = path.join(APP_HOME, 'bin', 'runledger');
    if (fs.existsSync(helper)) {
      execFile(helper, ['update'], () => {
        // Detached update handles swap & restart without touching ~/.runledger/data
      });
      return sendJson(res, 202, { ok: true, message: 'Update started.' });
    }
    return sendJson(res, 501, { error: 'Install helper not found. Run scripts/install.sh first.' });
  }

  if (pathname === '/api/control/stop' && req.method === 'POST') {
    if (req.headers['x-runledger-action'] !== 'stop') {
      return sendJson(res, 403, { error: 'Missing X-Runledger-Action header' });
    }
    sendJson(res, 200, { ok: true, stopping: true });
    setTimeout(() => {
      server.close(() => process.exit(0));
    }, 150);
    return;
  }

  if (pathname === '/panel' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderPanelHtml());
    return;
  }

  // Static file server with SPA fallback (prevents path traversal)
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);
  if (!filePath.startsWith(DIST_DIR)) {
    return sendJson(res, 403, { error: 'Forbidden' });
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Runledger build not found. Run "npm run build" first.');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.html') {
    const html = fs.readFileSync(filePath, 'utf8');
    const marked = html.includes('</head>')
      ? html.replace('</head>', '<script>window.__RUNLEDGER_DAEMON__=true;</script></head>')
      : html;
    res.writeHead(200, { 'Content-Type': MIME['.html'] });
    res.end(marked);
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  process.stdout.write(`Runledger daemon listening on http://${HOST}:${PORT} (${storageEngine})\n`);
});
