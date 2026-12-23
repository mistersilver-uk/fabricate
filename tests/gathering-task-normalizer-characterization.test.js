/**
 * Pins the output of the three gathering-task whitelist rebuilds (store projection, library read,
 * runtime projection) on every case of the shared fixture, key order included.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { ALL_CASES } from './fixtures/gatheringTaskNormalizerCases.js';
import { projectGatheringTask } from './helpers/gatheringTaskProjections.js';

const GOLDEN = JSON.parse(
  readFileSync(new URL('fixtures/gatheringTaskNormalizerGolden.json', import.meta.url), 'utf8')
);

for (const { label, task, fallbackId } of ALL_CASES) {
  test(`gathering task projections are pinned: ${label}`, async () => {
    const actual = await projectGatheringTask(task);
    if (fallbackId) {
      assert.ok(actual.store.id.length > 0, 'the store mints a random id');
      actual.store.id = 'RANDOM';
    }
    const expected = GOLDEN[label];
    for (const key of ['store', 'library', 'runtime']) {
      assert.deepEqual(actual[key], expected[key], `${label}: ${key}`);
      assert.equal(
        JSON.stringify(actual[key]),
        JSON.stringify(expected[key]),
        `${label}: ${key} key order`
      );
    }
  });
}
