/**
 * Pure, UI-independent discrete-event simulation engine (CAP-004, CAP-005, CAP-006, CAP-007).
 *
 * The engine is the sole source of truth for simulation outcomes.
 * Supports one-shot execution, step/pause/resume/stop sessions, and multi-seed experiments.
 */

import { validateModel } from '../domain/validation';
import {
  ENGINE_VERSION,
  MODEL_SCHEMA_VERSION,
  type AggregateStat,
  type AssumptionsSnapshot,
  type BatchExperimentSummary,
  type BusinessModel,
  type DemandSourceConfig,
  type EventRecord,
  type ExecutionError,
  type HourlyBucket,
  type InvariantViolation,
  type InventoryConfig,
  type LedgerConfig,
  type OrderState,
  type PaymentConfig,
  type ProcessorConfig,
  type ScenarioConfig,
  type SimulationResult,
  type SimulationStatus,
} from '../domain/types';
import { deriveSeedVariant, SeededRng } from '../probability/rng';
import { evaluateBooleanExpression } from '../rules/expression';
import type { ExprContext } from '../rules/expression';
import { evaluateInvariants } from './invariants';
import { EventScheduler, type ScheduledEvent } from './scheduler';

interface OrderRecord {
  id: string;
  quantity: number;
  state: OrderState;
  arrivedAt: number;
  paymentSuccess?: boolean;
}

interface SimEventPayload {
  orderId?: string;
  hour?: number;
  quantity?: number;
  attempt?: number;
}

export interface SimulationSession {
  readonly runId: string;
  getStatus(): SimulationStatus;
  getProgress(): { processedEvents: number; queuedEvents: number; currentTimeHours: number };
  pause(): void;
  resume(): void;
  stop(reason?: string): SimulationResult;
  stepBatch(maxSteps: number): { done: boolean; snapshot: SimulationResult };
  runToCompletion(): SimulationResult;
  getSnapshot(): SimulationResult;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundTime(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function extractAssumptions(
  model: BusinessModel,
  scenario: ScenarioConfig,
  seedNumeric: number
): AssumptionsSnapshot {
  const demand = model.components.find((c) => c.type === 'demand_source')?.config as DemandSourceConfig;
  const inventory = model.components.find((c) => c.type === 'inventory')?.config as InventoryConfig;
  const processor = model.components.find((c) => c.type === 'processor')?.config as ProcessorConfig;
  const payment = model.components.find((c) => c.type === 'payment')?.config as PaymentConfig;
  const ledger = model.components.find((c) => c.type === 'ledger')?.config as LedgerConfig;
  const ov = scenario.overrides;

  return {
    seed: scenario.seed.trim() || '0',
    seedNumeric,
    engineVersion: ENGINE_VERSION,
    modelSchemaVersion: model.schemaVersion || MODEL_SCHEMA_VERSION,
    initialStock: ov.initialStock ?? inventory.initialStock,
    totalOrders: ov.totalOrders ?? demand.totalOrders,
    arrivalWindowHours: ov.arrivalWindowHours ?? demand.arrivalWindowHours,
    orderQuantity: demand.orderQuantity,
    capacityPerHour: ov.capacityPerHour ?? processor.capacityPerHour,
    failureProbability: ov.failureProbability ?? payment.failureProbability,
    unitPrice: ov.unitPrice ?? inventory.unitPrice,
    unitCost: ov.unitCost ?? inventory.unitCost,
    paymentFee: payment.processingFee,
    fixedOperatingCost: ledger.fixedOperatingCost,
    allowOversell: ov.allowOversell ?? inventory.allowOversell,
    enforceHardCapacity: ov.enforceHardCapacity ?? processor.enforceHardCapacity,
    arrivalPattern: ov.arrivalPattern ?? demand.arrivalPattern,
    enableAutoRestock: ov.enableAutoRestock ?? inventory.enableAutoRestock,
    restockThreshold: ov.restockThreshold ?? inventory.restockThreshold,
    restockQuantity: ov.restockQuantity ?? inventory.restockQuantity,
    restockLeadTimeHours: Math.max(0.25, ov.restockLeadTimeHours ?? inventory.restockLeadTimeHours ?? 1),
    restockCostPerBatch: Math.max(0, ov.restockCostPerBatch ?? inventory.restockCostPerBatch ?? 0),
    retryOnFailure: ov.retryOnFailure ?? payment.retryOnFailure,
    maxPaymentRetries: Math.max(0, Math.min(3, Math.floor(ov.maxPaymentRetries ?? payment.maxPaymentRetries ?? 1))),
    refundProbability: Math.max(0, Math.min(0.5, ov.refundProbability ?? ledger.refundProbability ?? 0)),
    restockOnReturn: ov.restockOnReturn ?? ledger.restockOnReturn ?? false,
    currency: ledger.currency,
    maxEvents: scenario.maxEvents,
    maxTimeHours: scenario.maxTimeHours,
  };
}

function computeArrivalTime(
  orderIndex: number,
  totalOrders: number,
  windowHours: number,
  pattern: DemandSourceConfig['arrivalPattern']
): number {
  if (totalOrders <= 1) {
    return 0;
  }
  const t = orderIndex / totalOrders;
  if (pattern === 'frontloaded') {
    return roundTime(windowHours * (t * t));
  }
  if (pattern === 'burst') {
    const burstBucket = Math.floor(orderIndex / Math.max(1, Math.ceil(totalOrders / 4)));
    const baseHour = (burstBucket / 4) * windowHours;
    const within = ((orderIndex % Math.max(1, Math.ceil(totalOrders / 4))) * 0.01);
    return roundTime(Math.min(windowHours - 0.001, baseHour + within));
  }
  if (pattern === 'launch_spike') {
    // Realistic launch / flash-sale wave: 15% warm-up, 60% peak surge, 25% taper
    const warmupCount = Math.floor(totalOrders * 0.15);
    const peakCount = Math.max(1, Math.floor(totalOrders * 0.6));
    const peakStart = windowHours * 0.2;
    const peakEnd = windowHours * 0.4;
    if (orderIndex < warmupCount) {
      const ratio = warmupCount <= 1 ? 0 : orderIndex / warmupCount;
      return roundTime(ratio * peakStart);
    }
    if (orderIndex < warmupCount + peakCount) {
      const ratio = peakCount <= 1 ? 0 : (orderIndex - warmupCount) / peakCount;
      return roundTime(peakStart + ratio * (peakEnd - peakStart));
    }
    const tailCount = Math.max(1, totalOrders - warmupCount - peakCount);
    const ratio = (orderIndex - warmupCount - peakCount) / tailCount;
    return roundTime(Math.min(windowHours - 0.001, peakEnd + ratio * (windowHours - peakEnd)));
  }
  // Uniform across [0, windowHours)
  return roundTime(t * windowHours);
}

function makeFailedResult(
  runId: string,
  scenario: ScenarioConfig,
  errors: ExecutionError[],
  startedAtMs: number
): SimulationResult {
  const zeroSeed = 0;
  return {
    runId,
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    status: 'failed',
    executedAt: new Date().toISOString(),
    elapsedMs: Math.max(0, Date.now() - startedAtMs),
    assumptions: {
      seed: scenario.seed.trim() || '0',
      seedNumeric: zeroSeed,
      engineVersion: ENGINE_VERSION,
      modelSchemaVersion: MODEL_SCHEMA_VERSION,
      initialStock: 0,
      totalOrders: 0,
      arrivalWindowHours: 0,
      orderQuantity: 1,
      capacityPerHour: 1,
      failureProbability: 0,
      unitPrice: 0,
      unitCost: 0,
      paymentFee: 0,
      fixedOperatingCost: 0,
      allowOversell: false,
      enforceHardCapacity: true,
      currency: 'USD',
      maxEvents: scenario.maxEvents,
      maxTimeHours: scenario.maxTimeHours,
    },
    metrics: {
      incomingOrders: 0,
      fulfilledOrders: 0,
      rejectedOrders: 0,
      deferredOrders: 0,
      successfulPayments: 0,
      failedPayments: 0,
      startingInventory: 0,
      remainingInventory: 0,
      minInventoryObserved: 0,
      unitsRestocked: 0,
      peakOrdersInHour: 0,
      grossRevenue: 0,
      totalCost: 0,
      netMargin: 0,
      durationHours: 0,
      processedEventCount: 0,
      violationCount: 0,
      invariantsEvaluated: 0,
    },
    hourlyBuckets: [],
    events: [],
    violations: [],
    errors,
    stopReason: errors[0]?.message ?? 'Validation failed before execution.',
  };
}

export function createSimulationSession(
  modelInput: BusinessModel,
  scenarioInput: ScenarioConfig,
  options?: { recordMaxEvents?: number; runId?: string }
): SimulationSession {
  const startedAtMs = Date.now();
  const model = structuredClone(modelInput);
  const scenario = structuredClone(scenarioInput);
  const runId = options?.runId ?? `run-${scenario.id}-${scenario.seed}-${Date.now().toString(36)}`;
  const recordMaxEvents = options?.recordMaxEvents ?? 1500;

  const validation = validateModel(model, scenario);
  if (!validation.valid) {
    const errors: ExecutionError[] = validation.issues
      .filter((i) => i.severity === 'error')
      .map((i) => ({
        code: i.code,
        message: i.message,
        timestampHours: 0,
        componentId: i.componentId,
        remediation: i.remediation,
      }));
    const failedResult = makeFailedResult(runId, scenario, errors, startedAtMs);
    return {
      runId,
      getStatus: () => 'failed',
      getProgress: () => ({ processedEvents: 0, queuedEvents: 0, currentTimeHours: 0 }),
      pause: () => {},
      resume: () => {},
      stop: () => failedResult,
      stepBatch: () => ({ done: true, snapshot: failedResult }),
      runToCompletion: () => failedResult,
      getSnapshot: () => failedResult,
    };
  }

  const demandComp = model.components.find((c) => c.type === 'demand_source')!;
  const inventoryComp = model.components.find((c) => c.type === 'inventory')!;
  const processorComp = model.components.find((c) => c.type === 'processor')!;
  const paymentComp = model.components.find((c) => c.type === 'payment')!;
  const ledgerComp = model.components.find((c) => c.type === 'ledger')!;

  const demandCfg = demandComp.config as DemandSourceConfig;
  const invCfg = inventoryComp.config as InventoryConfig;
  const ledgerCfg = ledgerComp.config as LedgerConfig;
  const payCfg = paymentComp.config as PaymentConfig;

  const rng = new SeededRng(scenario.seed);
  const assumptions = extractAssumptions(model, scenario, rng.seedNumeric);
  const scheduler = new EventScheduler<SimEventPayload>();

  const preFulfillmentRules = model.rules.filter((r) => r.enabled && r.scope === 'pre_fulfillment');
  const capacityRules = model.rules.filter((r) => r.enabled && r.scope === 'capacity_check');

  // Mutable simulation state (strictly owned by this session)
  let status: SimulationStatus = 'running';
  let stopReason: string | undefined;
  let currentTimeHours = 0;
  let processedEventCount = 0;
  let inventory = assumptions.initialStock;
  let minInventoryObserved = inventory;
  let unitsRestocked = 0;
  let restockOrdersPlaced = 0;
  let restockInTransit = false;

  let incomingOrders = 0;
  let fulfilledOrders = 0;
  let rejectedOrders = 0;
  let deferredOrders = 0;
  let successfulPayments = 0;
  let failedPayments = 0;
  let retriedPayments = 0;
  let recoveredPayments = 0;
  let refundedOrders = 0;
  let refundedAmount = 0;
  let paymentAttempts = 0;
  let peakOrdersInHour = 0;
  let invariantsEvaluated = 0;

  const orders = new Map<string, OrderRecord>();
  const processedCountByHour = new Map<number, number>();
  const hourlyMap = new Map<number, HourlyBucket>();
  const events: EventRecord[] = [];
  const violations: InvariantViolation[] = [];
  const errors: ExecutionError[] = [];
  const scheduledHourCloses = new Set<number>();

  function getBucket(hour: number): HourlyBucket {
    let bucket = hourlyMap.get(hour);
    if (!bucket) {
      bucket = {
        hour,
        incoming: 0,
        fulfilled: 0,
        rejected: 0,
        paymentFailed: 0,
        inventoryEnd: inventory,
        revenueCumulative: roundMoney(fulfilledOrders * assumptions.orderQuantity * assumptions.unitPrice),
        costCumulative: computeTotalCost(),
      };
      hourlyMap.set(hour, bucket);
    }
    return bucket;
  }

  function computeTotalCost(): number {
    return roundMoney(
      assumptions.fixedOperatingCost +
        fulfilledOrders * assumptions.orderQuantity * assumptions.unitCost +
        paymentAttempts * assumptions.paymentFee +
        rejectedOrders * ledgerCfg.rejectedOrderPenalty +
        restockOrdersPlaced * (assumptions.restockCostPerBatch ?? 0)
    );
  }

  function computeGrossRevenue(): number {
    return roundMoney(
      Math.max(0, fulfilledOrders * assumptions.orderQuantity * assumptions.unitPrice - refundedAmount)
    );
  }

  function ensureHourCloseScheduled(hour: number): void {
    if (scheduledHourCloses.has(hour)) {
      return;
    }
    scheduledHourCloses.add(hour);
    const closeTime = roundTime(hour + 0.999);
    if (closeTime <= assumptions.maxTimeHours) {
      scheduler.schedule({
        timestampHours: closeTime,
        eventType: 'HOUR_CLOSED',
        componentId: processorComp.id,
        payload: { hour },
      });
    }
  }

  function recordEvent(ev: Omit<EventRecord, 'eventId' | 'sequence'>, eventId: string, sequence: number): void {
    if (events.length >= recordMaxEvents) {
      return;
    }
    events.push({ eventId, sequence, ...ev });
  }

  function buildExprContext(hour: number, orderQty: number, transactionConsistent: boolean): ExprContext {
    return {
      inventory,
      orderQty,
      unitPrice: assumptions.unitPrice,
      unitCost: assumptions.unitCost,
      paymentFee: assumptions.paymentFee,
      processedInHour: processedCountByHour.get(hour) ?? 0,
      maxCapacityPerHour: assumptions.capacityPerHour,
      hour,
      fulfilledOrders,
      rejectedOrders,
      failedPayments,
      revenue: computeGrossRevenue(),
      costs: computeTotalCost(),
      allowOversell: assumptions.allowOversell,
      enforceHardCapacity: assumptions.enforceHardCapacity,
      transactionConsistent,
    };
  }

  function runInvariantCheck(
    checkpoint: 'after_order_processed' | 'after_payment' | 'hourly_close',
    ev: ScheduledEvent<SimEventPayload>,
    compId: string,
    compName: string,
    orderId: string | undefined,
    orderQty: number,
    transactionConsistent: boolean
  ): InvariantViolation[] {
    const hour = Math.floor(ev.timestampHours);
    const res = evaluateInvariants(model.invariants, {
      checkpoint,
      timestampHours: ev.timestampHours,
      triggerEventId: ev.id,
      triggerEventType: ev.eventType,
      componentId: compId,
      componentName: compName,
      orderId,
      exprContext: buildExprContext(hour, orderQty, transactionConsistent),
    });
    invariantsEvaluated += res.evaluatedCount;
    if (res.violations.length > 0) {
      violations.push(...res.violations);
    }
    if (res.errors.length > 0) {
      errors.push(...res.errors);
    }
    return res.violations;
  }

  // Schedule initial incoming orders deterministically
  for (let i = 0; i < assumptions.totalOrders; i += 1) {
    const ts = computeArrivalTime(
      i,
      assumptions.totalOrders,
      assumptions.arrivalWindowHours,
      assumptions.arrivalPattern ?? demandCfg.arrivalPattern
    );
    const orderId = `ORD-${String(i + 1).padStart(4, '0')}`;
    scheduler.schedule({
      timestampHours: ts,
      eventType: 'ORDER_ARRIVED',
      componentId: demandComp.id,
      payload: { orderId, quantity: assumptions.orderQuantity, attempt: 1 },
    });
    ensureHourCloseScheduled(Math.floor(ts));
  }

  function processSingleEvent(ev: ScheduledEvent<SimEventPayload>): void {
    currentTimeHours = ev.timestampHours;
    processedEventCount += 1;
    const hour = Math.floor(ev.timestampHours);
    const bucket = getBucket(hour);

    if (ev.eventType === 'ORDER_ARRIVED') {
      const orderId = ev.payload.orderId ?? `ORD-UNK-${ev.sequence}`;
      const qty = ev.payload.quantity ?? assumptions.orderQuantity;
      incomingOrders += 1;
      bucket.incoming += 1;
      orders.set(orderId, {
        id: orderId,
        quantity: qty,
        state: 'CREATED',
        arrivedAt: ev.timestampHours,
      });

      recordEvent(
        {
          timestampHours: ev.timestampHours,
          hourBucket: hour,
          priority: ev.priority,
          eventType: ev.eventType,
          componentId: demandComp.id,
          componentName: demandComp.name,
          orderId,
          outcome: 'ok',
          summary: `Order ${orderId} arrived (${qty} unit${qty === 1 ? '' : 's'}).`,
          details: { quantity: qty, hour },
          inventoryAfter: inventory,
        },
        ev.id,
        ev.sequence
      );

      scheduler.schedule({
        timestampHours: ev.timestampHours,
        eventType: 'ORDER_PROCESS_START',
        componentId: processorComp.id,
        payload: { orderId, quantity: qty, attempt: ev.payload.attempt ?? 1 },
      });
      return;
    }

    if (ev.eventType === 'ORDER_PROCESS_START') {
      const orderId = ev.payload.orderId ?? '';
      const order = orders.get(orderId);
      if (!order) {
        errors.push({
          code: 'MISSING_ORDER',
          message: `Cannot process unknown order "${orderId}".`,
          timestampHours: ev.timestampHours,
          componentId: processorComp.id,
          remediation: 'Check event payload integrity.',
        });
        return;
      }

      // Capacity check via deterministic rules
      const exprCtx = buildExprContext(hour, order.quantity, true);
      let capacityPassed = true;
      for (const rule of capacityRules) {
        const res = evaluateBooleanExpression(rule.expression, exprCtx);
        if (!res.ok) {
          errors.push({
            code: 'RULE_EVAL_ERROR',
            message: `Rule "${rule.name}" failed: ${res.error}`,
            timestampHours: ev.timestampHours,
            componentId: processorComp.id,
            remediation: 'Fix the capacity rule expression.',
          });
          continue;
        }
        if (!res.value) {
          capacityPassed = false;
          break;
        }
      }

      if (!capacityPassed) {
        deferredOrders += 1;
        order.state = 'QUEUED';
        const nextHour = roundTime(hour + 1);
        recordEvent(
          {
            timestampHours: ev.timestampHours,
            hourBucket: hour,
            priority: ev.priority,
            eventType: ev.eventType,
            componentId: processorComp.id,
            componentName: processorComp.name,
            orderId,
            outcome: 'deferred',
            summary: `Capacity full (${processedCountByHour.get(hour) ?? 0}/${assumptions.capacityPerHour} in hour ${hour}); deferred to hour ${hour + 1}.`,
            details: {
              processedInHour: processedCountByHour.get(hour) ?? 0,
              capacityPerHour: assumptions.capacityPerHour,
              deferredToHour: hour + 1,
            },
            inventoryAfter: inventory,
          },
          ev.id,
          ev.sequence
        );

        if (nextHour <= assumptions.maxTimeHours) {
          ensureHourCloseScheduled(hour + 1);
          scheduler.schedule({
            timestampHours: nextHour,
            eventType: 'ORDER_PROCESS_START',
            componentId: processorComp.id,
            payload: { orderId, quantity: order.quantity, attempt: ev.payload.attempt ?? 1 },
          });
        } else {
          order.state = 'REJECTED';
          rejectedOrders += 1;
          bucket.rejected += 1;
        }
        return;
      }

      // Pre-fulfillment stock / business rules
      let preRulePassed = true;
      let failedRuleName = '';
      for (const rule of preFulfillmentRules) {
        const res = evaluateBooleanExpression(rule.expression, exprCtx);
        if (!res.ok) {
          errors.push({
            code: 'RULE_EVAL_ERROR',
            message: `Rule "${rule.name}" failed: ${res.error}`,
            timestampHours: ev.timestampHours,
            componentId: inventoryComp.id,
            remediation: 'Fix the pre-fulfillment rule expression.',
          });
          continue;
        }
        if (!res.value) {
          preRulePassed = false;
          failedRuleName = rule.name;
          break;
        }
      }

      if (!preRulePassed) {
        order.state = 'REJECTED';
        rejectedOrders += 1;
        bucket.rejected += 1;
        recordEvent(
          {
            timestampHours: ev.timestampHours,
            hourBucket: hour,
            priority: ev.priority,
            eventType: ev.eventType,
            componentId: inventoryComp.id,
            componentName: inventoryComp.name,
            orderId,
            outcome: 'rejected',
            summary: `Order ${orderId} rejected by "${failedRuleName}" (stock: ${inventory}, needed: ${order.quantity}).`,
            details: { rule: failedRuleName, inventory, required: order.quantity },
            inventoryAfter: inventory,
          },
          ev.id,
          ev.sequence
        );
        return;
      }

      // Reserve slot and proceed to payment evaluation
      const newCount = (processedCountByHour.get(hour) ?? 0) + 1;
      processedCountByHour.set(hour, newCount);
      if (newCount > peakOrdersInHour) {
        peakOrdersInHour = newCount;
      }
      order.state = 'PENDING_PAYMENT';

      recordEvent(
        {
          timestampHours: ev.timestampHours,
          hourBucket: hour,
          priority: ev.priority,
          eventType: ev.eventType,
          componentId: processorComp.id,
          componentName: processorComp.name,
          orderId,
          outcome: 'ok',
          summary: `Order ${orderId} accepted into processor (${newCount}/${assumptions.capacityPerHour} in hour ${hour}).`,
          details: { slot: newCount, capacityPerHour: assumptions.capacityPerHour },
          inventoryAfter: inventory,
        },
        ev.id,
        ev.sequence
      );

      scheduler.schedule({
        timestampHours: ev.timestampHours,
        eventType: 'PAYMENT_EVALUATED',
        componentId: paymentComp.id,
        payload: { orderId, quantity: order.quantity, attempt: ev.payload.attempt ?? 1 },
      });
      return;
    }

    if (ev.eventType === 'PAYMENT_EVALUATED') {
      const orderId = ev.payload.orderId ?? '';
      const order = orders.get(orderId);
      if (!order) {
        return;
      }
      paymentAttempts += 1;
      const failed = rng.sampleBernoulli(assumptions.failureProbability);
      order.paymentSuccess = !failed;

      if (failed) {
        failedPayments += 1;
        bucket.paymentFailed += 1;
        order.state = 'PAYMENT_FAILED';
        const attempt = ev.payload.attempt ?? 1;

        recordEvent(
          {
            timestampHours: ev.timestampHours,
            hourBucket: hour,
            priority: ev.priority,
            eventType: ev.eventType,
            componentId: paymentComp.id,
            componentName: paymentComp.name,
            orderId,
            outcome: 'payment_failed',
            summary: `Payment failed for ${orderId} (Bernoulli p=${assumptions.failureProbability}); stock unchanged.`,
            details: { failureProbability: assumptions.failureProbability, attempt },
            inventoryAfter: inventory,
          },
          ev.id,
          ev.sequence
        );

        runInvariantCheck(
          'after_payment',
          ev,
          paymentComp.id,
          paymentComp.name,
          orderId,
          order.quantity,
          order.state === 'PAYMENT_FAILED' && order.paymentSuccess === false
        );

        const maxRetries = assumptions.retryOnFailure ? (assumptions.maxPaymentRetries ?? 1) : 0;
        if (maxRetries > 0 && attempt <= maxRetries) {
          const retryDelay = Math.max(0.1, payCfg.retryDelayHours ?? 0.25);
          const retryTime = roundTime(ev.timestampHours + retryDelay);
          if (retryTime <= assumptions.maxTimeHours) {
            retriedPayments += 1;
            recordEvent(
              {
                timestampHours: ev.timestampHours,
                hourBucket: hour,
                priority: ev.priority,
                eventType: 'PAYMENT_RETRY_SCHEDULED',
                componentId: paymentComp.id,
                componentName: paymentComp.name,
                orderId,
                outcome: 'ok',
                summary: `Retry #${attempt} queued for ${orderId} at hour ${retryTime}.`,
                details: { attempt, retryAtHour: retryTime },
                inventoryAfter: inventory,
              },
              `${ev.id}-retry`,
              ev.sequence
            );
            scheduler.schedule({
              timestampHours: retryTime,
              eventType: 'ORDER_PROCESS_START',
              componentId: processorComp.id,
              payload: { orderId, quantity: order.quantity, attempt: attempt + 1 },
            });
            ensureHourCloseScheduled(Math.floor(retryTime));
          }
        }
        return;
      }

      successfulPayments += 1;
      if ((ev.payload.attempt ?? 1) > 1) {
        recoveredPayments += 1;
      }
      order.state = 'PAID';

      recordEvent(
        {
          timestampHours: ev.timestampHours,
          hourBucket: hour,
          priority: ev.priority,
          eventType: ev.eventType,
          componentId: paymentComp.id,
          componentName: paymentComp.name,
          orderId,
          outcome: 'ok',
          summary:
            (ev.payload.attempt ?? 1) > 1
              ? `Payment succeeded on retry for ${orderId}; queued for fulfillment.`
              : `Payment succeeded for ${orderId}; queued for fulfillment.`,
          details: { failureProbability: assumptions.failureProbability, attempt: ev.payload.attempt ?? 1 },
          inventoryAfter: inventory,
        },
        ev.id,
        ev.sequence
      );

      runInvariantCheck(
        'after_payment',
        ev,
        paymentComp.id,
        paymentComp.name,
        orderId,
        order.quantity,
        order.state === 'PAID' && order.paymentSuccess === true
      );

      scheduler.schedule({
        timestampHours: ev.timestampHours,
        eventType: 'INVENTORY_UPDATED',
        componentId: inventoryComp.id,
        payload: { orderId, quantity: order.quantity },
      });
      return;
    }

    if (ev.eventType === 'INVENTORY_UPDATED') {
      const orderId = ev.payload.orderId ?? '';
      const order = orders.get(orderId);
      if (!order) {
        return;
      }

      // Guard consistency check: only PAID orders may fulfill
      const consistent = order.state === 'PAID' && order.paymentSuccess === true;
      const before = inventory;
      inventory = inventory - order.quantity;
      if (inventory < minInventoryObserved) {
        minInventoryObserved = inventory;
      }

      order.state = 'FULFILLED';
      fulfilledOrders += 1;
      bucket.fulfilled += 1;
      bucket.inventoryEnd = inventory;
      bucket.revenueCumulative = computeGrossRevenue();
      bucket.costCumulative = computeTotalCost();

      const caught = runInvariantCheck(
        'after_order_processed',
        ev,
        inventoryComp.id,
        inventoryComp.name,
        orderId,
        order.quantity,
        consistent
      );

      recordEvent(
        {
          timestampHours: ev.timestampHours,
          hourBucket: hour,
          priority: ev.priority,
          eventType: ev.eventType,
          componentId: inventoryComp.id,
          componentName: inventoryComp.name,
          orderId,
          outcome: caught.length > 0 ? 'violation' : 'fulfilled',
          summary:
            caught.length > 0
              ? `Order ${orderId} fulfilled; INVARIANT VIOLATION: inventory dropped from ${before} to ${inventory}.`
              : `Order ${orderId} fulfilled; inventory ${before} -> ${inventory}.`,
          details: { before, after: inventory, unitPrice: assumptions.unitPrice, violation: caught.length > 0 },
          inventoryAfter: inventory,
        },
        ev.id,
        ev.sequence
      );

      // Optional refunds/returns sampled deterministically only when refundProbability > 0
      const refundProb = assumptions.refundProbability ?? 0;
      if (refundProb > 0 && rng.sampleBernoulli(refundProb)) {
        const refundTime = roundTime(ev.timestampHours + Math.max(0.25, ledgerCfg.refundWindowHours ?? 1));
        if (refundTime <= assumptions.maxTimeHours) {
          ensureHourCloseScheduled(Math.floor(refundTime));
          scheduler.schedule({
            timestampHours: refundTime,
            eventType: 'ORDER_REFUNDED',
            componentId: ledgerComp.id,
            payload: { orderId, quantity: order.quantity },
          });
        }
      }

      // Optional auto-restock with realistic supplier lead time (one in-flight batch at a time)
      const restockQty = assumptions.restockQuantity ?? invCfg.restockQuantity;
      const restockThreshold = assumptions.restockThreshold ?? invCfg.restockThreshold;
      const leadHours = assumptions.restockLeadTimeHours ?? invCfg.restockLeadTimeHours ?? 1;
      if (
        assumptions.enableAutoRestock &&
        !restockInTransit &&
        restockQty > 0 &&
        inventory <= restockThreshold
      ) {
        const arrivalTime = roundTime(ev.timestampHours + leadHours);
        if (arrivalTime <= assumptions.maxTimeHours) {
          restockInTransit = true;
          restockOrdersPlaced += 1;
          recordEvent(
            {
              timestampHours: ev.timestampHours,
              hourBucket: hour,
              priority: ev.priority,
              eventType: 'RESTOCK_ORDERED',
              componentId: inventoryComp.id,
              componentName: inventoryComp.name,
              outcome: 'ok',
              summary: `Ordered +${restockQty} units (arrives in ${leadHours}h at hour ${arrivalTime}).`,
              details: { quantity: restockQty, leadTimeHours: leadHours, arrivalHour: arrivalTime },
              inventoryAfter: inventory,
            },
            `${ev.id}-restock-order`,
            ev.sequence
          );
          ensureHourCloseScheduled(Math.floor(arrivalTime));
          scheduler.schedule({
            timestampHours: arrivalTime,
            eventType: 'INVENTORY_RESTOCKED',
            componentId: inventoryComp.id,
            payload: { quantity: restockQty },
          });
        }
      }
      return;
    }

    if (ev.eventType === 'INVENTORY_RESTOCKED') {
      const qty = ev.payload.quantity ?? 0;
      const before = inventory;
      inventory += qty;
      unitsRestocked += qty;
      restockInTransit = false;
      bucket.inventoryEnd = inventory;
      recordEvent(
        {
          timestampHours: ev.timestampHours,
          hourBucket: hour,
          priority: ev.priority,
          eventType: ev.eventType,
          componentId: inventoryComp.id,
          componentName: inventoryComp.name,
          outcome: 'ok',
          summary: `Supplier delivery arrived: +${qty} units (${before} -> ${inventory}).`,
          details: { added: qty, after: inventory },
          inventoryAfter: inventory,
        },
        ev.id,
        ev.sequence
      );
      return;
    }

    if (ev.eventType === 'ORDER_REFUNDED') {
      const orderId = ev.payload.orderId ?? '';
      const qty = ev.payload.quantity ?? assumptions.orderQuantity;
      const refundVal = roundMoney(qty * assumptions.unitPrice);
      refundedOrders += 1;
      refundedAmount = roundMoney(refundedAmount + refundVal);
      if (assumptions.restockOnReturn) {
        inventory += qty;
      }
      bucket.inventoryEnd = inventory;
      bucket.revenueCumulative = computeGrossRevenue();
      bucket.costCumulative = computeTotalCost();
      recordEvent(
        {
          timestampHours: ev.timestampHours,
          hourBucket: hour,
          priority: ev.priority,
          eventType: ev.eventType,
          componentId: ledgerComp.id,
          componentName: ledgerComp.name,
          orderId,
          outcome: 'ok',
          summary: assumptions.restockOnReturn
            ? `Order ${orderId} refunded (-$${refundVal.toFixed(2)}); ${qty} unit returned to stock.`
            : `Order ${orderId} refunded (-$${refundVal.toFixed(2)}).`,
          details: { refundAmount: refundVal, restocked: Boolean(assumptions.restockOnReturn) },
          inventoryAfter: inventory,
        },
        ev.id,
        ev.sequence
      );
      return;
    }

    if (ev.eventType === 'HOUR_CLOSED') {
      bucket.inventoryEnd = inventory;
      bucket.revenueCumulative = computeGrossRevenue();
      bucket.costCumulative = computeTotalCost();
      const caught = runInvariantCheck(
        'hourly_close',
        ev,
        processorComp.id,
        processorComp.name,
        undefined,
        assumptions.orderQuantity,
        true
      );
      recordEvent(
        {
          timestampHours: ev.timestampHours,
          hourBucket: hour,
          priority: ev.priority,
          eventType: ev.eventType,
          componentId: processorComp.id,
          componentName: processorComp.name,
          outcome: caught.length > 0 ? 'violation' : 'ok',
          summary:
            caught.length > 0
              ? `Hour ${hour} closed with violation: ${processedCountByHour.get(hour) ?? 0} processed (limit ${assumptions.capacityPerHour}).`
              : `Hour ${hour} closed (${processedCountByHour.get(hour) ?? 0} processed, inventory ${inventory}).`,
          details: {
            hour,
            processedInHour: processedCountByHour.get(hour) ?? 0,
            inventory,
          },
          inventoryAfter: inventory,
        },
        ev.id,
        ev.sequence
      );
    }
  }

  function buildSnapshot(): SimulationResult {
    const grossRevenue = computeGrossRevenue();
    const totalCost = computeTotalCost();
    const hourlyBuckets = Array.from(hourlyMap.values()).sort((a, b) => a.hour - b.hour);

    return {
      runId,
      scenarioId: scenario.id,
      scenarioName: scenario.name,
      status,
      executedAt: new Date().toISOString(),
      elapsedMs: Math.max(0, Date.now() - startedAtMs),
      assumptions,
      metrics: {
        incomingOrders,
        fulfilledOrders,
        rejectedOrders,
        deferredOrders,
        successfulPayments,
        failedPayments,
        retriedPayments,
        recoveredPayments,
        refundedOrders,
        refundedAmount,
        restockOrdersPlaced,
        startingInventory: assumptions.initialStock,
        remainingInventory: inventory,
        minInventoryObserved,
        unitsRestocked,
        peakOrdersInHour,
        grossRevenue,
        totalCost,
        netMargin: roundMoney(grossRevenue - totalCost),
        durationHours: roundTime(currentTimeHours),
        processedEventCount,
        violationCount: violations.length,
        invariantsEvaluated,
      },
      hourlyBuckets,
      events: [...events],
      violations: [...violations],
      errors: [...errors],
      stopReason,
    };
  }

  function stepBatch(maxSteps: number): { done: boolean; snapshot: SimulationResult } {
    if (status === 'completed' || status === 'stopped' || status === 'limit_reached' || status === 'failed') {
      return { done: true, snapshot: buildSnapshot() };
    }
    if (status === 'paused') {
      return { done: false, snapshot: buildSnapshot() };
    }

    let steps = 0;
    while (steps < maxSteps && scheduler.size() > 0) {
      if (processedEventCount >= assumptions.maxEvents) {
        status = 'limit_reached';
        stopReason = `Reached event limit (${assumptions.maxEvents} events). Increase maxEvents in scenario settings to continue.`;
        return { done: true, snapshot: buildSnapshot() };
      }

      const next = scheduler.peek();
      if (!next) {
        break;
      }
      if (next.timestampHours > assumptions.maxTimeHours) {
        status = 'limit_reached';
        stopReason = `Reached time limit (${assumptions.maxTimeHours} hours).`;
        return { done: true, snapshot: buildSnapshot() };
      }

      const ev = scheduler.popNext();
      if (!ev) {
        break;
      }
      try {
        processSingleEvent(ev);
      } catch (err) {
        errors.push({
          code: 'ENGINE_RUNTIME_ERROR',
          message: err instanceof Error ? err.message : 'Unexpected simulation error.',
          timestampHours: ev.timestampHours,
          componentId: ev.componentId,
          remediation: 'Inspect model parameters and try running again.',
        });
        status = 'failed';
        stopReason = err instanceof Error ? err.message : 'Unexpected simulation error.';
        return { done: true, snapshot: buildSnapshot() };
      }
      steps += 1;
    }

    if (scheduler.size() === 0) {
      status = 'completed';
      return { done: true, snapshot: buildSnapshot() };
    }
    return { done: false, snapshot: buildSnapshot() };
  }

  return {
    runId,
    getStatus: () => status,
    getProgress: () => ({
      processedEvents: processedEventCount,
      queuedEvents: scheduler.size(),
      currentTimeHours,
    }),
    pause: () => {
      if (status === 'running') {
        status = 'paused';
      }
    },
    resume: () => {
      if (status === 'paused') {
        status = 'running';
      }
    },
    stop: (reason) => {
      if (status === 'running' || status === 'paused') {
        status = 'stopped';
        stopReason = reason ?? 'Simulation stopped by user before queue finished.';
      }
      return buildSnapshot();
    },
    stepBatch,
    runToCompletion: () => {
      if (status === 'paused') {
        status = 'running';
      }
      while (!stepBatch(500).done) {
        // Continue until terminal condition or limit reached
      }
      return buildSnapshot();
    },
    getSnapshot: buildSnapshot,
  };
}

export function runSimulation(
  model: BusinessModel,
  scenario: ScenarioConfig,
  options?: { recordMaxEvents?: number; runId?: string }
): SimulationResult {
  const session = createSimulationSession(model, scenario, options);
  return session.runToCompletion();
}

function summarizeNumbers(values: number[]): AggregateStat {
  if (values.length === 0) {
    return { mean: 0, min: 0, max: 0 };
  }
  let sum = 0;
  let min = values[0];
  let max = values[0];
  for (const v of values) {
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return {
    mean: Math.round((sum / values.length) * 100) / 100,
    min: Math.round(min * 100) / 100,
    max: Math.round(max * 100) / 100,
  };
}

/**
 * Runs a finite batch of seeded simulations (REQ-010).
 * Strictly excludes failed or stopped runs from completed-run aggregate statistics.
 */
export function runBatchExperiment(
  model: BusinessModel,
  scenario: ScenarioConfig,
  runCount: number
): BatchExperimentSummary {
  const boundedRuns = Math.max(1, Math.min(200, Math.floor(runCount)));
  const samples: BatchExperimentSummary['samples'] = [];
  const completed: SimulationResult[] = [];

  for (let i = 0; i < boundedRuns; i += 1) {
    const seed = deriveSeedVariant(scenario.seed, i);
    const variantScenario: ScenarioConfig = { ...scenario, seed };
    const result = runSimulation(model, variantScenario, { recordMaxEvents: 0 });
    samples.push({
      seed,
      fulfilledOrders: result.metrics.fulfilledOrders,
      failedPayments: result.metrics.failedPayments,
      rejectedOrders: result.metrics.rejectedOrders,
      netMargin: result.metrics.netMargin,
      violationCount: result.metrics.violationCount,
      status: result.status,
    });
    if (result.status === 'completed') {
      completed.push(result);
    }
  }

  return {
    batchId: `batch-${scenario.id}-${Date.now().toString(36)}`,
    scenarioId: scenario.id,
    baseSeed: scenario.seed.trim() || '0',
    requestedRuns: boundedRuns,
    completedRuns: completed.length,
    excludedRuns: boundedRuns - completed.length,
    executedAt: new Date().toISOString(),
    fulfilled: summarizeNumbers(completed.map((r) => r.metrics.fulfilledOrders)),
    rejected: summarizeNumbers(completed.map((r) => r.metrics.rejectedOrders)),
    failedPayments: summarizeNumbers(completed.map((r) => r.metrics.failedPayments)),
    netMargin: summarizeNumbers(completed.map((r) => r.metrics.netMargin)),
    violationRuns: completed.filter((r) => r.metrics.violationCount > 0).length,
    samples,
  };
}
