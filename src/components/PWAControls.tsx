/**
 * DESIGN.md monochrome PWA controls:
 * - Header Install button (hides automatically when already installed)
 * - Subtle dismissible install banner rendered in normal document flow below header
 * - Client notification stack (install ready/installed, offline/online, update available)
 * - iOS Safari "Add to Home Screen" instruction modal
 */

import {
  CheckCircle2,
  Download,
  RefreshCw,
  Share,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { PWANotification, PWANotificationKind } from '../pwa/state';

interface PWAInstallButtonProps {
  visible: boolean;
  isIOS: boolean;
  onClick: () => void;
  variant?: 'landing' | 'workspace';
}

export function PWAInstallButton({
  visible,
  isIOS,
  onClick,
  variant = 'landing',
}: PWAInstallButtonProps) {
  if (!visible) return null;

  const label = isIOS ? 'Add to Home' : 'Install';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={isIOS ? 'Install Runledger on iPhone or iPad' : 'Install Runledger app'}
      className={
        variant === 'landing'
          ? 'inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[#e5e5e5] bg-white px-3 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#737373] sm:h-[35px]'
          : 'inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[#e5e5e5] bg-white px-2.5 text-[13px] font-medium text-[#171717] transition-colors hover:bg-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#737373] sm:h-8'
      }
    >
      <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

interface PWAInstallBannerProps {
  visible: boolean;
  isIOS: boolean;
  onInstall: () => void;
  onDismiss: () => void;
}

export function PWAInstallBanner({
  visible,
  isIOS,
  onInstall,
  onDismiss,
}: PWAInstallBannerProps) {
  if (!visible) return null;

  return (
    <section
      aria-label="Install app"
      className="border-b border-[#e5e5e5] bg-[#f5f5f5]"
    >
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <Download
            className="mt-0.5 h-4 w-4 shrink-0 text-[#171717] sm:mt-0"
            aria-hidden="true"
          />
          <p className="text-[13px] leading-[19px] text-[#171717]">
            <strong className="font-medium text-black">
              {isIOS ? 'Add Runledger to your Home Screen.' : 'Install Runledger on this device.'}
            </strong>{' '}
            <span className="text-[#737373]">
              Open it in its own window and keep working offline with your local projects.
            </span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
          <button
            type="button"
            onClick={onInstall}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] bg-black px-3.5 text-[13px] font-medium text-[#fafafa] transition-opacity hover:opacity-85 sm:h-8"
          >
            {isIOS ? 'How to add' : 'Install app'}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss install banner"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] text-[#737373] transition-colors hover:bg-[#e5e5e5] hover:text-black sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}

interface PWANotificationCenterProps {
  notifications: PWANotification[];
  onAction: (id: PWANotificationKind) => void;
  onDismiss: (id: PWANotificationKind) => void;
  offsetBottom?: boolean;
}

function NotificationIcon({ id }: { id: PWANotificationKind }) {
  switch (id) {
    case 'offline':
      return <WifiOff className="h-4 w-4 shrink-0 text-[#92400e]" aria-hidden="true" />;
    case 'online':
      return <Wifi className="h-4 w-4 shrink-0 text-[#166534]" aria-hidden="true" />;
    case 'installed':
    case 'offline-ready':
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-[#166534]" aria-hidden="true" />;
    case 'update-available':
      return <RefreshCw className="h-4 w-4 shrink-0 text-black" aria-hidden="true" />;
    case 'install-ready':
      return <Download className="h-4 w-4 shrink-0 text-black" aria-hidden="true" />;
  }
}

export function PWANotificationCenter({
  notifications,
  onAction,
  onDismiss,
  offsetBottom = false,
}: PWANotificationCenterProps) {
  if (notifications.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed left-4 right-4 z-50 flex flex-col gap-2 sm:left-auto sm:right-5 sm:w-[360px] ${
        offsetBottom
          ? 'bottom-[calc(max(1rem,env(safe-area-inset-bottom))+3.5rem)]'
          : 'bottom-[max(1rem,env(safe-area-inset-bottom))]'
      }`}
    >
      {notifications.map((notice) => {
        const toneClasses =
          notice.tone === 'warning'
            ? 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]'
            : notice.tone === 'success'
              ? 'border-[#bbf7d0] bg-[#f0fdf4] text-[#14532d]'
              : 'border-[#e5e5e5] bg-white text-black';

        const descClasses =
          notice.tone === 'warning'
            ? 'text-[#92400e]'
            : notice.tone === 'success'
              ? 'text-[#166534]'
              : 'text-[#737373]';

        return (
          <div
            key={notice.id}
            role={notice.tone === 'warning' ? 'alert' : 'status'}
            className={`pointer-events-auto rounded-[10px] border p-3.5 shadow-md ${toneClasses}`}
          >
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5">
                <NotificationIcon id={notice.id} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium leading-[18px]">
                  {notice.title}
                </p>
                <p className={`mt-0.5 text-[12px] leading-[17px] ${descClasses}`}>
                  {notice.description}
                </p>
                {notice.actionLabel && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onAction(notice.id)}
                      className="inline-flex h-9 items-center justify-center rounded-[8px] bg-black px-3 text-[12px] font-medium text-[#fafafa] transition-opacity hover:opacity-85 sm:h-7"
                    >
                      {notice.actionLabel}
                    </button>
                    {notice.dismissLabel && (
                      <button
                        type="button"
                        onClick={() => onDismiss(notice.id)}
                        className="inline-flex h-9 items-center justify-center rounded-[8px] border border-[#e5e5e5] bg-white px-3 text-[12px] font-medium text-[#171717] hover:bg-[#f5f5f5] sm:h-7"
                      >
                        {notice.dismissLabel}
                      </button>
                    )}
                  </div>
                )}
              </div>
              {notice.dismissLabel && !notice.actionLabel && (
                <button
                  type="button"
                  onClick={() => onDismiss(notice.id)}
                  aria-label={`Dismiss ${notice.title}`}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-[#737373] transition-colors hover:bg-black/5 hover:text-black sm:h-7 sm:w-7"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface IOSInstallGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function IOSInstallGuideModal({
  open,
  onClose,
}: IOSInstallGuideModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-install-title"
    >
      <div className="w-full rounded-t-[16px] border border-[#e5e5e5] bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-xl sm:max-w-[420px] sm:rounded-[14px]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="ios-install-title"
              className="text-[18px] font-semibold tracking-tight text-black"
            >
              Add Runledger to Home Screen
            </h2>
            <p className="mt-1 text-[13px] leading-[19px] text-[#737373]">
              Install Runledger on your iPhone or iPad to open it full screen and use it offline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] text-[#737373] hover:bg-[#f5f5f5] hover:text-black sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ol className="mt-5 space-y-3 text-[14px] leading-[20px] text-[#171717]">
          <li className="flex items-start gap-3">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f5f5f5] text-[12px] font-medium text-black tabular-nums">
              1
            </span>
            <span>
              Tap the{' '}
              <strong className="inline-flex items-center gap-1 font-medium text-black">
                Share <Share className="inline h-3.5 w-3.5" aria-hidden="true" />
              </strong>{' '}
              button in Safari.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f5f5f5] text-[12px] font-medium text-black tabular-nums">
              2
            </span>
            <span>
              Scroll down and choose{' '}
              <strong className="font-medium text-black">Add to Home Screen</strong>.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f5f5f5] text-[12px] font-medium text-black tabular-nums">
              3
            </span>
            <span>
              Tap <strong className="font-medium text-black">Add</strong> to place Runledger on your home screen.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-[8px] bg-black px-4 text-[14px] font-medium text-[#fafafa] transition-opacity hover:opacity-85 sm:h-9 sm:text-[13px]"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
