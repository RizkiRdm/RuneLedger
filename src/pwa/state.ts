/**
 * Pure, UI-independent PWA state rules and notification queue helpers.
 * Unit-tested directly via `node:test`.
 */

export const PWA_BANNER_DISMISSED_KEY = 'runledger.pwa.installBannerDismissed.v1';

export type InstallMode = 'installed' | 'native' | 'ios' | 'unavailable';

export type PWANotificationKind =
  | 'install-ready'
  | 'installed'
  | 'offline-ready'
  | 'offline'
  | 'online'
  | 'update-available';

export interface PWANotification {
  id: PWANotificationKind;
  tone: 'neutral' | 'warning' | 'success';
  title: string;
  description: string;
  persistent: boolean;
  actionLabel?: string;
  dismissLabel?: string;
}

export interface InstallVisibilityInput {
  isInstalled: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  bannerDismissed: boolean;
}

export function resolveInstallMode(params: {
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  isIOS: boolean;
}): InstallMode {
  if (params.isInstalled) return 'installed';
  if (params.hasDeferredPrompt) return 'native';
  if (params.isIOS) return 'ios';
  return 'unavailable';
}

export function shouldShowHeaderInstallButton(
  input: Omit<InstallVisibilityInput, 'bannerDismissed'>
): boolean {
  if (input.isInstalled) return false;
  return input.isInstallable || input.isIOS;
}

export function shouldShowInstallBanner(input: InstallVisibilityInput): boolean {
  if (input.isInstalled || input.bannerDismissed) return false;
  return input.isInstallable || input.isIOS;
}

export function detectIOSUserAgent(userAgent: string, maxTouchPoints = 0): boolean {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return true;
  // iPadOS 13+ desktop mode reports Macintosh with touch points
  return /macintosh/.test(ua) && maxTouchPoints > 1;
}

export function computeConnectivityNotification(
  prevOnline: boolean | null,
  nextOnline: boolean
): 'offline' | 'online' | null {
  if (!nextOnline) {
    return 'offline';
  }
  if (prevOnline === false && nextOnline) {
    return 'online';
  }
  return null;
}

export function upsertNotification(
  current: PWANotification[],
  next: PWANotification
): PWANotification[] {
  const withoutExisting = current.filter((item) => item.id !== next.id);
  // Keep offline & online mutually exclusive, and install-ready & installed mutually exclusive
  const filtered = withoutExisting.filter((item) => {
    if (next.id === 'online' && item.id === 'offline') return false;
    if (next.id === 'offline' && item.id === 'online') return false;
    if (next.id === 'installed' && item.id === 'install-ready') return false;
    return true;
  });
  return [...filtered, next].slice(-3);
}

export function dismissNotification(
  current: PWANotification[],
  id: PWANotificationKind
): PWANotification[] {
  return current.filter((item) => item.id !== id);
}

export function createPWANotification(kind: PWANotificationKind): PWANotification {
  switch (kind) {
    case 'install-ready':
      return {
        id: 'install-ready',
        tone: 'neutral',
        title: 'Runledger can be installed',
        description: 'Add it to your desktop or home screen for quick offline access.',
        persistent: false,
        actionLabel: 'Install',
        dismissLabel: 'Dismiss',
      };
    case 'installed':
      return {
        id: 'installed',
        tone: 'success',
        title: 'Runledger installed',
        description: 'Launch it anytime from your apps or home screen, even offline.',
        persistent: false,
        dismissLabel: 'Dismiss',
      };
    case 'offline-ready':
      return {
        id: 'offline-ready',
        tone: 'success',
        title: 'Ready for offline use',
        description: 'Runledger is saved on this device and works without internet.',
        persistent: false,
        dismissLabel: 'Dismiss',
      };
    case 'offline':
      return {
        id: 'offline',
        tone: 'warning',
        title: 'You are offline',
        description: 'Runledger keeps working normally using your local browser data.',
        persistent: true,
      };
    case 'online':
      return {
        id: 'online',
        tone: 'success',
        title: 'Back online',
        description: 'Your internet connection is restored.',
        persistent: false,
        dismissLabel: 'Dismiss',
      };
    case 'update-available':
      return {
        id: 'update-available',
        tone: 'neutral',
        title: 'New version available',
        description: 'Refresh when you are ready to load the latest version of Runledger.',
        persistent: true,
        actionLabel: 'Refresh',
        dismissLabel: 'Later',
      };
  }
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readBannerDismissed(storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(PWA_BANNER_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeBannerDismissed(storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PWA_BANNER_DISMISSED_KEY, 'true');
    return true;
  } catch {
    return false;
  }
}
