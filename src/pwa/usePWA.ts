/**
 * React hook integrating install prompts, online/offline status,
 * and prompt-based service worker updates via `virtual:pwa-register/react`.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  computeConnectivityNotification,
  createPWANotification,
  detectIOSUserAgent,
  dismissNotification,
  readBannerDismissed,
  resolveInstallMode,
  shouldShowHeaderInstallButton,
  shouldShowInstallBanner,
  upsertNotification,
  writeBannerDismissed,
  type InstallMode,
  type PWANotification,
  type PWANotificationKind,
} from './state';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PWAController {
  installMode: InstallMode;
  showHeaderInstallButton: boolean;
  showInstallBanner: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isOnline: boolean;
  showIOSGuide: boolean;
  needRefresh: boolean;
  notifications: PWANotification[];
  triggerInstall: () => Promise<void>;
  dismissBanner: () => void;
  closeIOSGuide: () => void;
  applyPwaUpdate: () => Promise<void>;
  dismissNotificationById: (id: PWANotificationKind) => void;
  handleNotificationAction: (id: PWANotificationKind) => Promise<void>;
}

function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function usePWA(options?: { suppressUpdateNotification?: boolean }): PWAController {
  const suppressUpdateNotification = options?.suppressUpdateNotification ?? false;
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  });
  const [isIOS] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return detectIOSUserAgent(window.navigator.userAgent, window.navigator.maxTouchPoints);
  });
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() =>
    readBannerDismissed(getSafeLocalStorage())
  );
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [notifications, setNotifications] = useState<PWANotification[]>([]);

  const prevOnlineRef = useRef<boolean | null>(null);
  const timersRef = useRef<Partial<Record<PWANotificationKind, number>>>({});
  const notifiedInstallReadyRef = useRef(false);

  const pushNotification = useCallback((kind: PWANotificationKind) => {
    const notice = createPWANotification(kind);
    setNotifications((prev) => upsertNotification(prev, notice));

    const existingTimer = timersRef.current[kind];
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      delete timersRef.current[kind];
    }

    if (!notice.persistent) {
      const delayMs = kind === 'install-ready' ? 7000 : 4500;
      timersRef.current[kind] = window.setTimeout(() => {
        setNotifications((prev) => dismissNotification(prev, kind));
        delete timersRef.current[kind];
      }, delayMs);
    }
  }, []);

  const dismissNotificationById = useCallback((id: PWANotificationKind) => {
    const existingTimer = timersRef.current[id];
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      delete timersRef.current[id];
    }
    setNotifications((prev) => dismissNotification(prev, id));
  }, []);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError() {
      // Service worker registration may be blocked in restricted contexts; keep app working normally.
    },
  });

  useEffect(() => {
    if (offlineReady) {
      pushNotification('offline-ready');
      setOfflineReady(false);
    }
  }, [offlineReady, pushNotification, setOfflineReady]);

  useEffect(() => {
    if (needRefresh && !suppressUpdateNotification) {
      pushNotification('update-available');
    }
  }, [needRefresh, pushNotification, suppressUpdateNotification]);

  // Listen for browser install prompt & appinstalled confirmation
  useEffect(() => {
    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      if (!notifiedInstallReadyRef.current) {
        notifiedInstallReadyRef.current = true;
        pushNotification('install-ready');
      }
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIOSGuide(false);
      pushNotification('installed');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    standaloneQuery.addEventListener('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      standaloneQuery.removeEventListener('change', handleDisplayModeChange);
    };
  }, [pushNotification]);

  // Monitor online/offline transitions
  useEffect(() => {
    const emitConnectivity = (online: boolean) => {
      setIsOnline(online);
      const change = computeConnectivityNotification(prevOnlineRef.current, online);
      prevOnlineRef.current = online;
      if (change === 'offline') {
        pushNotification('offline');
      } else if (change === 'online') {
        pushNotification('online');
      }
    };

    emitConnectivity(navigator.onLine);

    const handleOnline = () => emitConnectivity(true);
    const handleOffline = () => emitConnectivity(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [pushNotification]);

  // Cleanup auto-dismiss timers on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of Object.values(timers)) {
        if (timer !== undefined) {
          window.clearTimeout(timer);
        }
      }
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (isInstalled) return;
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        dismissNotificationById('install-ready');
        pushNotification('installed');
      }
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  }, [deferredPrompt, dismissNotificationById, isInstalled, isIOS, pushNotification]);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    writeBannerDismissed(getSafeLocalStorage());
  }, []);

  const handleNotificationAction = useCallback(
    async (id: PWANotificationKind) => {
      if (id === 'install-ready') {
        dismissNotificationById('install-ready');
        await triggerInstall();
        return;
      }
      if (id === 'update-available') {
        dismissNotificationById('update-available');
        setNeedRefresh(false);
        await updateServiceWorker(true);
      }
    },
    [dismissNotificationById, setNeedRefresh, triggerInstall, updateServiceWorker]
  );

  const installMode = resolveInstallMode({
    isInstalled,
    hasDeferredPrompt: Boolean(deferredPrompt),
    isIOS,
  });

  const showHeaderInstallButton = shouldShowHeaderInstallButton({
    isInstalled,
    isInstallable: Boolean(deferredPrompt),
    isIOS,
  });

  const showInstallBanner = shouldShowInstallBanner({
    isInstalled,
    isInstallable: Boolean(deferredPrompt),
    isIOS,
    bannerDismissed,
  });

  const applyPwaUpdate = useCallback(async () => {
    dismissNotificationById('update-available');
    setNeedRefresh(false);
    await updateServiceWorker(true);
  }, [dismissNotificationById, setNeedRefresh, updateServiceWorker]);

  return {
    installMode,
    showHeaderInstallButton,
    showInstallBanner,
    isInstalled,
    isIOS,
    isOnline,
    showIOSGuide,
    needRefresh,
    notifications,
    triggerInstall,
    dismissBanner,
    closeIOSGuide: () => setShowIOSGuide(false),
    applyPwaUpdate,
    dismissNotificationById: (id) => {
      if (id === 'update-available') {
        setNeedRefresh(false);
      }
      dismissNotificationById(id);
    },
    handleNotificationAction,
  };
}
