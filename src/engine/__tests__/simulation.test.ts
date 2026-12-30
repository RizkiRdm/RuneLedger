import test from 'node:test';
import assert from 'node:assert/strict';
import { EventScheduler } from '../scheduler';
import {
  createSimulationSession,
  runBatchExperiment,
  runSimulation,
} from '../simulator';
import { SeededRng, validateProbability } from '../../probability/rng';
import { evaluateBooleanExpression, validateExpression } from '../../rules/expression';
import { createProjectFromTemplate } from '../../domain/templates';
import { validateModel } from '../../domain/validation';
import { parseProjectJson, serializeProject } from '../../persistence/storage';
import {
  csvEventHistoryExportAdapter,
  jsonProjectExportAdapter,
  jsonProjectImportAdapter,
} from '../../integrations/boundary';

test('scheduler orders identical timestamps deterministically by priority then sequence', () => {
  const scheduler = new EventScheduler<{ label: string }>();
  scheduler.schedule({
    timestampHours: 2,
    eventType: 'ORDER_ARRIVED',
    componentId: 'demand',
    payload: { label: 'arrived-first' },
  });
  scheduler.schedule({
    timestampHours: 2,
    eventType: 'INVENTORY_RESTOCKED',
    componentId: 'inv',
    payload: { label: 'restock-high-priority' },
  });
  scheduler.schedule({
    timestampHours: 2,
    eventType: 'ORDER_ARRIVED',
    componentId: 'demand',
    payload: { label: 'arrived-second' },
  });
  scheduler.schedule({
    timestampHours: 1,
    eventType: 'HOUR_CLOSED',
    componentId: 'proc',
    payload: { label: 'earlier-ts' },
  });

  const popped: string[] = [];
  let ev = scheduler.popNext();
  while (ev) {
    popped.push(ev.payload.label);
    ev = scheduler.popNext();
  }

  assert.deepEqual(popped, [
    'earlier-ts',
    'restock-high-priority',
    'arrived-first',
    'arrived-second',
  ]);
});

test('inventory updates correctly and rejects orders when stock is insufficient', () => {
  const project = createProjectFromTemplate('online_store', 'test-inv');
  const scenario = {
    ...project.model.scenarios[0],
    seed: '42',
    overrides: {
      initialStock: 20,
      totalOrders: 100,
      capacityPerHour: 10,
      failureProbability: 0,
    },
  };

  const result = runSimulation(project.model, scenario);
  assert.equal(result.status, 'completed');
  assert.equal(result.metrics.incomingOrders, 100);
  assert.equal(result.metrics.fulfilledOrders, 20);
  assert.equal(result.metrics.rejectedOrders, 80);
  assert.equal(result.metrics.failedPayments, 0);
  assert.equal(result.metrics.remainingInventory, 0);
  assert.equal(result.metrics.violationCount, 0);
});

test('payment failure probability handles both 0% and 100% deterministically', () => {
  const project = createProjectFromTemplate('online_store', 'test-pay');
  const allFail = runSimulation(project.model, {
    ...project.model.scenarios[0],
    seed: '99',
    overrides: { initialStock: 20, totalOrders: 30, failureProbability: 1 },
  });
  assert.equal(allFail.status, 'completed');
  assert.equal(allFail.metrics.fulfilledOrders, 0);
  assert.equal(allFail.metrics.failedPayments, 30);
  assert.equal(allFail.metrics.remainingInventory, 20);
  assert.equal(allFail.metrics.violationCount, 0);

  const partialFail = runSimulation(project.model, {
    ...project.model.scenarios[0],
    seed: '42',
    overrides: { initialStock: 20, totalOrders: 100, failureProbability: 0.05 },
  });
  assert.equal(partialFail.status, 'completed');
  assert.ok(
    partialFail.metrics.fulfilledOrders + partialFail.metrics.rejectedOrders + partialFail.metrics.failedPayments === 100
  );
  assert.equal(partialFail.metrics.remainingInventory, 20 - partialFail.metrics.fulfilledOrders);
});

test('rejects invalid probability parameters explicitly', () => {
  assert.equal(validateProbability(-0.01).valid, false);
  assert.equal(validateProbability(1.2).valid, false);
  assert.equal(validateProbability(Number.NaN).valid, false);
  assert.equal(validateProbability(0.05).valid, true);

  const rng = new SeededRng('abc');
  assert.throws(() => rng.sampleBernoulli(1.5), RangeError);
  assert.throws(() => rng.sampleBernoulli(-0.1), RangeError);
});

test('seeded reproducibility produces identical outcomes and events across repeated runs', () => {
  const project = createProjectFromTemplate('online_store', 'test-repro');
  const scenario = {
    ...project.model.scenarios[0],
    seed: 'store-seed-42',
    overrides: { initialStock: 50, totalOrders: 100, failureProbability: 0.25 },
  };

  const runA = runSimulation(project.model, scenario);
  const runB = runSimulation(project.model, scenario);

  assert.deepEqual(runA.metrics, runB.metrics);
  assert.deepEqual(runA.events, runB.events);
  assert.deepEqual(runA.violations, runB.violations);
  assert.equal(runA.assumptions.seedNumeric, runB.assumptions.seedNumeric);
});

test('detects deliberate negative-inventory invariant violation with full context', () => {
  const project = createProjectFromTemplate('oversell_violation', 'test-viol');
  const oversellScenario = project.model.scenarios[0];

  const result = runSimulation(project.model, oversellScenario);
  assert.equal(result.status, 'completed');
  assert.ok(result.metrics.minInventoryObserved < 0, 'inventory should drop below zero when oversell is enabled');
  assert.ok(result.violations.length > 0, 'invariant violations must be recorded');

  const first = result.violations[0];
  assert.equal(first.invariantId, 'inv-stock');
  assert.ok(first.triggerEventId.startsWith('evt-'));
  assert.ok(first.observedState.includes('inventory = -'));
  assert.equal(first.expectedCondition, 'Remaining inventory >= 0 units');
});

test('bounded expression evaluator blocks unsafe constructs and evaluates allowed logic', () => {
  const ok = evaluateBooleanExpression('inventory >= orderQty && !allowOversell', {
    inventory: 5,
    orderQty: 1,
    allowOversell: false,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.value, true);

  assert.equal(validateExpression('eval("1+1")').valid, false);
  assert.equal(validateExpression('window.alert(1)').valid, false);
  assert.equal(validateExpression('__proto__ == 1').valid, false);
  assert.equal(validateExpression('inventory = 5').valid, false);
  assert.equal(validateExpression('unknownVar > 0').valid, false);
  assert.equal(validateExpression('min(inventory, 10) >= 0').valid, true);
});

test('enforces simulation event resource limits without corrupting model', () => {
  const project = createProjectFromTemplate('online_store', 'test-limit');
  const limitedScenario = {
    ...project.model.scenarios[0],
    maxEvents: 25,
  };
  const result = runSimulation(project.model, limitedScenario);
  assert.equal(result.status, 'limit_reached');
  assert.ok(result.stopReason?.includes('event limit'));
  assert.equal(result.metrics.processedEventCount, 25);
});

test('interactive session supports pause, resume, step, and stop', () => {
  const project = createProjectFromTemplate('online_store', 'test-session');
  const session = createSimulationSession(project.model, project.model.scenarios[0]);

  const first = session.stepBatch(15);
  assert.equal(first.done, false);
  assert.equal(first.snapshot.metrics.processedEventCount, 15);

  session.pause();
  const whilePaused = session.stepBatch(15);
  assert.equal(whilePaused.snapshot.status, 'paused');
  assert.equal(whilePaused.snapshot.metrics.processedEventCount, 15);

  session.resume();
  const stopped = session.stop('User halted run');
  assert.equal(stopped.status, 'stopped');
  assert.equal(stopped.stopReason, 'User halted run');
});

test('invalid models are rejected before simulation execution', () => {
  const project = createProjectFromTemplate('online_store', 'test-invalid');
  const brokenModel = structuredClone(project.model);
  brokenModel.connections[0].targetPortId = 'settled_in'; // incompatible port type
  brokenModel.rules[0].expression = 'eval("bad")';

  const check = validateModel(brokenModel);
  assert.equal(check.valid, false);
  assert.ok(check.issues.some((i) => i.code === 'INCOMPATIBLE_CONNECTION'));
  assert.ok(check.issues.some((i) => i.code === 'INVALID_RULE_EXPRESSION'));

  const result = runSimulation(brokenModel, brokenModel.scenarios[0]);
  assert.equal(result.status, 'failed');
  assert.ok(result.errors.length >= 2);
});

test('project serialization, deserialization, and malformed file rejection', () => {
  const project = createProjectFromTemplate('online_store', 'test-persist');
  const json = serializeProject(project);
  const parsed = parseProjectJson(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.name, project.name);
    assert.equal(parsed.data.model.components.length, 5);
  }

  const malformed = parseProjectJson('{not valid json');
  assert.equal(malformed.ok, false);
  if (!malformed.ok) assert.equal(malformed.code, 'MALFORMED_JSON');

  const wrongVersion = parseProjectJson(JSON.stringify({ ...project, formatVersion: 99 }));
  assert.equal(wrongVersion.ok, false);
  if (!wrongVersion.ok) assert.equal(wrongVersion.code, 'UNSUPPORTED_VERSION');
});

test('integration adapters enforce permissions and isolate failures', () => {
  const project = createProjectFromTemplate('online_store', 'test-int');
  const denied = jsonProjectExportAdapter.execute(project, []);
  assert.equal(denied.ok, false);

  const exported = jsonProjectExportAdapter.execute(project, ['read_project', 'write_export']);
  assert.equal(exported.ok, true);
  assert.ok(exported.data);

  const imported = jsonProjectImportAdapter.execute(exported.data!, ['read_project']);
  assert.equal(imported.ok, true);

  const failedImport = jsonProjectImportAdapter.execute('broken', ['read_project']);
  assert.equal(failedImport.ok, false);

  const sim = runSimulation(project.model, project.model.scenarios[0]);
  const csv = csvEventHistoryExportAdapter.execute(sim, ['read_results', 'write_export']);
  assert.equal(csv.ok, true);
  assert.ok(csv.data?.startsWith('sequence,event_id,timestamp_hours'));
});

test('batch experiment summarizes completed runs accurately', () => {
  const project = createProjectFromTemplate('online_store', 'test-batch');
  const summary = runBatchExperiment(project.model, {
    ...project.model.scenarios[0],
    overrides: { initialStock: 50, totalOrders: 80, failureProbability: 0.1 },
  }, 15);
  assert.equal(summary.requestedRuns, 15);
  assert.equal(summary.completedRuns, 15);
  assert.equal(summary.excludedRuns, 0);
  assert.ok(summary.fulfilled.mean > 0);
  assert.ok(summary.fulfilled.min <= summary.fulfilled.max);
});

test('handles 10,000+ scheduled events cleanly well within 5s benchmark target', () => {
  const project = createProjectFromTemplate('online_store', 'test-perf');
  const start = Date.now();
  const res = runSimulation(
    project.model,
    {
      ...project.model.scenarios[0],
      maxEvents: 25000,
      maxTimeHours: 500,
      overrides: {
        initialStock: 2600,
        totalOrders: 2600,
        arrivalWindowHours: 26,
        capacityPerHour: 100,
        failureProbability: 0.05,
      },
    },
    { recordMaxEvents: 200 }
  );
  const elapsed = Date.now() - start;
  assert.equal(res.status, 'completed');
  assert.ok(res.metrics.processedEventCount >= 10000);
  assert.ok(elapsed < 5000, `Expected <5000ms, got ${elapsed}ms`);
});
