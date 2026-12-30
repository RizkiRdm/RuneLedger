/**
 * Game-feel Anime.js v3 simulation token overlay.
 * Drives pooled physical order spheres along real React Flow connector curves via `anime.path()`,
 * adds elastic spawn pops, floating `+1 / $` margin ticks, amber payment-fail recoils,
 * and crimson violation shock rings with full cleanup & reduced-motion support.
 */

import { useEffect, useRef } from 'react';
import anime from 'animejs';
import type { CompiledJuiceFrame, TokenJourney } from '../engine/tokenJourneys';
import type { PlaybackSpeed } from '../engine/playback';

interface AnimeTokenOverlayProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  juiceFrame: CompiledJuiceFrame | null;
  speed: PlaybackSpeed;
  isPaused: boolean;
  isActive: boolean;
}

const POOL_SIZE = 16;

function getTokenColors(outcome: TokenJourney['outcome']): {
  bg: string;
  ring: string;
  text: string;
} {
  if (outcome === 'violation') {
    return { bg: '#dc2626', ring: 'rgba(220, 38, 38, 0.25)', text: '#ffffff' };
  }
  if (outcome === 'payment_failed') {
    return { bg: '#d97706', ring: 'rgba(217, 119, 6, 0.25)', text: '#ffffff' };
  }
  if (outcome === 'rejected') {
    return { bg: '#525252', ring: 'rgba(82, 82, 82, 0.2)', text: '#ffffff' };
  }
  return { bg: '#0284c7', ring: 'rgba(2, 132, 199, 0.22)', text: '#ffffff' };
}

export function AnimeTokenOverlay({
  containerRef,
  juiceFrame,
  speed,
  isPaused,
  isActive,
}: AnimeTokenOverlayProps) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const tokenRefs = useRef<Array<HTMLDivElement | null>>([]);
  const tickRefs = useRef<Array<HTMLDivElement | null>>([]);
  const cursorRef = useRef(0);
  const activeAnimsRef = useRef<anime.AnimeInstance[]>([]);

  // Cleanup all running Anime.js instances safely on unmount or stop
  useEffect(() => {
    if (!isActive) {
      for (const anim of activeAnimsRef.current) {
        anim.pause();
      }
      activeAnimsRef.current = [];
      for (const el of tokenRefs.current) {
        if (el) {
          el.style.opacity = '0';
          el.style.transform = 'translate3d(-9999px, -9999px, 0) scale(0)';
        }
      }
      for (const tick of tickRefs.current) {
        if (tick) {
          tick.style.opacity = '0';
        }
      }
    }
  }, [isActive]);

  // Honor Pause / Resume immediately across all in-flight Anime.js timelines
  useEffect(() => {
    for (const anim of activeAnimsRef.current) {
      if (isPaused) {
        anim.pause();
      } else if (!anim.completed) {
        anim.play();
      }
    }
  }, [isPaused]);

  useEffect(() => {
    if (!isActive || !juiceFrame || isPaused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const container = containerRef.current;
    const layer = layerRef.current;
    if (!container || !layer) return;

    const layerRect = layer.getBoundingClientRect();

    // Animate pooled physical order spheres riding rendered React Flow edge curves
    for (const token of juiceFrame.tokens) {
      const slot = cursorRef.current % POOL_SIZE;
      cursorRef.current += 1;
      const el = tokenRefs.current[slot];
      if (!el) continue;

      const palette = getTokenColors(token.outcome);
      el.style.backgroundColor = palette.bg;
      el.style.boxShadow = `0 0 0 5px ${palette.ring}, 0 6px 14px -4px rgba(0,0,0,0.22)`;
      el.style.color = palette.text;
      el.textContent = token.label;

      // Measure actual source & target React Flow nodes in viewport-relative layer coords
      const sourceNode = container.querySelector<HTMLElement>(
        `.react-flow__node[data-id="${CSS.escape(token.sourceId)}"]`
      );
      const targetNode = container.querySelector<HTMLElement>(
        `.react-flow__node[data-id="${CSS.escape(token.targetId)}"]`
      );

      if (!sourceNode || !targetNode) continue;

      const sRect = sourceNode.getBoundingClientRect();
      const tRect = targetNode.getBoundingClientRect();
      const startX = sRect.right - layerRect.left - 6;
      const startY = sRect.top + sRect.height / 2 - layerRect.top;
      const endX = tRect.left - layerRect.left + 6;
      const endY = tRect.top + tRect.height / 2 - layerRect.top;

      // Try anime.path() against the live SVG path if present; fall back to curved coordinates
      const edgeSvgPath = token.edgeId
        ? container.querySelector<SVGPathElement>(
            `path.react-flow__edge-path[id*="${CSS.escape(token.edgeId)}"]`
          )
        : null;

      const baseDuration = Math.max(220, Math.round(620 / speed));

      anime.remove(el);
      anime.set(el, {
        translateX: startX - 11,
        translateY: startY - 11,
        scale: 0,
        opacity: 0,
      });

      const tl = anime.timeline({
        autoplay: true,
        complete: () => {
          activeAnimsRef.current = activeAnimsRef.current.filter((a) => a !== tl);
        },
      });

      if (edgeSvgPath && typeof anime.path === 'function') {
        const pathFn = anime.path(edgeSvgPath);
        tl.add({
          targets: el,
          scale: [0, 1.25, 1],
          opacity: [0, 1],
          duration: Math.round(baseDuration * 0.24),
          easing: 'easeOutElastic(1, .6)',
        }).add(
          {
            targets: el,
            translateX: pathFn('x'),
            translateY: pathFn('y'),
            duration: baseDuration,
            easing: 'easeInOutCubic',
          },
          `-=${Math.round(baseDuration * 0.12)}`
        );
      } else {
        tl.add({
          targets: el,
          scale: [0, 1.25, 1],
          opacity: [0, 1],
          duration: Math.round(baseDuration * 0.22),
          easing: 'easeOutElastic(1, .6)',
        }).add(
          {
            targets: el,
            translateX: [startX - 11, endX - 11],
            translateY: [
              startY - 11,
              (startY + endY) / 2 - (token.outcome === 'rejected' ? -18 : 20),
              endY - 11,
            ],
            duration: baseDuration,
            easing: 'easeOutCubic',
          },
          `-=${Math.round(baseDuration * 0.1)}`
        );
      }

      if (token.outcome === 'rejected') {
        tl.add({
          targets: el,
          translateY: '+=28',
          scale: [1, 0.55],
          opacity: [1, 0],
          duration: Math.round(baseDuration * 0.38),
          easing: 'easeInQuad',
        });
      } else if (token.outcome === 'payment_failed') {
        tl.add({
          targets: el,
          translateX: ['-=8', '+=8', '-=4', '+=0'],
          scale: [1, 0.6],
          opacity: [1, 0],
          duration: Math.round(baseDuration * 0.42),
          easing: 'easeOutQuad',
        });
      } else if (token.isViolation) {
        tl.add({
          targets: el,
          scale: [1, 1.85, 0],
          opacity: [1, 0.85, 0],
          duration: Math.round(baseDuration * 0.55),
          easing: 'easeOutExpo',
        });
      } else {
        tl.add({
          targets: el,
          scale: [1, 1.2, 0],
          opacity: [1, 0.9, 0],
          duration: Math.round(baseDuration * 0.28),
          easing: 'easeOutQuad',
        });
      }

      activeAnimsRef.current.push(tl);
    }

    // Trigger node juice: floating "+$ / +1" ticks and damped shake on violations
    juiceFrame.nodePulses.forEach((pulse, idx) => {
      const nodeEl = container.querySelector<HTMLElement>(
        `.react-flow__node[data-id="${CSS.escape(pulse.componentId)}"]`
      );
      if (!nodeEl) return;

      if (pulse.kind === 'violation') {
        const shake = anime({
          targets: nodeEl.firstElementChild,
          translateX: [0, -7, 7, -5, 5, -2, 0],
          duration: 360,
          easing: 'easeOutQuad',
        });
        activeAnimsRef.current.push(shake);
      }

      if (pulse.tickText) {
        const tickEl = tickRefs.current[idx % tickRefs.current.length];
        if (!tickEl) return;
        const nRect = nodeEl.getBoundingClientRect();
        tickEl.textContent = pulse.tickText;
        tickEl.style.color =
          pulse.kind === 'violation'
            ? '#dc2626'
            : pulse.kind === 'payment_failed'
              ? '#b45309'
              : pulse.kind === 'rejected'
                ? '#525252'
                : '#0369a1';
        anime.remove(tickEl);
        anime.set(tickEl, {
          translateX: nRect.left + nRect.width / 2 - layerRect.left - 34,
          translateY: nRect.top - layerRect.top - 6,
          opacity: 0,
          scale: 0.85,
        });
        const tickAnim = anime({
          targets: tickEl,
          translateY: '-=28',
          opacity: [
            { value: 1, duration: 110 },
            { value: 0, duration: 360, delay: 220 },
          ],
          scale: [0.85, 1.05, 1],
          duration: Math.max(420, Math.round(780 / speed)),
          easing: 'easeOutCubic',
          complete: () => {
            activeAnimsRef.current = activeAnimsRef.current.filter((a) => a !== tickAnim);
          },
        });
        activeAnimsRef.current.push(tickAnim);
      }
    });
  }, [containerRef, isActive, isPaused, juiceFrame, speed]);

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
    >
      {Array.from({ length: POOL_SIZE }).map((_, idx) => (
        <div
          key={`pool-token-${idx}`}
          ref={(el) => {
            tokenRefs.current[idx] = el;
          }}
          style={{
            opacity: 0,
            transform: 'translate3d(-9999px, -9999px, 0) scale(0)',
            willChange: 'transform, opacity',
          }}
          className="absolute left-0 top-0 flex h-[22px] w-[22px] items-center justify-center rounded-full font-mono text-[10px] font-semibold leading-none"
        />
      ))}
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={`pool-tick-${idx}`}
          ref={(el) => {
            tickRefs.current[idx] = el;
          }}
          style={{
            opacity: 0,
            willChange: 'transform, opacity',
          }}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-white/95 px-2 py-0.5 font-mono text-[11px] font-semibold shadow-sm ring-1 ring-black/5"
        />
      ))}
    </div>
  );
}
