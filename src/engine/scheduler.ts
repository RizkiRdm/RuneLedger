/**
 * Deterministic discrete-event scheduler (CAP-004).
 *
 * Ordering policy (strictly deterministic, independent of OS scheduling):
 * 1. Lowest simulation `timestampHours` first.
 * 2. Lowest numeric `priority` first (e.g. restock/hour boundary before arrivals if configured).
 * 3. Lowest monotonically assigned `sequence` number first.
 */

import type { SimulationEventType } from '../domain/types';

export interface ScheduledEvent<TPayload = Record<string, unknown>> {
  id: string;
  timestampHours: number;
  priority: number;
  sequence: number;
  eventType: SimulationEventType;
  componentId: string;
  payload: TPayload;
}

export const EVENT_PRIORITIES: Record<SimulationEventType, number> = {
  INVENTORY_RESTOCKED: 10,
  RESTOCK_ORDERED: 15,
  ORDER_PROCESS_COMPLETE: 20,
  PAYMENT_EVALUATED: 30,
  PAYMENT_RETRY_SCHEDULED: 35,
  INVENTORY_UPDATED: 40,
  RULE_EVALUATED: 45,
  ORDER_PROCESS_START: 50,
  ORDER_ARRIVED: 60,
  ORDER_REFUNDED: 70,
  HOUR_CLOSED: 90,
};

function compareEvents<TPayload>(
  a: ScheduledEvent<TPayload>,
  b: ScheduledEvent<TPayload>
): number {
  if (a.timestampHours !== b.timestampHours) {
    return a.timestampHours - b.timestampHours;
  }
  if (a.priority !== b.priority) {
    return a.priority - b.priority;
  }
  return a.sequence - b.sequence;
}

export class EventScheduler<TPayload = Record<string, unknown>> {
  private readonly heap: Array<ScheduledEvent<TPayload>> = [];
  private nextSequence = 1;

  schedule(input: {
    timestampHours: number;
    eventType: SimulationEventType;
    componentId: string;
    payload: TPayload;
    priority?: number;
  }): ScheduledEvent<TPayload> {
    if (!Number.isFinite(input.timestampHours) || input.timestampHours < 0) {
      throw new RangeError(
        `Event timestamp must be a finite non-negative number (received ${input.timestampHours}).`
      );
    }

    const sequence = this.nextSequence;
    this.nextSequence += 1;

    const event: ScheduledEvent<TPayload> = {
      id: `evt-${String(sequence).padStart(5, '0')}`,
      timestampHours: input.timestampHours,
      priority: input.priority ?? EVENT_PRIORITIES[input.eventType],
      sequence,
      eventType: input.eventType,
      componentId: input.componentId,
      payload: input.payload,
    };

    this.heap.push(event);
    this.siftUp(this.heap.length - 1);
    return event;
  }

  popNext(): ScheduledEvent<TPayload> | undefined {
    if (this.heap.length === 0) {
      return undefined;
    }
    const top = this.heap[0];
    const last = this.heap.pop();
    if (this.heap.length > 0 && last !== undefined) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  peek(): ScheduledEvent<TPayload> | undefined {
    return this.heap[0];
  }

  size(): number {
    return this.heap.length;
  }

  private siftUp(idx: number): void {
    let i = idx;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (compareEvents(this.heap[i], this.heap[parent]) < 0) {
        const tmp = this.heap[i];
        this.heap[i] = this.heap[parent];
        this.heap[parent] = tmp;
        i = parent;
      } else {
        break;
      }
    }
  }

  private siftDown(idx: number): void {
    let i = idx;
    const n = this.heap.length;
    while (true) {
      let smallest = i;
      const left = (i << 1) + 1;
      const right = left + 1;
      if (left < n && compareEvents(this.heap[left], this.heap[smallest]) < 0) {
        smallest = left;
      }
      if (right < n && compareEvents(this.heap[right], this.heap[smallest]) < 0) {
        smallest = right;
      }
      if (smallest !== i) {
        const tmp = this.heap[i];
        this.heap[i] = this.heap[smallest];
        this.heap[smallest] = tmp;
        i = smallest;
      } else {
        break;
      }
    }
  }
}
