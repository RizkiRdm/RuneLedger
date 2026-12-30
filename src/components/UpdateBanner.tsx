/**
 * Calm, ethical Double-Bezel update banner.
 * Offers equal clarity for "Update & Restart" and neutral "Later" (zero confirmshaming).
 */

import { RefreshCw } from 'lucide-react';
import type { ReleaseManifest } from '../updates/version';

interface UpdateBannerProps {
  release: ReleaseManifest | null;
  currentVersion: string;
  applying: boolean;
  onUpdate: () => void;
  onLater: () => void;
}

export function UpdateBanner({
  release,
  currentVersion,
  applying,
  onUpdate,
  onLater,
}: UpdateBannerProps) {
  if (!release) return null;

  const versionLabel = release.version === 'new' ? 'New version' : `v${release.version}`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto mb-5 max-w-[1440px] px-4 sm:px-6"
    >
      <div className="bezel-outer-sm">
        <div className="bezel-inner-sm flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f5f5f5] text-black">
              <RefreshCw
                className={`h-4 w-4 ${applying ? 'animate-spin' : ''}`}
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-black">
                Update ready: {versionLabel}
                <span className="ml-2 font-mono text-[12px] font-normal text-[#737373]">
                  (current v{currentVersion})
                </span>
              </div>
              <p className="mt-0.5 text-[13px] leading-5 text-[#525252]">
                {release.notes ?? 'Restart to switch to the latest version. All your saved projects stay untouched.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              disabled={applying}
              onClick={onLater}
              className="inline-flex h-11 items-center justify-center rounded-full px-4 text-[13px] font-medium text-[#525252] transition-colors ease-swift hover:bg-[#f5f5f5] hover:text-black disabled:opacity-50 sm:h-9"
            >
              Later
            </button>
            <button
              type="button"
              disabled={applying}
              onClick={onUpdate}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-black px-5 text-[13px] font-medium text-[#fafafa] transition-transform duration-300 ease-swift hover:opacity-90 active:scale-[0.98] disabled:opacity-60 sm:h-9"
            >
              {applying ? 'Updating...' : 'Update & Restart'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
