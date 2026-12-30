/**
 * Pure plain-English Order Log label & tone mapper.
 * Eliminates raw internal outcome tags (such as "ok") across desktop tables and mobile cards.
 */

import type { EventOutcome, SimulationEventType } from '../domain/types';

export type OrderLogTone = 'neutral' | 'sky' | 'emerald' | 'amber' | 'crimson';

export interface OrderLogBadge {
  label: string;
  tone: OrderLogTone;
  filterKey:
    | 'fulfilled'
    | 'rejected'
    | 'payment_failed'
    | 'deferred'
    | 'retried'
    | 'restock'
    | 'refunded'
    | 'violation'
    | 'activity';
}

export function getOrderLogBadge(
  eventType: SimulationEventType,
  outcome: EventOutcome
): OrderLogBadge {
  if (outcome === 'violation') {
    return { label: 'Rule break', tone: 'crimson', filterKey: 'violation' };
  }
  if (outcome === 'error') {
    return { label: 'Error', tone: 'crimson', filterKey: 'violation' };
  }
  if (outcome === 'payment_failed') {
    return { label: 'Payment failed', tone: 'amber', filterKey: 'payment_failed' };
  }
  if (outcome === 'rejected') {
    return { label: 'Out of stock', tone: 'neutral', filterKey: 'rejected' };
  }
  if (outcome === 'deferred') {
    return { label: 'Delayed', tone: 'amber', filterKey: 'deferred' };
  }
  if (outcome === 'fulfilled') {
    return { label: 'Completed', tone: 'sky', filterKey: 'fulfilled' };
  }

  switch (eventType) {
    case 'ORDER_ARRIVED':
      return { label: 'Arrived', tone: 'neutral', filterKey: 'activity' };
    case 'ORDER_PROCESS_START':
      return { label: 'Started', tone: 'neutral', filterKey: 'activity' };
    case 'ORDER_PROCESS_COMPLETE':
      return { label: 'Finished', tone: 'sky', filterKey: 'fulfilled' };
    case 'PAYMENT_EVALUATED':
      return { label: 'Paid', tone: 'emerald', filterKey: 'activity' };
    case 'PAYMENT_RETRY_SCHEDULED':
      return { label: 'Retry queued', tone: 'amber', filterKey: 'retried' };
    case 'RESTOCK_ORDERED':
      return { label: 'Restock ordered', tone: 'amber', filterKey: 'restock' };
    case 'INVENTORY_RESTOCKED':
      return { label: 'Restock arrived', tone: 'emerald', filterKey: 'restock' };
    case 'ORDER_REFUNDED':
      return { label: 'Refunded', tone: 'crimson', filterKey: 'refunded' };
    case 'HOUR_CLOSED':
      return { label: 'Hour closed', tone: 'neutral', filterKey: 'activity' };
    case 'RULE_EVALUATED':
      return { label: 'Rule checked', tone: 'neutral', filterKey: 'activity' };
    case 'INVENTORY_UPDATED':
      return { label: 'Stock updated', tone: 'sky', filterKey: 'fulfilled' };
    default:
      return { label: 'Updated', tone: 'neutral', filterKey: 'activity' };
  }
}

export function getToneClasses(tone: OrderLogTone): string {
  switch (tone) {
    case 'crimson':
      return 'bg-[#fef2f2] text-[#991b1b] ring-[#fecaca]';
    case 'amber':
      return 'bg-[#fffbeb] text-[#92400e] ring-[#fde68a]';
    case 'emerald':
      return 'bg-[#ecfdf5] text-[#047857] ring-[#a7f3d0]';
    case 'sky':
      return 'bg-[#f0f9ff] text-[#0369a1] ring-[#bae6fd]';
    default:
      return 'bg-[#f5f5f5] text-[#525252] ring-[#e5e5e5]';
  }
}
