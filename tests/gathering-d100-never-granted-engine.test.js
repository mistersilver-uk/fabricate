/**
 * `d100NeverGranted` read as the engine reads an attempt: the task's modifier moving each rule's
 * effective chance in the rarest modes, the failure rule's faces granting nothing, every face to
 * 100 read, and every never-granted rule returned. The Validation sentence names its rule or counts
 * them, and its View goes to the first such rule.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { d100NeverGranted } from '../src/systems/gatheringD100Odds.js';
import {
  dropRuleTarget,
  gatheringTaskValidation,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';

const rule = (id, dropRate) => ({ id, componentId: `c-${id}`, quantity: 1, dropRate });
const task = (...dropRows) => ({ name: 'Forage', dropRows });
const rarest = { rules: { rewardSelectionMode: 'rarestDrop' } };
const VALIDATION = 'FABRICATE.Admin.Manager.Environment.Tasks.Validation';
// The key, then each slot as `name=value`, so the assertions read keys and slots, never English.
const SLOTS = '|name={name}|count={count}';
const text = (key) => key + SLOTS;

describe('d100NeverGranted as the engine settles an attempt', () => {
  it('reads the task modifier into each rule’s chance, which the rarest modes compare', () => {
    // +10 lifts both past 100, so they tie and the first ranked, A, is always kept.
    const lifted = { ...task(rule('a', 95), rule('b', 92)), gatheringModifier: 10 };
    assert.deepEqual(d100NeverGranted(lifted, rarest), ['b']);
  });

  it('grants nothing on a face the failure rule fails', () => {
    const system = {
      gatheringCraftingCheck: { d100: { failureRule: 'threshold', failureBelow: 51 } },
    };
    const pair = task(rule('a', 50), rule('b', 99));
    assert.deepEqual(d100NeverGranted(pair, rarest), [], 'faces below 51 grant B alone');
    assert.deepEqual(d100NeverGranted(pair, { ...rarest, system }), ['b']);
  });

  it('reads face 100, where a 1% rule behind a commoner one hits', () => {
    assert.deepEqual(d100NeverGranted(task(rule('a', 90), rule('b', 1))), ['b']);
  });

  it('returns every never-granted rule', () => {
    assert.deepEqual(d100NeverGranted(task(rule('a', 90), rule('b', 5), rule('c', 20))), [
      'b',
      'c',
    ]);
  });
});

describe('the never-granted Validation sentence', () => {
  const warningOf = (dropRows, extra = {}) =>
    gatheringTaskValidation(
      { task: task(...dropRows), mode: 'd100', ...extra },
      text
    ).warnings.find((row) => row.id === 'neverGranted');

  it('names the one rule by its component, and goes to its row', () => {
    const row = warningOf([rule('a', 90), rule('b', 5)], {
      managedItemOptions: [{ id: 'c-b', name: 'Ore' }],
    });
    assert.equal(row.title, `${VALIDATION}.NeverGrantedOne` + SLOTS.replace('{name}', 'Ore'));
    assert.deepEqual([row.target, row.focusTarget], ['results', dropRuleTarget('b')]);
  });

  it('reads the failure rule from the gathering check the editor hands it', () => {
    const pair = [rule('a', 50), rule('b', 99)];
    const read = (gatheringCheck) =>
      warningOf(pair, { rewardSelectionMode: 'rarestDrop', gatheringCheck });
    assert.equal(read({ d100: { failureRule: 'none' } }), undefined);
    const row = read({ d100: { failureRule: 'threshold', failureBelow: 51 } });
    assert.equal(row.focusTarget, dropRuleTarget('b'));
  });

  it('counts several rules, and goes to the first', () => {
    const row = warningOf([rule('a', 90), rule('b', 5), rule('c', 20)]);
    assert.equal(row.title, `${VALIDATION}.NeverGrantedSeveral` + SLOTS.replace('{count}', '2'));
    assert.equal(row.focusTarget, dropRuleTarget('b'));
  });
});
