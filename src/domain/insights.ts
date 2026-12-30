/**
 * Pure, deterministic plain-English takeaway generator.
 * Strictly summarizes engine-computed SimulationResult metrics — zero LLM, zero fabricated claims.
 */

import type { SimulationResult } from './types';
import { formatMoney, formatPercent } from '../utils/format';

export interface RunTakeaway {
  tone: 'ok' | 'warning' | 'danger';
  headline: string;
  summary: string;
  highlights: string[];
}

export interface ComparisonTakeaway {
  headline: string;
  summary: string;
  highlights: string[];
}

export function buildRunTakeaway(result: SimulationResult): RunTakeaway {
  const m = result.metrics;
  const a = result.assumptions;
  const currency = a.currency;

  if (result.status === 'failed') {
    return {
      tone: 'danger',
      headline: 'This run could not finish',
      summary: result.stopReason ?? 'Fix the listed errors before trusting these numbers.',
      highlights: ['No business metrics were produced for this failed run.'],
    };
  }

  const fillRate = m.incomingOrders > 0 ? m.fulfilledOrders / m.incomingOrders : 0;
  const peakBucket =
    result.hourlyBuckets.length > 0
      ? result.hourlyBuckets.reduce((best, cur) =>
          cur.incoming > best.incoming ? cur : best
        )
      : null;

  const highlights: string[] = [];
  highlights.push(
    `Fulfilled ${m.fulfilledOrders} of ${m.incomingOrders} orders (${formatPercent(fillRate)}).`
  );

  if (m.violationCount > 0) {
    highlights.push(
      `Inventory dropped as low as ${m.minInventoryObserved} units, triggering ${m.violationCount} rule violation${m.violationCount === 1 ? '' : 's'}.`
    );
  } else if (m.rejectedOrders > m.failedPayments && m.rejectedOrders > 0) {
    highlights.push(
      `${m.rejectedOrders} orders were missed because starting stock (${a.initialStock} units) ran out.`
    );
  } else if (m.failedPayments > 0) {
    highlights.push(
      `${m.failedPayments} order${m.failedPayments === 1 ? '' : 's'} stopped at payment checkout.`
    );
  }

  if (peakBucket && peakBucket.incoming > 0) {
    const capGap = peakBucket.incoming - a.capacityPerHour;
    if (capGap > 0) {
      highlights.push(
        `Busiest hour was h${peakBucket.hour} with ${peakBucket.incoming} orders arriving (${capGap} over your ${a.capacityPerHour}/hr capacity).`
      );
    } else {
      highlights.push(
        `Busiest hour was h${peakBucket.hour} with ${peakBucket.incoming} orders, staying within ${a.capacityPerHour}/hr capacity.`
      );
    }
  }

  highlights.push(
    `Estimated net margin is ${formatMoney(m.netMargin, currency)} after ${formatMoney(m.totalCost, currency)} in total costs.`
  );

  if (m.violationCount > 0) {
    return {
      tone: 'danger',
      headline: `Invalid outcome: ${m.violationCount} rule violation${m.violationCount === 1 ? '' : 's'} detected`,
      summary:
        'Your model allowed sales past available inventory. Turn off overselling or add restocking before relying on this revenue figure.',
      highlights,
    };
  }

  if (m.netMargin < 0) {
    return {
      tone: 'warning',
      headline: 'This setup loses money under these assumptions',
      summary: `Total costs (${formatMoney(m.totalCost, currency)}) exceed revenue (${formatMoney(m.grossRevenue, currency)}). Try raising price, increasing stock, or lowering fixed cost.`,
      highlights,
    };
  }

  if (m.rejectedOrders > 0) {
    return {
      tone: 'warning',
      headline: `Stock ran out — ${m.rejectedOrders} missed sale${m.rejectedOrders === 1 ? '' : 's'}`,
      summary: `Your business stayed profitable (${formatMoney(m.netMargin, currency)}), but demand outpaced starting stock. Compare a higher-stock scenario to see potential upside.`,
      highlights,
    };
  }

  if (result.status === 'limit_reached' || result.status === 'stopped') {
    return {
      tone: 'warning',
      headline: 'Simulation stopped early before completing',
      summary: result.stopReason ?? 'Results only cover events processed up to the stop point.',
      highlights,
    };
  }

  return {
    tone: 'ok',
    headline: 'Healthy run with no broken rules',
    summary: `All stock checks passed and the scenario finished with ${formatMoney(m.netMargin, currency)} net margin and ${m.remainingInventory} unit${m.remainingInventory === 1 ? '' : 's'} left.`,
    highlights,
  };
}

export function buildComparisonTakeaway(
  leftName: string,
  left: SimulationResult | null,
  rightName: string,
  right: SimulationResult | null
): ComparisonTakeaway | null {
  if (!left || !right) return null;

  const currency = left.assumptions.currency ?? right.assumptions.currency ?? 'USD';
  const marginDelta = right.metrics.netMargin - left.metrics.netMargin;
  const fulfilledDelta = right.metrics.fulfilledOrders - left.metrics.fulfilledOrders;
  const violationDelta = right.metrics.violationCount - left.metrics.violationCount;

  const highlights: string[] = [];

  if (violationDelta !== 0) {
    const saferName = right.metrics.violationCount < left.metrics.violationCount ? rightName : leftName;
    highlights.push(
      `${saferName} avoided ${Math.abs(violationDelta)} more rule violation${Math.abs(violationDelta) === 1 ? '' : 's'}.`
    );
  }

  if (fulfilledDelta !== 0) {
    const higher = fulfilledDelta > 0 ? rightName : leftName;
    highlights.push(
      `${higher} fulfilled ${Math.abs(fulfilledDelta)} more order${Math.abs(fulfilledDelta) === 1 ? '' : 's'}.`
    );
  } else {
    highlights.push('Both scenarios fulfilled the exact same number of orders.');
  }

  if (marginDelta !== 0) {
    const higher = marginDelta > 0 ? rightName : leftName;
    highlights.push(
      `${higher} earned ${formatMoney(Math.abs(marginDelta), currency)} more in net margin.`
    );
  } else {
    highlights.push('Both scenarios produced identical net margin.');
  }

  if (right.metrics.violationCount > 0 && left.metrics.violationCount === 0) {
    return {
      headline: `${leftName} is safer — ${rightName} broke rules`,
      summary: `${rightName} triggered ${right.metrics.violationCount} invariant violation${right.metrics.violationCount === 1 ? '' : 's'}, so its revenue figure is not operationally valid.`,
      highlights,
    };
  }
  if (left.metrics.violationCount > 0 && right.metrics.violationCount === 0) {
    return {
      headline: `${rightName} is safer — ${leftName} broke rules`,
      summary: `${leftName} triggered ${left.metrics.violationCount} invariant violation${left.metrics.violationCount === 1 ? '' : 's'}, so its revenue figure is not operationally valid.`,
      highlights,
    };
  }

  if (marginDelta > 0) {
    return {
      headline: `${rightName} leads by ${formatMoney(marginDelta, currency)} net margin`,
      summary:
        fulfilledDelta > 0
          ? `Switching from ${leftName} to ${rightName} fulfilled ${fulfilledDelta} additional orders with zero extra rule risk.`
          : `${rightName} improved profitability under the configured assumptions.`,
      highlights,
    };
  }
  if (marginDelta < 0) {
    return {
      headline: `${leftName} leads by ${formatMoney(Math.abs(marginDelta), currency)} net margin`,
      summary: `${leftName} outperformed ${rightName} financially under these assumptions.`,
      highlights,
    };
  }

  return {
    headline: `${leftName} and ${rightName} performed evenly`,
    summary: 'Net margin matched across both runs. Check hourly bottlenecks or rejected orders for subtler differences.',
    highlights,
  };
}
