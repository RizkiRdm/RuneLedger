import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectFromTemplate } from '../../domain/templates';
import { runSimulation } from '../simulator';
import {
  buildTokenJourneysForEvent,
  compileTokenJuiceTimeline,
  MAX_ACTIVE_TOKENS,
} from '../tokenJourneys';

test('buildTokenJourneysForEvent produces bounded tokens and ledger reward ticks for fulfilled events', () => {
  const proj = createProjectFromTemplate('online_store', 'juice-test');
  const invComp = proj.model.components.find((c) => c.type === 'inventory');
  assert.ok(invComp);

  const built = buildTokenJourneysForEvent(proj.model, {
    eventId: 'ev-42',
    componentId: invComp.id,
    outcome: 'fulfilled',
    timestampHours: 1.5,
    unitMargin: 25,
    queueEstimate: 2,
  });

  assert.ok(built.tokens.length >= 1);
  assert.ok(built.tokens.length <= MAX_ACTIVE_TOKENS);
  assert.ok(built.pulses.some((p) => p.kind === 'fulfilled' && p.tickText === '+$25'));
});

test('buildTokenJourneysForEvent flags violation pulse with Rule break text', () => {
  const proj = createProjectFromTemplate('oversell_violation', 'juice-violation');
  const invComp = proj.model.components.find((c) => c.type === 'inventory');
  assert.ok(invComp);

  const built = buildTokenJourneysForEvent(proj.model, {
    eventId: 'ev-v1',
    componentId: invComp.id,
    outcome: 'violation',
    timestampHours: 2.0,
    unitMargin: 10,
    queueEstimate: 4,
  });

  assert.ok(built.tokens.some((t) => t.isViolation));
  assert.ok(built.pulses.some((p) => p.kind === 'violation' && p.tickText === 'Rule break!'));
});

test('compileTokenJuiceTimeline returns deterministic bounded frames matching frameCount', () => {
  const proj = createProjectFromTemplate('online_store', 'juice-timeline');
  const result = runSimulation(proj.model, proj.model.scenarios[0]);
  const frames = compileTokenJuiceTimeline(proj.model, result, 18);

  assert.equal(frames.length, 18);
  assert.equal(frames[0].frameIndex, 0);
  assert.equal(frames[17].frameIndex, 17);
});
