/**
 * The d100 drop rules a task's Rewards rule never keeps, read face by face against the one d100,
 * and the Validation warning that names them.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { d100NeverGranted } from '../src/systems/gatheringD100Odds.js';
import { gatheringTaskReadiness } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';

const rule = (id, dropRate, extra = {}) => ({
  id,
  componentId: `c-${id}`,
  quantity: 1,
  dropRate,
  ...extra,
});
const task = (...dropRows) => ({ name: 'Forage', dropRows });
const under = (rewardSelectionMode, rewardLimit = 1) => ({
  rules: { rewardSelectionMode, rewardLimit },
});

describe('d100NeverGranted', () => {
  it('names a rule ranked below a commoner one under the highest-ranked rule', () => {
    assert.deepEqual(d100NeverGranted(task(rule('a', 90), rule('b', 5))), ['b']);
    assert.deepEqual(d100NeverGranted(task(rule('a', 5), rule('b', 90))), [], 'rarer first');
  });

  it('names the later of two equal chances, which always hit together', () => {
    assert.deepEqual(d100NeverGranted(task(rule('a', 10), rule('b', 10))), ['b']);
    assert.deepEqual(d100NeverGranted(task(rule('a', 10), rule('b', 10)), under('rarestDrop')), [
      'b',
    ]);
  });

  it('keeps a rule the limit still reaches', () => {
    const three = task(rule('a', 10), rule('b', 10), rule('c', 10));
    assert.deepEqual(d100NeverGranted(three, under('limitedDrops', 2)), ['c']);
    assert.deepEqual(d100NeverGranted(three, under('limitedRarestDrops', 3)), []);
  });

  it('names none under all successful drops, or the rarest drop over distinct chances', () => {
    const commonFirst = task(rule('a', 90), rule('b', 5));
    assert.deepEqual(d100NeverGranted(commonFirst, under('allDrops')), []);
    assert.deepEqual(d100NeverGranted(commonFirst, under('rarestDrop')), []);
  });

  it('leaves out a rule that never hits and a switched-off rule', () => {
    assert.deepEqual(d100NeverGranted(task(rule('a', 50), rule('b', 0))), [], '0% never hits');
    const off = task(rule('a', 90, { enabled: false }), rule('b', 5));
    assert.deepEqual(d100NeverGranted(off), [], 'a switched-off rule takes nothing');
  });

  it('reads the task’s flat modifier as the engine does', () => {
    // Two 0% rules never hit, until +20 lifts every face and both hit together.
    const zero = task(rule('a', 0), rule('b', 0));
    assert.deepEqual(d100NeverGranted(zero), []);
    assert.deepEqual(d100NeverGranted({ ...zero, gatheringModifier: 20 }), ['b']);
  });
});

describe('the never-granted Validation row', () => {
  const rowOf = (dropRows, rewardRules = null) =>
    gatheringTaskReadiness({ task: task(...dropRows), mode: 'd100', rewardRules }).rows.find(
      (entry) => entry.id === 'neverGranted'
    );

  it('warns on the Results group while a rule is never granted, and is absent otherwise', () => {
    assert.deepEqual(rowOf([rule('a', 90), rule('b', 5)]), {
      id: 'neverGranted',
      group: 'results',
      status: 'warn',
      ruleIds: ['b'],
    });
    assert.equal(rowOf([rule('a', 5), rule('b', 90)]), undefined);
    assert.equal(
      rowOf([rule('a', 90), rule('b', 5)], { rewardSelectionMode: 'allDrops' }),
      undefined
    );
  });

  it('applies to a d100 task only', () => {
    const { rows } = gatheringTaskReadiness({
      task: task(rule('a', 90), rule('b', 5)),
      mode: 'routed',
    });
    assert.equal(
      rows.some((entry) => entry.id === 'neverGranted'),
      false
    );
  });
});
