import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_VERSION,
  buildDesktopDownloadLinks,
  compareSemver,
  isConfiguredRepo,
  isNewerVersion,
  parseReleaseManifest,
  parseSemver,
} from '../version';

test('APP_VERSION matches Runledger v3.1.0', () => {
  assert.equal(APP_VERSION, '3.1.0');
});

test('parseSemver and compareSemver handle standard and prefixed versions', () => {
  assert.deepEqual(parseSemver('v3.1.2'), { major: 3, minor: 1, patch: 2 });
  assert.equal(parseSemver('invalid'), null);
  assert.equal(compareSemver('3.1.0', '3.1.0'), 0);
  assert.equal(compareSemver('3.2.0', '3.1.9') > 0, true);
  assert.equal(compareSemver('2.9.9', '3.1.0') < 0, true);
});

test('isNewerVersion detects available upgrades cleanly', () => {
  assert.equal(isNewerVersion('3.1.0', '3.1.1'), true);
  assert.equal(isNewerVersion('3.1.0', '3.1.0'), false);
  assert.equal(isNewerVersion('3.2.0', '3.1.9'), false);
});

test('isConfiguredRepo rejects placeholder OWNER/REPO slug', () => {
  assert.equal(isConfiguredRepo('OWNER/REPO'), false);
  assert.equal(isConfiguredRepo(''), false);
  assert.equal(isConfiguredRepo('invalid-no-slash'), false);
  assert.equal(isConfiguredRepo('acme/runledger'), true);
});

test('buildDesktopDownloadLinks creates .exe, .deb, and daemon URLs', () => {
  const links = buildDesktopDownloadLinks('acme/runledger', 'v3.1.0');
  assert.equal(
    links.windowsExeUrl,
    'https://github.com/acme/runledger/releases/download/v3.1.0/Runledger_3.1.0_x64-setup.exe'
  );
  assert.equal(
    links.linuxDebUrl,
    'https://github.com/acme/runledger/releases/download/v3.1.0/Runledger_3.1.0_amd64.deb'
  );
  assert.equal(
    links.daemonArchiveUrl,
    'https://github.com/acme/runledger/releases/download/v3.1.0/runledger-daemon-v3.1.0.tar.gz'
  );
});

test('parseReleaseManifest validates payload and supports Tauri platforms map', () => {
  assert.equal(parseReleaseManifest(null), null);
  assert.equal(parseReleaseManifest({ version: 'not-semver' }), null);

  const parsed = parseReleaseManifest({
    version: 'v3.2.0',
    notes: 'Faster playback',
    publishedAt: '2026-12-30T00:00:00Z',
    url: 'https://github.com/example/runledger/releases/tag/v3.2.0',
    windowsExeUrl: 'https://github.com/example/runledger/releases/download/v3.2.0/Runledger_3.2.0_x64-setup.exe',
    linuxDebUrl: 'https://github.com/example/runledger/releases/download/v3.2.0/Runledger_3.2.0_amd64.deb',
  });
  assert.ok(parsed);
  assert.equal(parsed.version, '3.2.0');
  assert.equal(parsed.notes, 'Faster playback');
  assert.ok(parsed.windowsExeUrl?.endsWith('.exe'));
  assert.ok(parsed.linuxDebUrl?.endsWith('.deb'));

  const tauri = parseReleaseManifest({
    version: '3.3.0',
    pub_date: '2026-12-31T00:00:00Z',
    platforms: {
      'windows-x86_64': {
        url: 'https://github.com/example/runledger/releases/download/v3.3.0/setup.exe',
      },
      'linux-x86_64': {
        url: 'https://github.com/example/runledger/releases/download/v3.3.0/app.deb',
      },
      'darwin-x86_64': {
        url: 'javascript:alert(1)',
      },
    },
  });
  assert.ok(tauri);
  assert.equal(tauri.publishedAt, '2026-12-31T00:00:00Z');
  assert.ok(tauri.windowsExeUrl?.endsWith('setup.exe'));
  assert.ok(tauri.linuxDebUrl?.endsWith('app.deb'));

  // Reject unsafe non-https URLs
  const unsafe = parseReleaseManifest({
    version: '3.4.0',
    windowsExeUrl: 'http://evil.example/app.exe',
  });
  assert.ok(unsafe);
  assert.equal(unsafe.windowsExeUrl, undefined);
});
