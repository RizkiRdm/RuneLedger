import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getStorageDisplayLabel,
  normalizeProjectsForStore,
} from '../repository';
import { createProjectFromTemplate } from '../../domain/templates';

test('getStorageDisplayLabel returns plain-English labels for every backend', () => {
  assert.equal(getStorageDisplayLabel('indexeddb').shortLabel, 'IndexedDB');
  assert.equal(getStorageDisplayLabel('sqlite-daemon').shortLabel, 'SQLite file');
  assert.equal(getStorageDisplayLabel('sqlite-tauri').shortLabel, 'SQLite file');
  assert.equal(getStorageDisplayLabel('localstorage').shortLabel, 'Browser storage');
});

test('normalizeProjectsForStore trims runs per scenario safely without mutating metadata', () => {
  const proj = createProjectFromTemplate('online_store', 'test-proj');
  const scenId = proj.model.scenarios[0].id;
  const fakeRuns = Array.from({ length: 8 }, (_, idx) => ({
    runId: `run-${idx}`,
  })) as unknown as (typeof proj.runsByScenario)[string];

  proj.runsByScenario[scenId] = fakeRuns;
  const normalized = normalizeProjectsForStore([proj], 3);
  assert.equal(normalized[0].id, 'test-proj');
  assert.equal(normalized[0].runsByScenario[scenId].length, 3);
  assert.equal(proj.runsByScenario[scenId].length, 8);
});
