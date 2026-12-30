import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createProjectFromTemplate } from '../../domain/templates';
import { compilePlaybackTimeline, getFrameIntervalMs } from '../playback';
import { runSimulation } from '../simulator';

describe('compilePlaybackTimeline', () => {
  it('always starts at the Demand Source node and settles at exact final engine metrics', () => {
    const project = createProjectFromTemplate('online_store', 'test-playback-1');
    const scenario = project.model.scenarios[0];
    const result = runSimulation(project.model, scenario);

    const timeline = compilePlaybackTimeline(project.model, result);

    assert.ok(timeline.frames.length >= 3, 'expected multi-frame timeline');
    const demandNode = project.model.components.find((c) => c.type === 'demand_source')!;
    assert.deepEqual(timeline.frames[0].activeComponentIds, [demandNode.id]);
    assert.equal(timeline.frames[0].timestampHours, 0);
    assert.equal(timeline.frames[0].counters.processed, 0);

    const last = timeline.frames[timeline.frames.length - 1];
    assert.deepEqual(last.counters, {
      processed: result.metrics.processedEventCount,
      fulfilled: result.metrics.fulfilledOrders,
      rejected: result.metrics.rejectedOrders,
      paymentFailed: result.metrics.failedPayments,
      inventoryRemaining: result.metrics.remainingInventory,
      violations: result.metrics.violationCount,
    });
  });

  it('preserves early invariant violation frames in the oversell fixture', () => {
    const project = createProjectFromTemplate('oversell_violation', 'test-playback-viol');
    const result = runSimulation(project.model, project.model.scenarios[0]);

    const timeline = compilePlaybackTimeline(project.model, result);
    const hasViolationFrame = timeline.frames.some((f) => f.outcome === 'violation');

    assert.equal(result.violations.length > 0, true);
    assert.equal(hasViolationFrame, true);
    assert.equal(timeline.finalCounters.violations, result.metrics.violationCount);
  });

  it('scales frame interval cleanly with 1x, 2x, and 4x speed multipliers', () => {
    const slow = getFrameIntervalMs(1, 40);
    const medium = getFrameIntervalMs(2, 40);
    const fast = getFrameIntervalMs(4, 40);

    assert.ok(slow > medium, '1x should be slower than 2x');
    assert.ok(medium > fast, '2x should be slower than 4x');
    assert.ok(fast >= 45, 'frame interval must stay bounded for smooth rendering');
  });
});
