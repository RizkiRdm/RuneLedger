/**
 * End-to-end spotlight onboarding tour overlay powered by Motion.
 * Switches workspace tabs automatically, measures live element rectangles,
 * docks cleanly to the bottom on narrow mobile viewports, and supports keyboard navigation.
 */

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import type { OnboardingTourStep, TourTabTarget } from '../onboarding/tourSteps';

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface OnboardingTourProps {
  isOpen: boolean;
  steps: OnboardingTourStep[];
  stepIndex: number;
  onStepChange: (nextIndex: number) => void;
  onSelectTab: (tab: TourTabTarget) => void;
  onComplete: () => void;
}

export function OnboardingTour({
  isOpen,
  steps,
  stepIndex,
  onStepChange,
  onSelectTab,
  onComplete,
}: OnboardingTourProps) {
  const prefersReduced = useReducedMotion();
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const step = steps[stepIndex];

  useEffect(() => {
    if (!isOpen || !step) return;
    onSelectTab(step.tab);
  }, [isOpen, step, onSelectTab]);

  useEffect(() => {
    if (!isOpen || !step) return;

    let cancelled = false;
    let timerId: number | undefined;

    const measure = () => {
      if (cancelled) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ w: vw, h: vh });
      const el = document.querySelector(step.selector) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      // Only scroll if element sits substantially outside current viewport
      if (r.top < 72 || r.bottom > vh - 120) {
        el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
        timerId = window.setTimeout(() => {
          if (cancelled) return;
          const updated = el.getBoundingClientRect();
          setRect({
            top: Math.max(8, updated.top - 6),
            left: Math.max(8, updated.left - 6),
            width: Math.min(vw - 16, updated.width + 12),
            height: Math.min(vh - 16, updated.height + 12),
          });
        }, 280);
      } else {
        setRect({
          top: Math.max(8, r.top - 6),
          left: Math.max(8, r.left - 6),
          width: Math.min(vw - 16, r.width + 12),
          height: Math.min(vh - 16, r.height + 12),
        });
      }
    };

    // Wait briefly so tab content mounts cleanly before measuring
    const initTimer = window.setTimeout(measure, 90);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      if (timerId !== undefined) window.clearTimeout(timerId);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [isOpen, step, prefersReduced]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onComplete();
      } else if (e.key === 'ArrowRight') {
        if (stepIndex < steps.length - 1) onStepChange(stepIndex + 1);
        else onComplete();
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        onStepChange(stepIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, stepIndex, steps.length, onStepChange, onComplete]);

  if (!isOpen || !step) return null;

  const isMobile = viewport.w < 640;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  // Compute safe desktop card position adjacent to highlighted spotlight box
  const tooltipStyle: React.CSSProperties = {};
  if (!isMobile && rect) {
    const cardW = 356;
    const estimatedCardH = 196;
    const spaceBelow = viewport.h - (rect.top + rect.height);
    const spaceAbove = rect.top;
    const clampLeft = (x: number) => Math.max(16, Math.min(viewport.w - cardW - 16, x));

    if (step.placement === 'left' && rect.left > cardW + 24) {
      tooltipStyle.left = rect.left - cardW - 16;
      tooltipStyle.top = Math.max(76, Math.min(viewport.h - estimatedCardH - 16, rect.top));
    } else if (spaceBelow >= estimatedCardH + 20) {
      tooltipStyle.left = clampLeft(rect.left);
      tooltipStyle.top = rect.top + rect.height + 14;
    } else if (spaceAbove >= estimatedCardH + 20) {
      tooltipStyle.left = clampLeft(rect.left);
      tooltipStyle.top = Math.max(16, rect.top - estimatedCardH - 14);
    } else {
      tooltipStyle.left = clampLeft(viewport.w / 2 - cardW / 2);
      tooltipStyle.bottom = 24;
    }
  } else if (!isMobile) {
    tooltipStyle.left = Math.max(16, viewport.w / 2 - 178);
    tooltipStyle.bottom = 32;
  }

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50"
        role="dialog"
        aria-modal="true"
        aria-label={`Guided tour step ${stepIndex + 1} of ${steps.length}: ${step.title}`}
      >
        {/* Backdrop cutout around spotlight target */}
        {rect ? (
          <motion.div
            key="spotlight"
            initial={false}
            animate={{
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
            }}
            transition={{ duration: prefersReduced ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
            style={{
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.52)',
            }}
            className="pointer-events-none fixed rounded-[12px] ring-2 ring-white"
          />
        ) : (
          <div className="fixed inset-0 bg-black/50" />
        )}

        {/* Click outside closes nothing silently; explicit Skip button avoids accidental exit */}
        <motion.div
          key={step.id}
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0, y: 8 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          style={isMobile ? undefined : tooltipStyle}
          className={
            isMobile
              ? 'panel-shadow fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 rounded-[16px] bg-white p-5'
              : 'panel-shadow fixed w-[356px] rounded-[16px] bg-white p-5'
          }
        >
          <div className="flex items-start justify-between gap-3">
            <span className="text-[12px] font-medium text-[#737373] tabular-nums">
              Step {stepIndex + 1} of {steps.length}
            </span>
            <button
              type="button"
              onClick={onComplete}
              aria-label="Skip guided tour"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[#737373] hover:bg-[#f5f5f5] hover:text-black"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <h2 className="mt-1 text-[16px] font-semibold tracking-tight text-black">
            {step.title}
          </h2>
          <p className="mt-1.5 text-[13px] leading-5 text-[#525252]">{step.body}</p>

          <div className="mt-4 flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onComplete}
              className="text-[12px] font-medium text-[#737373] underline underline-offset-4 hover:text-black"
            >
              Skip tour
            </button>

            <div className="flex items-center gap-1.5">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => onStepChange(stepIndex - 1)}
                  className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-[#e5e5e5] bg-white px-2.5 text-[12px] font-medium text-[#171717] hover:bg-[#f5f5f5] sm:h-8"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={() => (isLast ? onComplete() : onStepChange(stepIndex + 1))}
                className="inline-flex h-9 items-center gap-1 rounded-[26px] bg-black px-3.5 text-[12px] font-medium text-[#fafafa] transition-opacity hover:opacity-85 sm:h-8"
              >
                {isLast ? 'Finish' : 'Next'}
                {!isLast && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
