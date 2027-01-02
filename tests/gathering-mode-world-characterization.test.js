/**
 * Pins what every attempt of the mode-world fixture does through real composition and the real
 * engine, composed as the released build did before the system mode: outcome, awards, stamina and
 * node spend, the recorded resolution mode and the published hook payload, key order included.
 * The golden is the record of that build, which the election's equivalence replays.
 *
 * After an intended output change, regenerate with `UPDATE_GATHERING_MODE_WORLD_GOLDEN=1` and
 * review the diff of the golden; a regenerating run fails so it cannot pass for a check.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';

import { WORLD_CASES } from './fixtures/gatheringModeWorldCases.js';
import { runWorldAttempt, withoutOwnRewardSelection } from './helpers/gatheringModeWorld.js';

const GOLDEN_URL = new URL('fixtures/gatheringModeWorldGolden.json', import.meta.url);
const GOLDEN = JSON.parse(readFileSync(GOLDEN_URL, 'utf8'));
const regenerating = process.env.UPDATE_GATHERING_MODE_WORLD_GOLDEN === '1';
const regenerated = {};

for (const [index, worldCase] of WORLD_CASES.entries()) {
  test(`gathering mode world is pinned: ${worldCase.label}`, async () => {
    regenerated[worldCase.label] = [];
    for (const [position, attempt] of worldCase.attempts.entries()) {
      const result = await runWorldAttempt(worldCase, attempt, index, { released: true });
      const text = JSON.stringify(result);
      regenerated[worldCase.label].push(text);
      if (regenerating) continue;
      // The golden is the released record; its tasks' own reward selection is retired at 1.41.0.
      const recorded = GOLDEN[worldCase.label]?.[position];
      const expected = recorded && JSON.stringify(withoutOwnRewardSelection(JSON.parse(recorded)));
      const label = `${worldCase.label}: ${attempt.taskId}${attempt.timed ? ', timed' : ''}`;
      assert.deepEqual(JSON.parse(text), JSON.parse(expected ?? 'null'), label);
      assert.equal(text, expected, `${label}: key order`);
    }
  });
}

test('the mode-world golden holds exactly the cases of the fixture', () => {
  if (regenerating) writeFileSync(GOLDEN_URL, `${JSON.stringify(regenerated, null, 2)}\n`);
  assert.equal(
    regenerating,
    false,
    'golden regenerated: review its diff, then run again without it'
  );
  assert.deepEqual(Object.keys(GOLDEN), Object.keys(regenerated));
  for (const [label, attempts] of Object.entries(regenerated)) {
    assert.equal(GOLDEN[label].length, attempts.length, label);
  }
});

test('the released record loses its default reward selection, and a regenerated one is kept', () => {
  const published = (task) => ({ published: [{ task }, { actor: 'a' }] });
  const released = published({ id: 't', itemSelectionMode: 'highestRankedDrop' });
  assert.deepEqual(withoutOwnRewardSelection(released), published({ id: 't' }));
  assert.deepEqual(withoutOwnRewardSelection(published({ id: 't' })), published({ id: 't' }));
  assert.throws(() => withoutOwnRewardSelection(published({ itemSelectionMode: 'allDrops' })));
});
