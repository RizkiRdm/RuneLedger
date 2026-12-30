/**
 * Soft Structuralism Double-Bezel playback control bar for live Anime.js simulation replays.
 * Supports 0.5x / 1x / 2x / 4x speed, Pause/Resume, and always-reachable Skip to Results.
 */

import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, FastForward, Pause, Play } from 'lucide-react';
import type { PlaybackFrame, PlaybackSpeed } from '../engine/playback';

interface SimulationPlaybackBarProps {
  frame: PlaybackFrame;
  totalFrames: number;
  isPaused: boolean;
  speed: PlaybackSpeed;
  scenarioName: string;
  onTogglePause: () => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onSkip: () => void;
}

const SPEED_OPTIONS: PlaybackSpeed[] = [0.5, 1, 2, 4];

export function SimulationPlaybackBar({
  frame,
  totalFrames,
  isPaused,
  speed,
  scenarioName,
  onTogglePause,
  onChangeSpeed,
  onSkip,
}: SimulationPlaybackBarProps) {
  const prefersReduced = useReducedMotion();
  const pct = totalFrames > 1 ? Math.min(100, (frame.index / (totalFrames - 1)) * 100) : 100;
  const hasViolations = frame.counters.violations > 0;

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
      role="region"
      aria-label="Live simulation playback"
      className="bezel-outer-sm"
    >
      <div
        className={`bezel-inner-sm p-4 ${
          hasViolations ? 'ring-1 ring-[#fecaca]' : ''
        }`}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#737373]">
              <span className="font-semibold text-black">{scenarioName}</span>
              <span aria-hidden="true">·</span>
              <span className={hasViolations ? 'font-semibold text-[#dc2626]' : 'font-medium text-[#0284c7]'}>
                {frame.phaseLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Hour {frame.timestampHours.toFixed(1)}</span>
            </div>
            <p className="mt-0.5 truncate text-[13px] text-[#171717]">{frame.summary}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Playback speed"
              className="inline-flex h-10 items-center rounded-full bg-[#f5f5f5] p-1 sm:h-8"
            >
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onChangeSpeed(opt)}
                  className={`h-8 rounded-full px-2.5 font-mono text-[12px] font-medium transition-colors ease-swift sm:h-6 ${
                    speed === opt
                      ? 'bg-white text-black shadow-xs'
                      : 'text-[#737373] hover:text-black'
                  }`}
                >
                  {opt}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#f5f5f5] px-4 text-[12px] font-medium text-[#171717] transition-colors ease-swift hover:bg-[#eaeaea] sm:h-8"
            >
              {isPaused ? (
                <>
                  <Play className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  Resume
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  Pause
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onSkip}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-black px-4 text-[12px] font-medium text-[#fafafa] transition-transform duration-300 ease-swift hover:opacity-90 active:scale-[0.98] sm:h-8"
            >
              <FastForward className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Skip to Results
            </button>
          </div>
        </div>

        {/* GPU scaleX progress bar */}
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#f5f5f5]">
          <motion.div
            className={`h-full w-full origin-left rounded-full ${
              hasViolations ? 'bg-[#dc2626]' : 'bg-[#0284c7]'
            }`}
            animate={{ scaleX: pct / 100 }}
            transition={{ duration: prefersReduced ? 0 : 0.16, ease: [0.32, 0.72, 0, 1] }}
          />
        </div>

        {/* Live plain-English counters */}
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-[#737373] tabular-nums">
          <span>
            Completed: <strong className="font-semibold text-black">{frame.counters.fulfilled}</strong>
          </span>
          <span>
            Out of stock: <strong className="font-semibold text-black">{frame.counters.rejected}</strong>
          </span>
          <span>
            Payment failed:{' '}
            <strong className="font-semibold text-black">{frame.counters.paymentFailed}</strong>
          </span>
          <span>
            Stock left:{' '}
            <strong
              className={`font-semibold ${
                frame.counters.inventoryRemaining < 0 ? 'text-[#dc2626]' : 'text-black'
              }`}
            >
              {frame.counters.inventoryRemaining}
            </strong>
          </span>
          {hasViolations && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#dc2626]">
              <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              {frame.counters.violations} rule break{frame.counters.violations === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
