/**
 * Live simulation playback control bar powered by Motion.
 * Displays current simulated time, rolling counters, speed presets (1x / 2x / 4x),
 * Pause/Resume, and an always-reachable Skip to Results control.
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

const SPEED_OPTIONS: PlaybackSpeed[] = [1, 2, 4];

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
      initial={prefersReduced ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      role="region"
      aria-label="Live simulation playback"
      className={`rounded-[14px] border bg-white p-4 ${
        hasViolations ? 'border-[#fecaca]' : 'border-[#e5e5e5]'
      }`}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#737373]">
            <span className="font-medium text-black">{scenarioName}</span>
            <span aria-hidden="true">·</span>
            <span className={hasViolations ? 'font-medium text-[#dc2626]' : 'text-[#0284c7]'}>
              {frame.phaseLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">h{frame.timestampHours.toFixed(2)}</span>
          </div>
          <p className="mt-0.5 truncate text-[13px] text-[#171717]">{frame.summary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Playback speed"
            className="inline-flex h-8 items-center rounded-[8px] bg-[#f5f5f5] p-0.5"
          >
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => onChangeSpeed(opt)}
                className={`h-7 rounded-[6px] px-2.5 font-mono text-[12px] font-medium transition-colors ${
                  speed === opt ? 'bg-white text-black shadow-xs' : 'text-[#737373] hover:text-black'
                }`}
              >
                {opt}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onTogglePause}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#e5e5e5] bg-white px-3 text-[12px] font-medium text-[#171717] hover:bg-[#f5f5f5]"
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Resume
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onSkip}
            className="inline-flex h-8 items-center gap-1.5 rounded-[26px] bg-black px-3.5 text-[12px] font-medium text-[#fafafa] transition-opacity hover:opacity-85"
          >
            <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
            Skip to Results
          </button>
        </div>
      </div>

      {/* Progress track (compositor scaleX) */}
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#f5f5f5]">
        <motion.div
          className={`h-full w-full origin-left rounded-full ${
            hasViolations ? 'bg-[#dc2626]' : 'bg-[#0284c7]'
          }`}
          animate={{ scaleX: pct / 100 }}
          transition={{ duration: prefersReduced ? 0 : 0.14, ease: 'linear' }}
        />
      </div>

      {/* Rolling live counters */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-[#737373] tabular-nums">
        <span>
          Fulfilled: <strong className="font-semibold text-black">{frame.counters.fulfilled}</strong>
        </span>
        <span>
          Rejected: <strong className="font-semibold text-black">{frame.counters.rejected}</strong>
        </span>
        <span>
          Payment fail:{' '}
          <strong className="font-semibold text-black">{frame.counters.paymentFailed}</strong>
        </span>
        <span>
          Stock:{' '}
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
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            {frame.counters.violations} violation{frame.counters.violations === 1 ? '' : 's'}
          </span>
        )}
      </div>
    </motion.div>
  );
}
