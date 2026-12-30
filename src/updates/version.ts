/**
 * Pure version-checking, GitHub release asset discovery, and one-line installer helpers.
 * Centralizes GITHUB_REPO so updating one config value updates Landing Page downloads,
 * auto-updates, and the zero-clone curl installer everywhere.
 */

export const APP_VERSION = '3.1.0';

/** Override via VITE_GITHUB_REPO (e.g. "your-username/runledger"). */
export const GITHUB_REPO = (
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GITHUB_REPO) ||
  'OWNER/REPO'
).trim();

export const ONE_LINE_INSTALL_CMD = `sh <(curl -fsSL https://raw.githubusercontent.com/${GITHUB_REPO}/main/scripts/install.sh)`;

export const GITHUB_RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;

export const DEFAULT_UPDATE_MANIFEST_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_UPDATE_MANIFEST_URL) ||
  `https://github.com/${GITHUB_REPO}/releases/latest/download/version.json`;

export const TAURI_LATEST_JSON_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/latest.json`;

export interface ReleaseManifest {
  version: string;
  publishedAt?: string;
  notes?: string;
  url?: string;
  windowsExeUrl?: string;
  linuxDebUrl?: string;
  daemonArchiveUrl?: string;
}

export interface SemverParts {
  major: number;
  minor: number;
  patch: number;
}

export function isConfiguredRepo(repo: string = GITHUB_REPO): boolean {
  return Boolean(repo && repo.includes('/') && repo !== 'OWNER/REPO');
}

export function parseSemver(raw: string): SemverParts | null {
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0];
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

/** Returns 1 if a > b, -1 if a < b, 0 if equal (or invalid). */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  return 0;
}

export function isNewerVersion(current: string, candidate: string): boolean {
  return compareSemver(candidate, current) === 1;
}

function safeHttpsUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://127.0.0.1')) {
    return trimmed;
  }
  return undefined;
}

/** Builds deterministic direct-download URLs for a given GitHub repo and version. */
export function buildDesktopDownloadLinks(repo: string = GITHUB_REPO, version: string = APP_VERSION): {
  windowsExeUrl: string;
  linuxDebUrl: string;
  daemonArchiveUrl: string;
  releasesUrl: string;
} {
  const cleanVer = version.replace(/^v/i, '');
  return {
    windowsExeUrl: `https://github.com/${repo}/releases/download/v${cleanVer}/Runledger_${cleanVer}_x64-setup.exe`,
    linuxDebUrl: `https://github.com/${repo}/releases/download/v${cleanVer}/Runledger_${cleanVer}_amd64.deb`,
    daemonArchiveUrl: `https://github.com/${repo}/releases/download/v${cleanVer}/runledger-daemon-v${cleanVer}.tar.gz`,
    releasesUrl: `https://github.com/${repo}/releases/latest`,
  };
}

/** Parses Runledger `version.json` OR Tauri v2 updater `latest.json` payload cleanly. */
export function parseReleaseManifest(input: unknown): ReleaseManifest | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return null;
  }
  const obj = input as Record<string, unknown>;
  const rawVersion = typeof obj.version === 'string' ? obj.version.trim() : '';
  if (!parseSemver(rawVersion)) {
    return null;
  }
  const version = rawVersion.replace(/^v/i, '');

  // Support optional direct URLs from version.json or Tauri's `platforms` map
  const platforms =
    typeof obj.platforms === 'object' && obj.platforms !== null
      ? (obj.platforms as Record<string, { url?: unknown }>)
      : undefined;

  return {
    version,
    publishedAt:
      typeof obj.publishedAt === 'string'
        ? obj.publishedAt
        : typeof obj.pub_date === 'string'
          ? obj.pub_date
          : undefined,
    notes: typeof obj.notes === 'string' ? obj.notes.trim().slice(0, 280) : undefined,
    url: safeHttpsUrl(obj.url),
    windowsExeUrl:
      safeHttpsUrl(obj.windowsExeUrl) ?? safeHttpsUrl(platforms?.['windows-x86_64']?.url),
    linuxDebUrl:
      safeHttpsUrl(obj.linuxDebUrl) ?? safeHttpsUrl(platforms?.['linux-x86_64']?.url),
    daemonArchiveUrl: safeHttpsUrl(obj.daemonArchiveUrl),
  };
}
