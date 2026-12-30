/**
 * Soft Structuralism UI primitives implementing Double-Bezel (Doppelrand) architecture,
 * Button-in-Button trailing icon CTAs, eyebrow micro-badges, and GPU-only scroll reveals.
 */

import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

interface DoubleBezelCardProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  compact?: boolean;
}

export function DoubleBezelCard({
  children,
  className = '',
  innerClassName = '',
  compact = false,
}: DoubleBezelCardProps) {
  return (
    <div className={`${compact ? 'bezel-outer-sm' : 'bezel-outer'} ${className}`}>
      <div className={`${compact ? 'bezel-inner-sm' : 'bezel-inner'} h-full ${innerClassName}`}>
        {children}
      </div>
    </div>
  );
}

interface EyebrowBadgeProps {
  children: React.ReactNode;
  className?: string;
}

export function EyebrowBadge({ children, className = '' }: EyebrowBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-black/[0.04] px-3 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-[#525252] ring-1 ring-black/[0.05] ${className}`}
    >
      {children}
    </span>
  );
}

interface IslandButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary';
  icon?: React.ReactNode;
  hideIcon?: boolean;
}

export function IslandButton({
  variant = 'primary',
  icon,
  hideIcon = false,
  className = '',
  children,
  ...props
}: IslandButtonProps) {
  const isPrimary = variant === 'primary';
  return (
    <button
      {...props}
      className={`group inline-flex shrink-0 items-center justify-center gap-3 whitespace-nowrap rounded-full font-medium transition-all duration-500 ease-swift active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${
        isPrimary
          ? 'bg-black py-1.5 pl-5 pr-1.5 text-[14px] text-[#fafafa] hover:bg-[#171717]'
          : 'bg-white py-1.5 pl-5 pr-1.5 text-[14px] text-black ring-1 ring-black/10 hover:bg-[#f5f5f5]'
      } ${hideIcon ? 'px-5 py-2.5' : ''} ${className}`}
    >
      <span>{children}</span>
      {!hideIcon && (
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform duration-500 ease-swift group-hover:-translate-y-px group-hover:translate-x-0.5 group-hover:scale-105 ${
            isPrimary ? 'bg-white/15 text-white' : 'bg-black/[0.05] text-black'
          }`}
          aria-hidden="true"
        >
          {icon ?? <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />}
        </span>
      )}
    </button>
  );
}

interface RevealOnScrollProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}

/**
 * GPU-composited scroll entry reveal powered by IntersectionObserver (zero scroll listeners).
 */
export function RevealOnScroll({
  children,
  className = '',
  delayMs = 0,
}: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transform-gpu transition-all duration-700 ease-swift ${
        visible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  );
}
