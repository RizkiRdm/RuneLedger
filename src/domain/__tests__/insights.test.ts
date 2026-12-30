import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectFromTemplate } from '../templates';
import { buildComparisonTakeaway, buildRunTakeaway } from '../insights';
import { runSimulation } from '../../engine/simulator';

test('launch_spike demand wave concentrates peak orders in the launch window', () => {
  const project = createProjectFromTemplate('high_capacity', 'test-launch-wave');
  const steadyScenario = {
    ...project.model.scenarios[0],
    seed: '42',
    overrides: { arrivalWindowHours: 10, arrivalPattern: 'uniform' as const },
  };
  const spikeScenario = {
    ...project.model.scenarios[0],
    seed: '42',
    overrides: { arrivalWindowHours: 10, arrivalPattern: 'launch_spike' as const },
  };

  const steady = runSimulation(project.model, steadyScenario);
  const spike = runSimulation(project.model, spikeScenario);

  assert.equal(steady.status, 'completed');
  assert.equal(spike.status, 'completed');
  // Peak surge during hours 2-4 creates a dramatically higher single-hour arrival spike than steady uniform
  assert.ok(
    spike.metrics.peakOrdersInHour > steady.metrics.peakOrdersInHour * 2,
    `expected spike peak (${spike.metrics.peakOrdersInHour}) > 2x steady peak (${steady.metrics.peakOrdersInHour})`
  );
});

test('buildRunTakeaway accurately summarizes stockout, violation, and healthy runs', () => {
  const baselineProj = createProjectFromTemplate('online_store', 'takeaway-base');
  const baselineRes = runSimulation(baselineProj.model, baselineProj.model.scenarios[0]);
  const baseTakeaway = buildRunTakeaway(baselineRes);
  assert.equal(baseTakeaway.tone, 'warning');
  assert.match(baseTakeaway.headline, /missed sale/i);

  const violProj = createProjectFromTemplate('oversell_violation', 'takeaway-viol');
  const violRes = runSimulation(violProj.model, violProj.model.scenarios[0]);
  const violTakeaway = buildRunTakeaway(violRes);
  assert.equal(violTakeaway.tone, 'danger');
  assert.match(violTakeaway.headline, /rule violation/i);

  const healthyProj = createProjectFromTemplate('high_capacity', 'takeaway-healthy');
  const healthyRes = runSimulation(healthyProj.model, healthyProj.model.scenarios[0]);
  const healthyTakeaway = buildRunTakeaway(healthyRes);
  assert.equal(healthyTakeaway.tone, 'ok');
  assert.match(healthyTakeaway.headline, /Healthy run/i);
});

test('buildComparisonTakeaway highlights safety over broken-rule revenue and margin leaders', () => {
  const baseProj = createProjectFromTemplate('online_store', 'cmp-base');
  const resA = runSimulation(baseProj.model, baseProj.model.scenarios[0]);
  const resB = runSimulation(baseProj.model, baseProj.model.scenarios[1]);
  const cmp = buildComparisonTakeaway('Baseline', resA, 'Higher Stock', resB);
  assert.ok(cmp);
  assert.match(cmp.headline, /Higher Stock leads/i);

  const violProj = createProjectFromTemplate('oversell_violation', 'cmp-viol');
  const resBad = runSimulation(violProj.model, violProj.model.scenarios[0]);
  const cmpViol = buildComparisonTakeaway('Safe', resA, 'Oversell', resBad);
  assert.ok(cmpViol);
  assert.match(cmpViol.headline, /Safe is safer/i);
});
