/**
 * Unified one-click app updater hook covering:
 * 1) PWA Service Worker updates (Browser / Phone)
 * 2) Local `.sh` daemon `/api/update/check` & `/api/update/apply`
 * 3) GitHub Releases `version.json` check (graceful offline skip)
 * 4) Tauri v2 desktop updater hook (when running inside native Tauri shell)
 */

import { useCallback, useEffect, useState } from 'react';
import {
  APP_VERSION,
  DEFAULT_UPDATE_MANIFEST_URL,
  isNewerVersion,
  parseReleaseManifest,
  type ReleaseManifest,
} from './version';

export type UpdateSource = 'pwa' | 'daemon' | 'github' | 'tauri' | null;

export interface AppUpdateState {
  currentVersion: string;
  availableRelease: ReleaseManifest | null;
  source: UpdateSource;
  checking: boolean;
  applying: boolean;
  statusMessage: string | null;
  dismissedVersion: string | null;
  checkNow: (manual?: boolean) => Promise<void>;
  applyUpdateAndRestart: () => Promise<void>;
  dismissUpdate: () => void;
}

const DISMISSED_VERSION_KEY = 'runledger.updates.dismissedVersion.v1';

function readDismissedVersion(): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(DISMISSED_VERSION_KEY) : null;
  } catch {
    return null;
  }
}

function writeDismissedVersion(version: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DISMISSED_VERSION_KEY, version);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function useAppUpdater(params: {
  pwaUpdateReady: boolean;
  onApplyPwaUpdate: () => Promise<void>;
  onFlushPendingSaves?: () => Promise<void>;
}): AppUpdateState {
  const { pwaUpdateReady, onApplyPwaUpdate, onFlushPendingSaves } = params;
  const [availableRelease, setAvailableRelease] = useState<ReleaseManifest | null>(null);
  const [source, setSource] = useState<UpdateSource>(null);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(readDismissedVersion);

  // Sync PWA waiting service worker directly into the unified updater banner
  useEffect(() => {
    if (pwaUpdateReady) {
      setAvailableRelease((prev) =>
        prev ?? {
          version: 'new',
          notes: 'A fresh version of Runledger is downloaded and ready to launch.',
        }
      );
      setSource('pwa');
    }
  }, [pwaUpdateReady]);

  const checkNow = useCallback(async (manual = false) => {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
    setChecking(true);
    if (manual) setStatusMessage(null);

    try {
      // 1) Check local `.sh` daemon updater endpoint if served by the daemon
      if ((window as unknown as { __RUNLEDGER_DAEMON__?: boolean }).__RUNLEDGER_DAEMON__) {
        const daemonController = new AbortController();
        const daemonTimer = window.setTimeout(() => daemonController.abort(), 500);
        try {
          const daemonRes = await fetch('/api/update/check', {
            signal: daemonController.signal,
            headers: { Accept: 'application/json' },
          });
          window.clearTimeout(daemonTimer);
          if (daemonRes.ok) {
            const json = (await daemonRes.json()) as {
              updateAvailable?: boolean;
              latest?: unknown;
            };
            const parsed = parseReleaseManifest(json.latest);
            if (json.updateAvailable && parsed) {
              setAvailableRelease(parsed);
              setSource('daemon');
              if (manual) setStatusMessage(`Update v${parsed.version} is ready to install.`);
              return;
            }
            if (manual) setStatusMessage(`You are on the latest version (v${APP_VERSION}).`);
            return;
          }
        } catch {
          window.clearTimeout(daemonTimer);
        }
      }

      // 2) Only perform external GitHub Releases check when explicitly requested or configured
      if (!manual && !import.meta.env?.VITE_UPDATE_MANIFEST_URL) {
        return;
      }

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3500);
      try {
        const res = await fetch(DEFAULT_UPDATE_MANIFEST_URL, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        window.clearTimeout(timer);
        if (!res.ok) {
          if (manual) {
            setStatusMessage(`Running v${APP_VERSION}. Could not reach update feed right now.`);
          }
          return;
        }
        const raw: unknown = await res.json();
        const manifest = parseReleaseManifest(raw);
        if (manifest && isNewerVersion(APP_VERSION, manifest.version)) {
          setAvailableRelease(manifest);
          setSource('github');
          setStatusMessage(`Update v${manifest.version} is available.`);
        } else if (manual) {
          setStatusMessage(`You are up to date (v${APP_VERSION}).`);
        }
      } catch {
        window.clearTimeout(timer);
        if (manual) {
          setStatusMessage(`You are on v${APP_VERSION}. Offline or release feed unreachable.`);
        }
      }
    } finally {
      setChecking(false);
    }
  }, []);

  const applyUpdateAndRestart = useCallback(async () => {
    setApplying(true);
    try {
      if (onFlushPendingSaves) {
        await onFlushPendingSaves();
      }
      if (source === 'pwa') {
        await onApplyPwaUpdate();
        return;
      }
      if (source === 'daemon') {
        const res = await fetch('/api/update/apply', {
          method: 'POST',
          headers: { 'X-Runledger-Action': 'update' },
        });
        if (!res.ok) {
          throw new Error('Local update could not complete.');
        }
        setStatusMessage('Restarting with the new version...');
        window.setTimeout(() => {
          window.location.reload();
        }, 1800);
        return;
      }
      if (availableRelease?.url) {
        window.open(availableRelease.url, '_blank', 'noopener,noreferrer');
      }
      window.location.reload();
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Update could not complete. Your data is safe.'
      );
      setApplying(false);
    }
  }, [availableRelease, onApplyPwaUpdate, onFlushPendingSaves, source]);

  const dismissUpdate = useCallback(() => {
    if (availableRelease) {
      setDismissedVersion(availableRelease.version);
      writeDismissedVersion(availableRelease.version);
    }
  }, [availableRelease]);

  const visibleRelease =
    availableRelease && availableRelease.version !== dismissedVersion ? availableRelease : null;

  return {
    currentVersion: APP_VERSION,
    availableRelease: visibleRelease,
    source,
    checking,
    applying,
    statusMessage,
    dismissedVersion,
    checkNow,
    applyUpdateAndRestart,
    dismissUpdate,
  };
}
