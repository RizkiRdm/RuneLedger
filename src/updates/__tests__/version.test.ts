import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_VERSION,
  compareSemver,
  isNewerVersion,
  parseReleaseManifest,
  parseSemver,
} from '../version';

test('APP_VERSION matches Runledger v3.0.0', () => {
  assert.equal(APP_VERSION, '3.0.0');
});

test('parseSemver and compareSemver handle standard and prefixed versions', () => {
  assert.deepEqual(parseSemver('v3.1.2'), { major: 3, minor: 1, patch: 2 });
  assert.equal(parseSemver('invalid'), null);
  assert.equal(compareSemver('3.0.0', '3.0.0'), 0);
  assert.equal(compareSemver('3.1.0', '3.0.9') > 0, true);
  assert.equal(compareSemver('2.9.9', '3.0.0') < 0, true);
});

test('isNewerVersion detects available upgrades cleanly', () => {
  assert.equal(isNewerVersion('3.0.0', '3.0.1'), true);
  assert.equal(isNewerVersion('3.0.0', '3.0.0'), false);
  assert.equal(isNewerVersion('3.1.0', '3.0.9'), false);
});

test('parseReleaseManifest validates payload strictly', () => {
  assert.equal(parseReleaseManifest(null), null);
  assert.equal(parseReleaseManifest({ version: 'not-semver' }), null);
  const parsed = parseReleaseManifest({
    version: 'v3.2.0',
    notes: 'Faster playback',
    publishedAt: '2026-12-30T00:00:00Z',
    url: 'https://github.com/example/runledger/releases/tag/v3.2.0',
  });
  assert.ok(parsed);
  assert.equal(parsed.version, '3.2.0');
  assert.equal(parsed.notes, 'Faster playback');
});
