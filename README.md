# Runledger v3.0

**Stress-test your operations before spending a dollar.**

Runledger is a calm, local-first visual business simulation workbench for founders, operators, and product teams. Map how orders flow through your business, watch simulated orders travel step by step with **Anime.js v3**, catch impossible rule breaks early, and compare options side by side—with **zero accounts**, **zero cloud lock-in**, and **zero AI guesswork**.

> **Version note:** Product release is **Runledger v3.0**. The deterministic simulation engine stamp stays **`ENGINE_VERSION = 1.0.0`** so saved random seeds (like `42`) always reproduce the exact same outcomes. Runledger is a decision-support tool, not a guaranteed real-world forecast.

![Runledger v3.0 Soft Structuralism landing page featuring the Floating Glass Island navbar and live stock preview](docs/screenshots/01-landing-page.png)

---

## What's New in v3.0

- **Mobile Card Views (`< 768px`):** Order Log, Rule Breaks, and Compare tables switch automatically to tappable stacked cards with `44px` touch targets—zero cramped sideways scrolling on phones.
- **Guided 4-Step UX Flow:** `1. Build` → `2. Test` → `3. Results` → `4. Compare` with completion checkmarks, plain-English labels, one clear **Next step** CTA, collapsible **Advanced options**, and **Undo** toast on scenario deletion.
- **Game-Feel Simulation Playback (`animejs` v3):** Pooled order spheres glide along live React Flow SVG connectors (`anime.path()`), with elastic spawn pops, floating `+$ / +1` ticks, amber payment-fail recoils, crimson rule-break shakes, **`0.5x / 1x / 2x / 4x`** speed, Pause/Resume, and instant **Skip to Results**.
- **Soft Structuralism Visual Design:** White/silver surfaces, `Geist` + `JetBrains Mono`, Double-Bezel nested containers, Floating Glass Island navbar, morphing mobile drawer, and Button-in-Button trailing icon CTAs.
- **Hybrid Local Storage:** High-capacity **IndexedDB (`runledger-db`)** on Web/PWA (auto-migrating older `localStorage` data) plus **SQLite (`runledger.db`)** on Tauri v2 desktop and the local `.sh` background runner.
- **One-Click Update & Restart:** Calm **Update & Restart** / **Later** banner unifying PWA service workers, local daemon `/api/update/*`, and signed GitHub Releases manifests (`latest.json` / `version.json`).
- **Dual Local Desktop Packaging:** Full official **Tauri v2** scaffold (`src-tauri/`) with system tray hide-to-background **plus** POSIX **`.sh` background runner** and private `127.0.0.1` Control Panel (`/panel`).
- **Standalone Landing Page & Docusaurus v3 Docs:** Clean marketing front door separated from the workbench, paired with a standalone **Docusaurus v3** React/MDX docs site in `docs-site/`.

---

## Guided 4-Step Workflow

1. **1. Build** — Arrange **Demand**, **Inventory**, **Processor**, **Payment**, and **Ledger** steps on the snap-aligned React Flow canvas (or card list on mobile). Edit rules with plain-English dropdowns or safe Expression mode.
2. **2. Test** — Duplicate a scenario to test stock, demand waves (*steady*, *launch/flash-sale wave*, *front-loaded*, *burst*), speed, or payment fail rate. Random seeds, oversell guards, and safety limits sit tucked inside **Advanced options**.
3. **3. Results** — Review the plain-English takeaway, KPIs, hourly charts, **Rule Breaks** (with one-tap Jump to Trigger Event), and searchable **Order Log** (cards on mobile, table on desktop).
4. **4. Compare** — Pick Scenario A and Scenario B to read visual bar charts, assumption differences, and **Delta (B − A)** side by side.

Keyboard shortcuts: `Ctrl/Cmd + Enter` runs the active scenario; `Ctrl/Cmd + Z` undoes model edits.

---

## Install Runledger Locally

### Option 1 — Web & Mobile PWA (Instant)

Open Runledger in your browser and click **Install** (Chrome/Edge/Android) or **Add to Home Screen** (Safari on iOS). It works offline using **IndexedDB** and notifies you when a new build is ready.

### Option 2 — Local `.sh` Background Runner & Control Panel

Works on macOS, Linux, or WSL with Node.js 20+:

```bash
bash scripts/install.sh
runledger start     # run quietly in background on 127.0.0.1:4173
runledger panel     # open Control Panel (Open / Check Updates / Stop)
runledger open      # open Runledger workspace
runledger status    # check running PID and URL
runledger stop      # stop background server
runledger update    # apply update without touching ~/.runledger/data
```

### Option 3 — Native Desktop App (Tauri v2)

The complete **Tauri v2** scaffold lives in `src-tauri/` following the official [`v2.tauri.app`](https://v2.tauri.app/) docs:

- Hide-to-tray background mode (`TrayIconBuilder` + `api.prevent_close()`)
- SQLite storage (`tauri-plugin-sql` + `migrations/001_init.sql`)
- Signed GitHub Releases auto-updater & restart (`tauri-plugin-updater` + `tauri-plugin-process`)

> **Important note:** Cloud sandboxes cannot compile native OS installers (`.dmg`, `.msi`, `.AppImage`). Build locally with Rust installed:
> ```bash
> npx @tauri-apps/cli dev
> npx @tauri-apps/cli build
> ```
> Or push a tag (`git tag v3.0.0 && git push --tags`) to trigger `.github/workflows/release.yml`.

---

## Standalone Documentation Site (Docusaurus v3)

Full plain-English MDX guides live in `docs-site/`:

```bash
cd docs-site
npm install
npm start
```

---

## Privacy, Storage & Backups

- **Web / PWA:** Stored privately in browser **IndexedDB** (`runledger-db`). Legacy `localStorage` projects migrate automatically on first v3.0 launch.
- **`.sh` Runner:** Stored in `~/.runledger/data/runledger.db` (SQLite via Node's `node:sqlite`, with atomic JSON fallback).
- **Tauri v2 Desktop:** Stored in local `sqlite:runledger.db`.
- **Portable Backups:** Use **Import / Export** anytime to save versioned `.runledger.json` backups or CSV order logs.
