/**
 * Pure version-checking and release manifest helpers for one-click app updates.
 * Supports GitHub Releases (`latest.json` / `version.json`) and PWA updates.
 */

export const APP_VERSION = '3.0.0';

export const DEFAULT_UPDATE_MANIFEST_URL =
  import.meta.env?.VITE_UPDATE_MANIFEST_URL ??
  'https://github.com/runledger/runledger/releases/latest/download/version.json';

export interface ReleaseManifest {
  version: string;
  publishedAt?: string;
  notes?: string;
  url?: string;
}

export interface SemverParts {
  major: number;
  minor: number;
  patch: number;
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

export function parseReleaseManifest(input: unknown): ReleaseManifest | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return null;
  }
  const obj = input as Record<string, unknown>;
  const rawVersion = typeof obj.version === 'string' ? obj.version.trim() : '';
  if (!parseSemver(rawVersion)) {
    return null;
  }
  const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : undefined;
  const safeUrl =
    rawUrl && (rawUrl.startsWith('https://') || rawUrl.startsWith('http://127.0.0.1'))
      ? rawUrl
      : undefined;
  return {
    version: rawVersion.replace(/^v/i, ''),
    publishedAt: typeof obj.publishedAt === 'string' ? obj.publishedAt : undefined,
    notes: typeof obj.notes === 'string' ? obj.notes.trim().slice(0, 280) : undefined,
    url: safeUrl,
  };
}
