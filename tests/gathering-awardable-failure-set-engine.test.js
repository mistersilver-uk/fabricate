/**
 * A held Failure set refuses a start, for an amount this character cannot roll, only where the
 * engine awards it: a Simple task whose check is on and a d100 task, each while results on
 * failure are on. Under the policy `never`, with Simple's check off and in a Routed task, the set
 * is never awarded, so its amount refuses nothing and the attempt starts.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gatheringAwardableSets } from '../src/systems/gatheringAmountRefusal.js';

import { BAIT, consumedWorld } from './helpers/gatheringConsumedWorld.js';
import { countingRoll, withRoll } from './helpers/seededRoll.js';

const FORMULA = '@abilities.str.mod + 1';
const WEAK = { abilities: { str: { mod: 'weak' } } };
const FAILURE = {
  id: 'failure',
  name: 'Failure',
  role: 'failure',
  results: [{ id: 'scrap', componentId: 'comp-ore', quantity: 1, quantityFormula: FORMULA }],
};

/** A start in `mode` (d100 without a check) under `failureResultPolicy`, the task holding the
 *  Failure set, with the check switched `enabled`. */
async function start({ mode = null, failureResultPolicy, enabled = true }) {
  const built = consumedWorld({
    requirements: [{ options: [{ quantity: 1, match: BAIT }] }],
    items: [{ id: 'bait', quantity: 2, componentId: 'comp-bait' }],
    ...(mode && { passes: true, mode }),
    check: { enabled },
    policy: { failureResultPolicy },
  });
  const task = built.task();
  task.resultGroups = [...(task.resultGroups ?? []), structuredClone(FAILURE)];
  built.world.actor.getRollData = () => WEAK;
  return withRoll(countingRoll().Roll, () => built.start());
}

const refusedFor = (started) =>
  started.accepted === false && started.blockedReasons[0]?.code === 'TASK_MISCONFIGURED';

describe('a held Failure set whose amount this character cannot roll', () => {
  it('refuses a Simple start while the check and results on failure are on', async () => {
    assert.equal(
      refusedFor(await start({ mode: 'simple', failureResultPolicy: 'perRecord' })),
      true
    );
  });

  it('refuses a d100 start while results on failure are on', async () => {
    assert.equal(refusedFor(await start({ failureResultPolicy: 'perRecord' })), true);
  });

  it('starts while results on failure are off, in Simple and d100', async () => {
    for (const mode of ['simple', null]) {
      const started = await start({ mode, failureResultPolicy: 'never' });
      assert.equal(started.accepted, true, `${mode ?? 'd100'}: ${JSON.stringify(started)}`);
    }
  });

  it('starts a Simple task whose check is off, which awards no Failure set', async () => {
    const started = await start({
      mode: 'simple',
      failureResultPolicy: 'perRecord',
      enabled: false,
    });
    assert.equal(started.accepted, true, JSON.stringify(started.blockedReasons));
  });

  it('starts a Routed task, whose outcomes route and never read the Failure set', async () => {
    const started = await start({ mode: 'routed', failureResultPolicy: 'perRecord' });
    assert.equal(started.accepted, true, JSON.stringify(started.blockedReasons));
  });
});

describe('the sets a task can award', () => {
  const task = (resolutionMode, checkEnabled = true) => ({
    resolutionMode,
    checkEnabled,
    resultGroups: [{ id: 'win', results: [] }, FAILURE],
  });
  const ids = (sets) => sets.map((set) => set.id ?? 'drops');

  it('hold the Failure set only for a rolling Simple task or d100, while it is awarded', () => {
    for (const [label, held, expected] of [
      ['simple', task('simple'), ['win', 'failure']],
      ['simple, check off', task('simple', false), ['win']],
      ['routed', task('routed'), ['win']],
      ['d100', task('d100'), ['drops', 'failure']],
    ]) {
      assert.deepEqual(ids(gatheringAwardableSets(held)), expected, label);
      assert.deepEqual(
        ids(gatheringAwardableSets(held, { failureAwards: false })),
        expected.filter((id) => id !== 'failure'),
        `${label}, results on failure off`
      );
    }
  });
});
