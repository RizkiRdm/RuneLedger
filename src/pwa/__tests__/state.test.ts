import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeConnectivityNotification,
  createPWANotification,
  detectIOSUserAgent,
  dismissNotification,
  PWA_BANNER_DISMISSED_KEY,
  readBannerDismissed,
  resolveInstallMode,
  shouldShowHeaderInstallButton,
  shouldShowInstallBanner,
  upsertNotification,
  writeBannerDismissed,
  type StorageLike,
} from '../state';

test('resolveInstallMode prioritizes installed, then native, then ios, then unavailable', () => {
  assert.equal(
    resolveInstallMode({ isInstalled: true, hasDeferredPrompt: true, isIOS: true }),
    'installed'
  );
  assert.equal(
    resolveInstallMode({ isInstalled: false, hasDeferredPrompt: true, isIOS: false }),
    'native'
  );
  assert.equal(
    resolveInstallMode({ isInstalled: false, hasDeferredPrompt: false, isIOS: true }),
    'ios'
  );
  assert.equal(
    resolveInstallMode({ isInstalled: false, hasDeferredPrompt: false, isIOS: false }),
    'unavailable'
  );
});

test('header install button and banner respect installed and dismissed state', () => {
  assert.equal(
    shouldShowHeaderInstallButton({ isInstalled: true, isInstallable: true, isIOS: false }),
    false
  );
  assert.equal(
    shouldShowHeaderInstallButton({ isInstalled: false, isInstallable: true, isIOS: false }),
    true
  );
  assert.equal(
    shouldShowInstallBanner({
      isInstalled: false,
      isInstallable: true,
      isIOS: false,
      bannerDismissed: true,
    }),
    false
  );
  assert.equal(
    shouldShowInstallBanner({
      isInstalled: false,
      isInstallable: false,
      isIOS: true,
      bannerDismissed: false,
    }),
    true
  );
});

test('detectIOSUserAgent handles iPhone, iPad, and iPadOS desktop mode', () => {
  assert.equal(detectIOSUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), true);
  assert.equal(detectIOSUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 5), true);
  assert.equal(detectIOSUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 0), false);
  assert.equal(detectIOSUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), false);
});

test('computeConnectivityNotification avoids noisy initial online alert', () => {
  assert.equal(computeConnectivityNotification(null, true), null);
  assert.equal(computeConnectivityNotification(null, false), 'offline');
  assert.equal(computeConnectivityNotification(true, false), 'offline');
  assert.equal(computeConnectivityNotification(false, true), 'online');
  assert.equal(computeConnectivityNotification(true, true), null);
});

test('notification queue deduplicates and replaces mutually exclusive alerts', () => {
  let list = upsertNotification([], createPWANotification('offline'));
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'offline');
  assert.equal(list[0].persistent, true);

  list = upsertNotification(list, createPWANotification('online'));
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'online');

  list = upsertNotification(list, createPWANotification('install-ready'));
  list = upsertNotification(list, createPWANotification('installed'));
  assert.equal(list.some((n) => n.id === 'install-ready'), false);
  assert.equal(list.some((n) => n.id === 'installed'), true);

  list = upsertNotification(list, createPWANotification('update-available'));
  assert.equal(
    list.find((n) => n.id === 'update-available')?.actionLabel,
    'Refresh'
  );

  list = dismissNotification(list, 'online');
  assert.equal(list.some((n) => n.id === 'online'), false);
});

test('banner dismissal storage helpers persist and fail safely', () => {
  const data = new Map<string, string>();
  const mockStorage: StorageLike = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
  assert.equal(readBannerDismissed(mockStorage), false);
  assert.equal(writeBannerDismissed(mockStorage), true);
  assert.equal(data.get(PWA_BANNER_DISMISSED_KEY), 'true');
  assert.equal(readBannerDismissed(mockStorage), true);

  const brokenStorage: StorageLike = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(readBannerDismissed(brokenStorage), false);
  assert.equal(writeBannerDismissed(brokenStorage), false);
  assert.equal(readBannerDismissed(null), false);
});
