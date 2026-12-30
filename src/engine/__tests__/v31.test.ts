import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectFromTemplate } from '../../domain/templates';
import { runSimulation } from '../simulator';
import { buildDayRecap, computeStationHealthMap, runParameterSweep } from '../sweeps';
import { getOrderLogBadge } from '../orderLog';
import { buildMarkdownReport, buildStandaloneHtmlReport } from '../../reports/reportGenerator';
import type { EventOutcome, SimulationEventType } from '../../domain/types';

test('online_store seed-42 baseline remains deterministic and unchanged', () => {
  const project = createProjectFromTemplate('online_store');
  const scenario = project.model.scenarios[0];
  const result = runSimulation(project.model, { ...scenario, seed: '42' });

  assert.equal(result.metrics.fulfilledOrders, 20);
  assert.equal(result.metrics.rejectedOrders, 79);
  assert.equal(result.metrics.failedPayments, 1);
  assert.equal(result.metrics.netMargin, 338);
  assert.equal(result.metrics.violationCount, 0);
});

test('cafe_queue triggers supplier auto-restock with lead time', () => {
  const project = createProjectFromTemplate('cafe_queue');
  const scenario = project.model.scenarios[0];
  const result = runSimulation(project.model, scenario);

  assert.ok((result.metrics.restockOrdersPlaced ?? 0) >= 1);
  assert.ok((result.metrics.unitsRestocked ?? 0) > 0);
  assert.ok(result.events.some((e) => e.eventType === 'RESTOCK_ORDERED'));
  assert.ok(result.events.some((e) => e.eventType === 'INVENTORY_RESTOCKED'));
});

test('saas_subscription retries failed payments and tracks refunds', () => {
  const project = createProjectFromTemplate('saas_subscription');
  const scenario = project.model.scenarios[0];
  const result = runSimulation(project.model, {
    ...scenario,
    overrides: {
      ...scenario.overrides,
      failureProbability: 0.35,
      retryOnFailure: true,
      maxPaymentRetries: 2,
      refundProbability: 0.25,
      restockOnReturn: false,
    },
  });

  assert.ok((result.metrics.retriedPayments ?? 0) > 0);
  assert.ok((result.metrics.recoveredPayments ?? 0) >= 1);
  assert.ok((result.metrics.refundedOrders ?? 0) > 0);
  assert.ok((result.metrics.refundedAmount ?? 0) > 0);
  assert.ok(result.events.some((e) => e.eventType === 'PAYMENT_RETRY_SCHEDULED'));
  assert.ok(result.events.some((e) => e.eventType === 'ORDER_REFUNDED'));
});

test('restockOnReturn adds returned units back into inventory', () => {
  const project = createProjectFromTemplate('online_store');
  const baseScenario = {
    ...project.model.scenarios[0],
    overrides: {
      ...project.model.scenarios[0].overrides,
      initialStock: 50,
      totalOrders: 30,
      failureProbability: 0,
      refundProbability: 0.4,
    },
  };

  const withoutRestock = runSimulation(project.model, {
    ...baseScenario,
    overrides: { ...baseScenario.overrides, restockOnReturn: false },
  });
  const withRestock = runSimulation(project.model, {
    ...baseScenario,
    overrides: { ...baseScenario.overrides, restockOnReturn: true },
  });

  assert.ok((withRestock.metrics.refundedOrders ?? 0) > 0);
  assert.ok(withRestock.metrics.remainingInventory > withoutRestock.metrics.remainingInventory);
});

test('runParameterSweep computes optimal point and break-even accurately', () => {
  const project = createProjectFromTemplate('online_store');
  const scenario = project.model.scenarios[0];
  const sweep = runParameterSweep(project.model, scenario, 'initialStock', {
    min: 0,
    max: 120,
    steps: 13,
  });

  assert.equal(sweep.points.length, 13);
  assert.ok(sweep.optimalPoint.netMargin >= sweep.points[0].netMargin);
  assert.ok(sweep.breakEvenPoint !== null);
  assert.ok(sweep.breakEvenPoint!.netMargin >= 0);

  // Force all points to operate at a loss
  const losingScenario = {
    ...scenario,
    overrides: {
      ...scenario.overrides,
      unitPrice: 1,
      unitCost: 50,
      fixedOperatingCost: 500,
    },
  };
  const losingSweep = runParameterSweep(project.model, losingScenario, 'initialStock', {
    min: 0,
    max: 40,
    steps: 5,
  });
  assert.equal(losingSweep.breakEvenPoint, null);
});

test('buildDayRecap returns bounded score, bottleneck, and fix overrides', () => {
  const project = createProjectFromTemplate('online_store');
  const baselineResult = runSimulation(project.model, { ...project.model.scenarios[0], seed: '42' });
  const recap = buildDayRecap(baselineResult);

  assert.ok(recap.healthScore >= 0 && recap.healthScore <= 100);
  assert.equal(recap.bottleneck, 'stock_starved');
  assert.ok(recap.fixOverrides);

  const healthMap = computeStationHealthMap(baselineResult);
  assert.equal(healthMap.inventory, 'warning');
  assert.equal(healthMap.demand_source, 'healthy');

  const oversellProject = createProjectFromTemplate('oversell_violation');
  const oversellResult = runSimulation(oversellProject.model, oversellProject.model.scenarios[0]);
  const oversellRecap = buildDayRecap(oversellResult);
  assert.equal(oversellRecap.bottleneck, 'rule_violation');
  assert.equal(oversellRecap.fixOverrides?.allowOversell, false);
});

test('getOrderLogBadge never emits raw "ok" label for any event/outcome pair', () => {
  const eventTypes: SimulationEventType[] = [
    'ORDER_ARRIVED',
    'ORDER_PROCESS_START',
    'ORDER_PROCESS_COMPLETE',
    'PAYMENT_EVALUATED',
    'PAYMENT_RETRY_SCHEDULED',
    'RESTOCK_ORDERED',
    'INVENTORY_RESTOCKED',
    'ORDER_REFUNDED',
    'HOUR_CLOSED',
    'RULE_EVALUATED',
    'INVENTORY_UPDATED',
  ];
  const outcomes: EventOutcome[] = [
    'ok',
    'fulfilled',
    'rejected',
    'payment_failed',
    'deferred',
    'violation',
    'error',
  ];

  for (const ev of eventTypes) {
    for (const outcome of outcomes) {
      const badge = getOrderLogBadge(ev, outcome);
      assert.ok(badge.label.length > 0);
      assert.notEqual(badge.label.toLowerCase(), 'ok');
    }
  }
});

test('executive report generators emit Markdown and escaped standalone HTML', () => {
  const project = createProjectFromTemplate('online_store');
  const primary = runSimulation(project.model, { ...project.model.scenarios[0], seed: '42' });
  const sweep = runParameterSweep(project.model, project.model.scenarios[0], 'initialStock', {
    min: 10,
    max: 60,
    steps: 6,
  });

  const md = buildMarkdownReport({
    title: 'Q4 Storefront <Review>',
    generatedAt: '2026-12-30T10:00:00Z',
    primaryResult: primary,
    sweepResult: sweep,
  });
  assert.ok(md.includes('Health Score'));
  assert.ok(md.includes('Optimal Setting Sweep'));
  assert.ok(md.includes('$338'));

  const html = buildStandaloneHtmlReport({
    title: 'Q4 Storefront <Review>',
    generatedAt: '2026-12-30T10:00:00Z',
    primaryResult: primary,
    sweepResult: sweep,
  });
  assert.ok(html.includes('<!doctype html>'));
  assert.ok(html.includes('&lt;Review&gt;'));
  assert.ok(!html.includes('<Review>'));
  assert.ok(html.includes('<svg'));
});
