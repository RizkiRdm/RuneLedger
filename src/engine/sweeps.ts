/**
 * Pure Decision Finder: bounded deterministic parameter sweeps (Stock & Capacity),
 * Day Recap Health Score (0-100), and game-style bottleneck diagnosis.
 */

import type { BusinessModel, ScenarioConfig, SimulationResult } from '../domain/types';
import { runSimulation } from './simulator';

export type SweepParameter = 'initialStock' | 'capacityPerHour';

export interface SweepPoint {
  value: number;
  netMargin: number;
  fulfilledOrders: number;
  rejectedOrders: number;
  violationCount: number;
  refundedOrders: number;
  restockOrdersPlaced: number;
}

export interface SweepResult {
  parameter: SweepParameter;
  label: string;
  unit: string;
  points: SweepPoint[];
  optimalPoint: SweepPoint;
  breakEvenPoint: SweepPoint | null;
}

export type BottleneckKind =
  | 'healthy'
  | 'rule_violation'
  | 'stock_starved'
  | 'processor_capped'
  | 'payment_fragile'
  | 'refund_drain';

export interface DayRecapInsight {
  healthScore: number;
  gradeLabel: string;
  bottleneck: BottleneckKind;
  bottleneckComponentType: 'inventory' | 'processor' | 'payment' | 'ledger' | null;
  headline: string;
  fixLabel?: string;
  fixOverrides?: Partial<ScenarioConfig['overrides']>;
  stars: Array<{ label: string; ok: boolean; detail: string }>;
}

export type StationHealth = 'healthy' | 'warning' | 'critical';

/** Runs a bounded 13-point deterministic sweep across Stock or Capacity. */
export function runParameterSweep(
  model: BusinessModel,
  scenario: ScenarioConfig,
  parameter: SweepParameter,
  range?: { min: number; max: number; steps?: number }
): SweepResult {
  const baseOrders = Math.max(
    10,
    scenario.overrides.totalOrders ??
      (model.components.find((c) => c.type === 'demand_source')?.config as { totalOrders?: number })
        ?.totalOrders ??
      100
  );

  const defaultMin = parameter === 'initialStock' ? 0 : 2;
  const defaultMax =
    parameter === 'initialStock'
      ? Math.max(40, Math.ceil(baseOrders * 1.35))
      : Math.max(20, Math.ceil(baseOrders * 0.4));

  const min = Math.max(parameter === 'initialStock' ? 0 : 1, Math.floor(range?.min ?? defaultMin));
  const max = Math.max(min + 1, Math.ceil(range?.max ?? defaultMax));
  const steps = Math.max(5, Math.min(20, Math.floor(range?.steps ?? 13)));

  const values: number[] = [];
  for (let i = 0; i < steps; i++) {
    const raw = min + ((max - min) * i) / (steps - 1);
    const rounded = Math.round(raw);
    if (!values.includes(rounded)) {
      values.push(rounded);
    }
  }

  const points: SweepPoint[] = values.map((value) => {
    const variant: ScenarioConfig = {
      ...scenario,
      overrides: {
        ...scenario.overrides,
        [parameter]: value,
      },
    };
    const res = runSimulation(model, variant, { recordMaxEvents: 0 });
    return {
      value,
      netMargin: res.metrics.netMargin,
      fulfilledOrders: res.metrics.fulfilledOrders,
      rejectedOrders: res.metrics.rejectedOrders,
      violationCount: res.metrics.violationCount,
      refundedOrders: res.metrics.refundedOrders ?? 0,
      restockOrdersPlaced: res.metrics.restockOrdersPlaced ?? 0,
    };
  });

  // Prefer safe zero-violation points when picking the optimal target
  const safePoints = points.filter((p) => p.violationCount === 0);
  const candidates = safePoints.length > 0 ? safePoints : points;
  let optimalPoint = candidates[0];
  for (const p of candidates) {
    if (
      p.netMargin > optimalPoint.netMargin ||
      (p.netMargin === optimalPoint.netMargin && p.fulfilledOrders > optimalPoint.fulfilledOrders)
    ) {
      optimalPoint = p;
    }
  }

  const breakEvenPoint = points.find((p) => p.netMargin >= 0) ?? null;

  return {
    parameter,
    label: parameter === 'initialStock' ? 'Starting stock' : 'Processing speed',
    unit: parameter === 'initialStock' ? 'units' : 'orders/hr',
    points,
    optimalPoint,
    breakEvenPoint,
  };
}

/**
 * Pure game-style Day Recap scorer inspired by Lemonade Stand & Big Ambitions.
 * Returns a 0–100 Health Score, #1 bottleneck, and a 1-click recommended fix.
 */
export function buildDayRecap(result: SimulationResult): DayRecapInsight {
  const m = result.metrics;
  const a = result.assumptions;
  const totalIn = Math.max(1, m.incomingOrders);
  const fulfillRate = m.fulfilledOrders / totalIn;
  const rejectRate = m.rejectedOrders / totalIn;
  const paymentFailRate = m.failedPayments / Math.max(1, m.successfulPayments + m.failedPayments);
  const refundRate = (m.refundedOrders ?? 0) / Math.max(1, m.fulfilledOrders + (m.refundedOrders ?? 0));

  const fulfillPoints = Math.round(fulfillRate * 45);
  const safetyPoints = m.violationCount === 0 ? 30 : 0;
  const profitPoints = m.netMargin >= 0 ? Math.min(25, Math.round(10 + Math.min(15, m.netMargin / 60))) : 0;
  const healthScore = Math.max(0, Math.min(100, fulfillPoints + safetyPoints + profitPoints));

  const gradeLabel =
    healthScore >= 85
      ? 'Thriving'
      : healthScore >= 65
        ? 'Solid'
        : healthScore >= 40
          ? 'Strained'
          : 'Critical';

  const stars = [
    {
      label: 'Orders served',
      ok: fulfillRate >= 0.75,
      detail: `${Math.round(fulfillRate * 100)}% (${m.fulfilledOrders}/${m.incomingOrders})`,
    },
    {
      label: 'Rule safety',
      ok: m.violationCount === 0,
      detail: m.violationCount === 0 ? 'Zero breaks' : `${m.violationCount} rule break${m.violationCount === 1 ? '' : 's'}`,
    },
    {
      label: 'Profitability',
      ok: m.netMargin >= 0,
      detail: m.netMargin >= 0 ? 'Profitable' : 'Operating at a loss',
    },
  ];

  if (m.violationCount > 0) {
    return {
      healthScore,
      gradeLabel,
      bottleneck: 'rule_violation',
      bottleneckComponentType: 'inventory',
      headline: `Rule broken ${m.violationCount} time${m.violationCount === 1 ? '' : 's'} — stock dipped below zero.`,
      fixLabel: 'Restore stock guard',
      fixOverrides: { allowOversell: false },
      stars,
    };
  }

  if (rejectRate >= 0.25 && m.remainingInventory <= 0) {
    const suggestedStock = Math.max(
      a.initialStock + 20,
      Math.ceil((a.totalOrders * Math.max(1, a.orderQuantity)) * 0.95)
    );
    return {
      healthScore,
      gradeLabel,
      bottleneck: 'stock_starved',
      bottleneckComponentType: 'inventory',
      headline: `Ran out of stock and missed ${m.rejectedOrders} orders.`,
      fixLabel: a.enableAutoRestock
        ? `Boost stock to ${suggestedStock}`
        : 'Enable auto-restock',
      fixOverrides: a.enableAutoRestock
        ? { initialStock: suggestedStock }
        : {
            enableAutoRestock: true,
            restockThreshold: Math.max(5, Math.round(a.initialStock * 0.4)),
            restockQuantity: Math.max(20, Math.round(a.totalOrders * 0.35)),
            restockLeadTimeHours: 1,
          },
      stars,
    };
  }

  if (m.deferredOrders >= Math.max(10, Math.round(totalIn * 0.35))) {
    const boosted = Math.ceil(a.capacityPerHour * 1.5);
    return {
      healthScore,
      gradeLabel,
      bottleneck: 'processor_capped',
      bottleneckComponentType: 'processor',
      headline: `Processing speed jammed ${m.deferredOrders} orders into later hours.`,
      fixLabel: `Raise speed to ${boosted}/hr`,
      fixOverrides: { capacityPerHour: boosted },
      stars,
    };
  }

  if (paymentFailRate >= 0.1) {
    return {
      healthScore,
      gradeLabel,
      bottleneck: 'payment_fragile',
      bottleneckComponentType: 'payment',
      headline: `${m.failedPayments} payments declined (${Math.round(paymentFailRate * 100)}% fail rate).`,
      fixLabel: a.retryOnFailure ? 'Cut fail rate in half' : 'Turn on payment retry',
      fixOverrides: a.retryOnFailure
        ? { failureProbability: Math.max(0.01, Math.round(a.failureProbability * 50) / 100) }
        : { retryOnFailure: true, maxPaymentRetries: 2 },
      stars,
    };
  }

  if (refundRate >= 0.12) {
    return {
      healthScore,
      gradeLabel,
      bottleneck: 'refund_drain',
      bottleneckComponentType: 'ledger',
      headline: `${m.refundedOrders ?? 0} orders returned, dragging net margin down.`,
      fixLabel: 'Restock returned items',
      fixOverrides: { restockOnReturn: true },
      stars,
    };
  }

  return {
    healthScore,
    gradeLabel,
    bottleneck: 'healthy',
    bottleneckComponentType: null,
    headline:
      m.netMargin >= 0
        ? 'Smooth day — every station kept up with demand cleanly.'
        : 'Flow was clean, though prices or fixed costs need room to profit.',
    stars,
  };
}

/** Computes Mini Motorways-style station glow health for each node on the Play Board. */
export function computeStationHealthMap(result: SimulationResult | null): Record<string, StationHealth> {
  if (!result) return {};
  const m = result.metrics;
  const totalIn = Math.max(1, m.incomingOrders);
  const rejectRate = m.rejectedOrders / totalIn;
  const deferRate = m.deferredOrders / totalIn;
  const payFailRate = m.failedPayments / Math.max(1, m.successfulPayments + m.failedPayments);
  const refundRate = (m.refundedOrders ?? 0) / Math.max(1, m.fulfilledOrders + (m.refundedOrders ?? 0));

  return {
    demand_source: 'healthy',
    inventory:
      m.violationCount > 0 ? 'critical' : rejectRate >= 0.2 ? 'warning' : 'healthy',
    processor:
      deferRate >= 0.45 ? 'critical' : deferRate >= 0.2 ? 'warning' : 'healthy',
    payment:
      payFailRate >= 0.15 ? 'critical' : payFailRate >= 0.08 ? 'warning' : 'healthy',
    ledger:
      m.netMargin < 0 ? 'critical' : refundRate >= 0.1 ? 'warning' : 'healthy',
  };
}
