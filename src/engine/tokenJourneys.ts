/**
 * Pure game-feel token journey compiler for Anime.js v3 simulation playback.
 * Derives physical order tokens, queue pressure snapshots, and outcome "juice" events
 * strictly from the immutable SimulationResult without mutating simulation math.
 */

import type { BusinessModel, EventOutcome, SimulationResult } from '../domain/types';

export interface TokenJourney {
  id: string;
  eventId: string;
  edgeId: string | null;
  sourceId: string;
  targetId: string;
  outcome: EventOutcome;
  timestampHours: number;
  label: string;
  marginTick: number;
  queueAfter: number;
  isViolation: boolean;
}

export interface NodeJuicePulse {
  componentId: string;
  kind: 'spawn' | 'work' | 'fulfilled' | 'rejected' | 'payment_failed' | 'violation';
  queueDepth: number;
  tickText?: string;
}

export interface CompiledJuiceFrame {
  frameIndex: number;
  tokens: TokenJourney[];
  nodePulses: NodeJuicePulse[];
}

export const MAX_ACTIVE_TOKENS = 28;

function findFirstByType(
  model: BusinessModel,
  type: BusinessModel['components'][number]['type']
): string | undefined {
  return model.components.find((c) => c.type === type)?.id;
}

function findIncomingEdge(model: BusinessModel, targetId: string): { id: string; sourceId: string } | null {
  const conn = model.connections.find((c) => c.targetComponentId === targetId);
  if (conn) {
    return { id: conn.id, sourceId: conn.sourceComponentId };
  }
  return null;
}

function findOutgoingEdge(model: BusinessModel, sourceId: string): { id: string; targetId: string } | null {
  const conn = model.connections.find((c) => c.sourceComponentId === sourceId);
  if (conn) {
    return { id: conn.id, targetId: conn.targetComponentId };
  }
  return null;
}

/**
 * Maps a single simulation event into concrete Anime.js token movements & node reactions.
 */
export function buildTokenJourneysForEvent(
  model: BusinessModel,
  params: {
    eventId: string;
    componentId?: string;
    outcome: EventOutcome;
    timestampHours: number;
    unitMargin: number;
    queueEstimate: number;
  }
): { tokens: TokenJourney[]; pulses: NodeJuicePulse[] } {
  const demandId = findFirstByType(model, 'demand_source') ?? model.components[0]?.id;
  const inventoryId = findFirstByType(model, 'inventory');
  const processorId = findFirstByType(model, 'processor');
  const paymentId = findFirstByType(model, 'payment');
  const ledgerId = findFirstByType(model, 'ledger');

  if (!demandId) return { tokens: [], pulses: [] };

  const targetId =
    params.componentId && model.components.some((c) => c.id === params.componentId)
      ? params.componentId
      : demandId;

  const tokens: TokenJourney[] = [];
  const pulses: NodeJuicePulse[] = [];

  const incoming = findIncomingEdge(model, targetId);
  if (incoming) {
    tokens.push({
      id: `tok-${params.eventId}-in`,
      eventId: params.eventId,
      edgeId: incoming.id,
      sourceId: incoming.sourceId,
      targetId,
      outcome: params.outcome,
      timestampHours: params.timestampHours,
      label:
        params.outcome === 'violation'
          ? '!'
          : params.outcome === 'payment_failed'
            ? '×'
            : params.outcome === 'rejected'
              ? '−'
              : '•',
      marginTick: params.outcome === 'fulfilled' ? params.unitMargin : 0,
      queueAfter: params.queueEstimate,
      isViolation: params.outcome === 'violation',
    });
  } else {
    const out = findOutgoingEdge(model, demandId);
    if (out) {
      tokens.push({
        id: `tok-${params.eventId}-spawn`,
        eventId: params.eventId,
        edgeId: out.id,
        sourceId: demandId,
        targetId: out.targetId,
        outcome: 'ok',
        timestampHours: params.timestampHours,
        label: '•',
        marginTick: 0,
        queueAfter: params.queueEstimate,
        isViolation: false,
      });
    }
  }

  // Add secondary flow token into Ledger when an order finishes successfully
  if (params.outcome === 'fulfilled' && ledgerId && ledgerId !== targetId) {
    const ledgerIn = findIncomingEdge(model, ledgerId);
    tokens.push({
      id: `tok-${params.eventId}-ledger`,
      eventId: params.eventId,
      edgeId: ledgerIn?.id ?? null,
      sourceId: ledgerIn?.sourceId ?? paymentId ?? processorId ?? demandId,
      targetId: ledgerId,
      outcome: 'fulfilled',
      timestampHours: params.timestampHours,
      label: '+1',
      marginTick: params.unitMargin,
      queueAfter: 0,
      isViolation: false,
    });
    pulses.push({
      componentId: ledgerId,
      kind: 'fulfilled',
      queueDepth: 0,
      tickText: params.unitMargin > 0 ? `+$${Math.round(params.unitMargin)}` : '+1',
    });
  }

  if (params.outcome === 'violation') {
    pulses.push({
      componentId: targetId,
      kind: 'violation',
      queueDepth: params.queueEstimate,
      tickText: 'Rule break!',
    });
  } else if (params.outcome === 'payment_failed') {
    pulses.push({
      componentId: paymentId ?? targetId,
      kind: 'payment_failed',
      queueDepth: params.queueEstimate,
      tickText: 'Pay fail',
    });
  } else if (params.outcome === 'rejected') {
    pulses.push({
      componentId: inventoryId ?? targetId,
      kind: 'rejected',
      queueDepth: params.queueEstimate,
      tickText: 'No stock',
    });
  } else if (targetId === demandId) {
    pulses.push({
      componentId: demandId,
      kind: 'spawn',
      queueDepth: params.queueEstimate,
    });
  } else {
    pulses.push({
      componentId: targetId,
      kind: 'work',
      queueDepth: params.queueEstimate,
    });
  }

  return { tokens: tokens.slice(0, MAX_ACTIVE_TOKENS), pulses };
}

/**
 * Compiles bounded game-feel animation cues across the playback timeline.
 */
export function compileTokenJuiceTimeline(
  model: BusinessModel,
  result: SimulationResult,
  frameCount: number
): CompiledJuiceFrame[] {
  const safeCount = Math.max(1, frameCount);
  const unitMargin = Math.max(0, result.assumptions.unitPrice - result.assumptions.unitCost);
  const frames: CompiledJuiceFrame[] = [];
  const events = result.events;

  if (events.length === 0) {
    return [{ frameIndex: 0, tokens: [], nodePulses: [] }];
  }

  for (let i = 0; i < safeCount; i++) {
    const ratio = safeCount === 1 ? 0 : i / (safeCount - 1);
    const evIdx = Math.min(events.length - 1, Math.round(ratio * (events.length - 1)));
    const ev = events[evIdx];
    const queueEstimate = Math.min(6, Math.max(0, Math.round((ev.priority % 5) + (i % 3))));
    const built = buildTokenJourneysForEvent(model, {
      eventId: ev.eventId,
      componentId: ev.componentId,
      outcome: ev.outcome,
      timestampHours: ev.timestampHours,
      unitMargin,
      queueEstimate,
    });
    frames.push({
      frameIndex: i,
      tokens: built.tokens,
      nodePulses: built.pulses,
    });
  }

  return frames;
}
