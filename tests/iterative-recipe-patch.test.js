/**
 * The recipe iterative patch (issue 3169): the write shapes the counters, step, action
 * difficulty and requirements cards stage on a recipe whose `iterative` may be absent.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { prerequisiteIdsPatch } from '../src/ui/svelte/apps/manager/iterative/prerequisitePicks.js';
import { iterativePatch } from '../src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipePatch.js';

const countersWrite = (recipe, counters) => iterativePatch(recipe, { counters });
const stepWrite = (recipe, step) => iterativePatch(recipe, { step });
const difficultyWrite = (recipe, actionDifficulty) => iterativePatch(recipe, { actionDifficulty });
const requirementsWrite = (recipe, ids) =>
  iterativePatch(recipe, { prerequisiteIds: undefined, ...prerequisiteIdsPatch(ids) });

const HELD = Object.freeze({
  iterative: {
    counters: [{ counterId: 'heat', start: 0 }],
    step: { actions: { mode: 'all' } },
    prerequisiteIds: ['trained'],
  },
});

test('a card write replaces its own key and keeps the rest of iterative', () => {
  const counters = [{ counterId: 'slag', start: 1 }];
  assert.deepEqual(countersWrite(HELD, counters), {
    iterative: { ...HELD.iterative, counters },
  });
  assert.deepEqual(stepWrite(HELD, { rest: 3 }), {
    iterative: { ...HELD.iterative, step: { rest: 3 } },
  });
  const actionDifficulty = [{ actionId: 'strike', difficulty: { dc: 12 } }];
  assert.deepEqual(difficultyWrite(HELD, actionDifficulty), {
    iterative: { ...HELD.iterative, actionDifficulty },
  });
});

test('a recipe with no iterative starts from no counters', () => {
  for (const recipe of [null, undefined, {}]) {
    assert.deepEqual(stepWrite(recipe, { rest: 1 }), {
      iterative: { counters: [], step: { rest: 1 } },
    });
  }
});

test('requirements write the ids, and an empty list drops the key', () => {
  assert.deepEqual(requirementsWrite(HELD, ['adept']).iterative.prerequisiteIds, ['adept']);
  const cleared = requirementsWrite(HELD, []).iterative;
  assert.ok(!('prerequisiteIds' in cleared));
  assert.deepEqual(cleared, { counters: HELD.iterative.counters, step: HELD.iterative.step });
  assert.deepEqual(requirementsWrite(null, ['adept']), {
    iterative: { counters: [], prerequisiteIds: ['adept'] },
  });
});

test('only an undefined field deletes its key; null and an empty list are kept', () => {
  assert.deepEqual(iterativePatch(HELD, { step: null, counters: [], prerequisiteIds: undefined }), {
    iterative: { counters: [], step: null },
  });
  assert.deepEqual(iterativePatch(null, {}), { iterative: { counters: [] } });
});

test('the patch copies iterative and never edits the recipe it reads', () => {
  const recipe = structuredClone(HELD);
  iterativePatch(recipe, { step: { rest: 9 }, prerequisiteIds: undefined });
  assert.deepEqual(recipe, HELD);
});
