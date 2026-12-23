/**
 * Pins the output of the three gathering-task whitelist rebuilds (store projection, library read,
 * runtime projection) on every case of the shared fixture, key order included. The environment's
 * drop-rate adjustment and node pool are covered by the environment-composition and economy suites.
 *
 * After an intended output change, regenerate with `UPDATE_GATHERING_TASK_GOLDEN=1` and review the
 * diff of the golden; a regenerating run fails so it cannot pass for a check.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';

import { ALL_CASES } from './fixtures/gatheringTaskNormalizerCases.js';
import { projectGatheringTask } from './helpers/gatheringTaskProjections.js';

const GOLDEN_URL = new URL('fixtures/gatheringTaskNormalizerGolden.json', import.meta.url);
const GOLDEN = JSON.parse(readFileSync(GOLDEN_URL, 'utf8'));
const regenerating = process.env.UPDATE_GATHERING_TASK_GOLDEN === '1';
const regenerated = {};

for (const { label, task, fallbackId } of ALL_CASES) {
  test(`gathering task projections are pinned: ${label}`, async () => {
    const actual = await projectGatheringTask(task);
    if (fallbackId) {
      assert.ok(actual.store.id.length > 0, 'the store mints a random id');
      actual.store.id = 'RANDOM';
    }
    regenerated[label] = {};
    for (const key of ['store', 'library', 'runtime']) {
      const text = JSON.stringify(actual[key]);
      regenerated[label][key] = text;
      if (regenerating) continue;
      assert.deepEqual(actual[key], JSON.parse(GOLDEN[label][key]), `${label}: ${key}`);
      assert.equal(text, GOLDEN[label][key], `${label}: ${key} key order`);
    }
  });
}

test('the golden holds exactly the cases of the fixture', () => {
  if (regenerating) writeFileSync(GOLDEN_URL, `${JSON.stringify(regenerated, null, 2)}\n`);
  assert.equal(
    regenerating,
    false,
    'golden regenerated: review its diff, then run again without it'
  );
  assert.deepEqual(Object.keys(GOLDEN), Object.keys(regenerated));
});
