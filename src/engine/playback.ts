/**
 * Pure deterministic playback timeline compiler.
 * Transforms an immutable SimulationResult into ordered node-and-edge animation frames
 * starting from the Demand Source node so UI motion never alters simulation numbers.
 */

import type { BusinessModel, EventOutcome, SimulationResult } from '../domain/types';

export type PlaybackSpeed = 0.5 | 1 | 2 | 4;

export interface PlaybackCounters {
  processed: number;
  fulfilled: number;
  rejected: number;
  paymentFailed: number;
  inventoryRemaining: number;
  violations: number;
}

export interface PlaybackFrame {
  index: number;
  timestampHours: number;
  summary: string;
  phaseLabel: string;
  outcome: EventOutcome;
  activeComponentIds: string[];
  activeEdgeIds: string[];
  counters: PlaybackCounters;
  nodeCounts: Record<string, number>;
}

export interface PlaybackTimeline {
  runId: string;
  scenarioName: string;
  frames: PlaybackFrame[];
  finalCounters: PlaybackCounters;
}

const DEFAULT_MAX_FRAMES = 44;

export function getFrameIntervalMs(speed: PlaybackSpeed, totalFrames: number): number {
  const safeFrames = Math.max(1, totalFrames);
  // Target ~9.5s at 1x, ~4.8s at 2x, ~2.4s at 4x while clamping per-frame bounds cleanly
  const targetMs = 9500 / speed;
  const raw = targetMs / safeFrames;
  return Math.max(45, Math.min(520, Math.round(raw)));
}

function getPipelineOrder(model: BusinessModel): string[] {
  const typeRank: Record<string, number> = {
    demand_source: 0,
    inventory: 1,
    processor: 2,
    payment: 3,
    ledger: 4,
  };
  return [...model.components]
    .sort((a, b) => (typeRank[a.type] ?? 9) - (typeRank[b.type] ?? 9))
    .map((c) => c.id);
}

function findEdgeBetween(model: BusinessModel, sourceId: string, targetId: string): string | undefined {
  return model.connections.find(
    (c) => c.sourceComponentId === sourceId && c.targetComponentId === targetId
  )?.id;
}

function getComponentByType(model: BusinessModel, type: BusinessModel['components'][number]['type']): string | undefined {
  return model.components.find((c) => c.type === type)?.id;
}

function buildPhaseLabel(eventType: string, outcome: EventOutcome): string {
  if (outcome === 'violation') return 'Invariant violation detected';
  if (outcome === 'payment_failed') return 'Payment failed';
  if (outcome === 'rejected') return 'Order rejected (out of stock)';
  if (outcome === 'fulfilled') return 'Order fulfilled & booked';
  if (eventType === 'ORDER_ARRIVED') return 'Order arriving';
  if (eventType === 'ORDER_PROCESS_START') return 'Processing order';
  if (eventType === 'PAYMENT_EVALUATED') return 'Checking payment';
  if (eventType === 'INVENTORY_UPDATED') return 'Updating inventory';
  if (eventType === 'HOUR_CLOSED') return 'Closing simulated hour';
  return 'Stepping event queue';
}

function getTraversedEdgeIds(
  model: BusinessModel,
  order: string[],
  targetCompId: string
): string[] {
  const incoming = model.connections.filter((c) => c.targetComponentId === targetCompId);
  if (incoming.length > 0) {
    return incoming.map((c) => c.id);
  }
  const idx = order.indexOf(targetCompId);
  if (idx > 0) {
    const fallback = findEdgeBetween(model, order[idx - 1], targetCompId);
    if (fallback) return [fallback];
  }
  return [];
}

/**
 * Picks a bounded, representative slice of event indices while guaranteeing:
 * - first event from the start of the run
 * - last event at the end of the run
 * - early invariant violations and key milestone outcomes are preserved
 */
function selectSampleIndices(result: SimulationResult, maxFrames: number): number[] {
  const events = result.events;
  if (events.length === 0) return [];
  if (events.length <= maxFrames) {
    return events.map((_, idx) => idx);
  }

  const chosen = new Set<number>();
  chosen.add(0);
  chosen.add(events.length - 1);

  // Reserve a few slots for the earliest violation/payment_failed/fulfilled events
  let firstViolationIdx = -1;
  let firstFulfilledIdx = -1;
  let firstPaymentFailIdx = -1;
  let firstRejectedIdx = -1;
  for (let i = 0; i < events.length; i++) {
    const o = events[i].outcome;
    if (firstViolationIdx === -1 && o === 'violation') firstViolationIdx = i;
    if (firstFulfilledIdx === -1 && o === 'fulfilled') firstFulfilledIdx = i;
    if (firstPaymentFailIdx === -1 && o === 'payment_failed') firstPaymentFailIdx = i;
    if (firstRejectedIdx === -1 && o === 'rejected') firstRejectedIdx = i;
  }
  [firstViolationIdx, firstFulfilledIdx, firstPaymentFailIdx, firstRejectedIdx].forEach((idx) => {
    if (idx >= 0) chosen.add(idx);
  });

  const step = (events.length - 1) / Math.max(1, maxFrames - 1);
  for (let i = 0; i < maxFrames; i++) {
    chosen.add(Math.min(events.length - 1, Math.round(i * step)));
  }

  return Array.from(chosen)
    .sort((a, b) => a - b)
    .slice(0, maxFrames);
}

export function compilePlaybackTimeline(
  model: BusinessModel,
  result: SimulationResult,
  maxFrames: number = DEFAULT_MAX_FRAMES
): PlaybackTimeline {
  const pipeline = getPipelineOrder(model);
  const demandId = getComponentByType(model, 'demand_source') ?? pipeline[0];
  const ledgerId = getComponentByType(model, 'ledger') ?? pipeline[pipeline.length - 1];
  const finalCounters: PlaybackCounters = {
    processed: result.metrics.processedEventCount,
    fulfilled: result.metrics.fulfilledOrders,
    rejected: result.metrics.rejectedOrders,
    paymentFailed: result.metrics.failedPayments,
    inventoryRemaining: result.metrics.remainingInventory,
    violations: result.metrics.violationCount,
  };

  if (model.components.length === 0 || result.events.length === 0) {
    return {
      runId: result.runId,
      scenarioName: result.scenarioName,
      finalCounters,
      frames: [
        {
          index: 0,
          timestampHours: result.metrics.durationHours,
          summary: result.stopReason ?? 'Simulation complete.',
          phaseLabel: 'Simulation complete',
          outcome: result.violations.length > 0 ? 'violation' : 'ok',
          activeComponentIds: demandId ? [demandId] : [],
          activeEdgeIds: [],
          counters: finalCounters,
          nodeCounts: {},
        },
      ],
    };
  }

  const sampledIndices = selectSampleIndices(result, Math.max(6, maxFrames));
  const frames: PlaybackFrame[] = [];

  // Frame 0 always introduces the simulation from the starting node (Demand Source)
  const introCounts: Record<string, number> = {};
  if (demandId) introCounts[demandId] = result.metrics.incomingOrders;
  const introEdges =
    demandId
      ? model.connections
          .filter((c) => c.sourceComponentId === demandId)
          .map((c) => c.id)
      : [];

  frames.push({
    index: 0,
    timestampHours: 0,
    summary: `Starting run with ${result.metrics.incomingOrders} incoming orders and ${result.assumptions.initialStock} units in stock.`,
    phaseLabel: 'Demand arriving at start node',
    outcome: 'ok',
    activeComponentIds: demandId ? [demandId] : [],
    activeEdgeIds: introEdges,
    counters: {
      processed: 0,
      fulfilled: 0,
      rejected: 0,
      paymentFailed: 0,
      inventoryRemaining: result.assumptions.initialStock,
      violations: 0,
    },
    nodeCounts: introCounts,
  });

  // Single linear pass tracking exact running counters & per-node visit counts
  const running: PlaybackCounters = {
    processed: 0,
    fulfilled: 0,
    rejected: 0,
    paymentFailed: 0,
    inventoryRemaining: result.assumptions.initialStock,
    violations: 0,
  };
  const nodeCounts: Record<string, number> = { ...introCounts };
  const sampleSet = new Set(sampledIndices);

  for (let i = 0; i < result.events.length; i++) {
    const ev = result.events[i];
    running.processed += 1;
    if (ev.outcome === 'fulfilled') running.fulfilled += 1;
    if (ev.outcome === 'rejected') running.rejected += 1;
    if (ev.outcome === 'payment_failed') running.paymentFailed += 1;
    if (ev.outcome === 'violation') running.violations += 1;
    if (typeof ev.inventoryAfter === 'number') {
      running.inventoryRemaining = ev.inventoryAfter;
    }

    if (ev.componentId) {
      nodeCounts[ev.componentId] = (nodeCounts[ev.componentId] ?? 0) + 1;
    }

    if (!sampleSet.has(i)) continue;

    const activeComponentIds = new Set<string>();
    if (ev.componentId && model.components.some((c) => c.id === ev.componentId)) {
      activeComponentIds.add(ev.componentId);
    } else if (demandId) {
      activeComponentIds.add(demandId);
    }

    const activeEdgeIds = new Set<string>();
    for (const cid of activeComponentIds) {
      getTraversedEdgeIds(model, pipeline, cid).forEach((eid) => activeEdgeIds.add(eid));
    }

    // For fulfilled orders, also light up the Ledger endpoint and incoming edge
    if (ev.outcome === 'fulfilled' && ledgerId) {
      activeComponentIds.add(ledgerId);
      getTraversedEdgeIds(model, pipeline, ledgerId).forEach((eid) => activeEdgeIds.add(eid));
    }

    frames.push({
      index: frames.length,
      timestampHours: ev.timestampHours,
      summary: ev.summary,
      phaseLabel: buildPhaseLabel(ev.eventType, ev.outcome),
      outcome: ev.outcome,
      activeComponentIds: Array.from(activeComponentIds),
      activeEdgeIds: Array.from(activeEdgeIds),
      counters: { ...running },
      nodeCounts: { ...nodeCounts },
    });
  }

  // Final settle frame guaranteed to show exact authoritative engine metrics
  const lastFrame = frames[frames.length - 1];
  frames.push({
    index: frames.length,
    timestampHours: result.metrics.durationHours,
    summary:
      result.violations.length > 0
        ? `Finished with ${result.metrics.violationCount} invariant violation(s) detected.`
        : `Finished: ${result.metrics.fulfilledOrders} fulfilled, ${result.metrics.rejectedOrders} rejected, 0 violations.`,
    phaseLabel: result.violations.length > 0 ? 'Run finished with violations' : 'Run finished cleanly',
    outcome: result.violations.length > 0 ? 'violation' : 'fulfilled',
    activeComponentIds: pipeline,
    activeEdgeIds: model.connections.map((c) => c.id),
    counters: finalCounters,
    nodeCounts: { ...lastFrame.nodeCounts },
  });

  return {
    runId: result.runId,
    scenarioName: result.scenarioName,
    frames,
    finalCounters,
  };
}
