/** An iterative action's Action Difficulty (`resolution-modes` § Iterative Check Slot, D-2). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  difficultyField,
  dormantDifficulty,
  resolveActionDifficulty,
} from '../src/systems/iterative/actionDifficulty.js';

const TIERS = [
  { id: 'easy', name: 'Easy', dc: -2, adjustment: null, successes: null },
  { id: 'hard', name: 'Hard', dc: 5, adjustment: null, successes: null },
  { id: 'brutal', name: '', dc: 10, adjustment: null, successes: null },
];

/** A relative routed check over a fixed DC; `evaluation` swaps what a custom value is read from. */
const routedCheck = (evaluation = null) => ({
  type: 'relative',
  rollFormula: '1d20',
  dc: 12,
  tiers: structuredClone(TIERS),
  relativeOutcomes: [{ id: 'pass', name: 'Pass', success: true, dc: 0 }],
  ...(evaluation && { evaluation }),
});
const ROUTED = routedCheck();
const ATTRIBUTE = { product: 'sum', target: { source: 'attribute', adjustmentKind: 'add' } };
const COUNT = { product: 'count' };

const hammer = (difficulty = null) => ({
  id: 'hammer',
  label: 'Hammer',
  ...(difficulty && { difficulty }),
});
const recipe = ({ checkTierId = null, overrides } = {}) => ({
  id: 'blade',
  checkTierId,
  iterative: { counters: [], ...(overrides && { actionDifficulty: overrides }) },
});
const resolve = (action, recipeLike = recipe(), options = {}, routed = ROUTED) =>
  resolveActionDifficulty({ routed, recipe: recipeLike, action }, options);

describe('the difficulty field', () => {
  it('reads dc over a fixed target, adjustment over a character value and successes under a count', () => {
    assert.equal(difficultyField(ROUTED), 'dc');
    assert.equal(difficultyField(routedCheck(ATTRIBUTE)), 'adjustment');
    assert.equal(difficultyField(routedCheck(COUNT)), 'successes');
  });
});

describe('resolveActionDifficulty', () => {
  it('answers the system default with no pick, no Check tier and no override', () => {
    assert.deepEqual(resolve(hammer()), {
      source: 'system',
      tierId: null,
      custom: null,
      label: null,
    });
  });

  it('answers the recipe Check tier for an action with no pick', () => {
    assert.deepEqual(resolve(hammer(), recipe({ checkTierId: 'hard' })), {
      source: 'recipeTier',
      tierId: 'hard',
      custom: null,
      label: 'Hard',
    });
  });

  it('answers the action’s own tier pick over the recipe Check tier', () => {
    assert.deepEqual(resolve(hammer({ tierId: 'easy' }), recipe({ checkTierId: 'hard' })), {
      source: 'action',
      tierId: 'easy',
      custom: null,
      label: 'Easy',
    });
  });

  it('answers the action’s own custom pick over the recipe Check tier', () => {
    assert.deepEqual(resolve(hammer({ dc: 18 }), recipe({ checkTierId: 'hard' })), {
      source: 'action',
      tierId: null,
      custom: { field: 'dc', value: 18 },
      label: null,
    });
  });

  it('answers the recipe override over the action’s pick and the Check tier', () => {
    const overrides = [{ actionId: 'hammer', difficulty: { tierId: 'brutal' } }];
    const resolved = resolve(
      hammer({ tierId: 'easy' }),
      recipe({ checkTierId: 'hard', overrides })
    );
    assert.deepEqual(resolved, {
      source: 'recipe',
      tierId: 'brutal',
      custom: null,
      label: 'brutal',
    });
    const custom = [{ actionId: 'hammer', difficulty: { dc: 3 } }];
    assert.deepEqual(resolve(hammer({ tierId: 'easy' }), recipe({ overrides: custom })).custom, {
      field: 'dc',
      value: 3,
    });
  });

  it('forces the default for an empty override, whatever the action picks', () => {
    const overrides = [{ actionId: 'hammer', difficulty: {} }];
    const resolved = resolve(
      hammer({ tierId: 'easy' }),
      recipe({ checkTierId: 'hard', overrides })
    );
    assert.deepEqual(resolved, { source: 'recipe', tierId: null, custom: null, label: null });
  });

  it('reads only the override naming this action', () => {
    const overrides = [{ actionId: 'stoke', difficulty: { tierId: 'brutal' } }];
    assert.equal(resolve(hammer({ tierId: 'easy' }), recipe({ overrides })).tierId, 'easy');
  });

  it('skips the override withoutOverride, so the action’s own difficulty answers', () => {
    const overrides = [{ actionId: 'hammer', difficulty: { tierId: 'brutal' } }];
    const options = { withoutOverride: true };
    const withPick = resolve(hammer({ tierId: 'easy' }), recipe({ overrides }), options);
    assert.deepEqual([withPick.source, withPick.tierId], ['action', 'easy']);
    const bare = resolve(hammer(), recipe({ checkTierId: 'hard', overrides }), options);
    assert.deepEqual([bare.source, bare.tierId], ['recipeTier', 'hard']);
  });

  it('lets a dangling action tierId fall through to the Check tier, or to its custom value', () => {
    const dangling = resolve(hammer({ tierId: 'gone' }), recipe({ checkTierId: 'hard' }));
    assert.deepEqual([dangling.source, dangling.tierId], ['recipeTier', 'hard']);
    const withValue = resolve(hammer({ tierId: 'gone', dc: 7 }));
    assert.deepEqual(withValue.custom, { field: 'dc', value: 7 });
  });

  it('falls back to the default for a dangling override, never to the action’s pick', () => {
    const overrides = [{ actionId: 'hammer', difficulty: { tierId: 'gone' } }];
    const resolved = resolve(hammer({ tierId: 'easy' }), recipe({ overrides }));
    assert.deepEqual([resolved.source, resolved.tierId], ['recipe', null]);
  });

  it('reads the custom value for the evaluation’s own field', () => {
    const pick = { dc: 18, adjustment: 2, successes: 3 };
    assert.deepEqual(resolve(hammer(pick)).custom, { field: 'dc', value: 18 });
    const attribute = resolve(hammer(pick), recipe(), {}, routedCheck(ATTRIBUTE));
    assert.deepEqual(attribute.custom, { field: 'adjustment', value: 2 });
    const count = resolve(hammer(pick), recipe(), {}, routedCheck(COUNT));
    assert.deepEqual(count.custom, { field: 'successes', value: 3 });
  });

  it('ignores a Dormant Override: a custom value for another field is no pick', () => {
    const resolved = resolve(hammer({ adjustment: 2 }), recipe({ checkTierId: 'hard' }));
    assert.deepEqual([resolved.source, resolved.tierId], ['recipeTier', 'hard']);
  });

  it('answers system on a fixed routed check, or none, whatever is picked', () => {
    const fixed = { ...ROUTED, type: 'fixed' };
    const overrides = [{ actionId: 'hammer', difficulty: { tierId: 'brutal' } }];
    const everything = recipe({ checkTierId: 'hard', overrides });
    assert.equal(resolve(hammer({ tierId: 'easy' }), everything, {}, fixed).source, 'system');
    assert.equal(resolve(hammer({ tierId: 'easy' }), everything, {}, null).source, 'system');
  });
});

describe('dormantDifficulty', () => {
  it('names each kept custom value the evaluation does not read, and never the active one', () => {
    const sel = { tierId: 'easy', dc: 18, adjustment: 2 };
    assert.deepEqual(dormantDifficulty(sel, ROUTED), [{ field: 'adjustment', value: 2 }]);
    assert.deepEqual(dormantDifficulty(sel, routedCheck(ATTRIBUTE)), [{ field: 'dc', value: 18 }]);
    assert.deepEqual(dormantDifficulty({ dc: 18 }, ROUTED), []);
    assert.deepEqual(dormantDifficulty(undefined, ROUTED), []);
  });
});
