/**
 * A start whose dice amount this character cannot roll is refused before it spends anything: no
 * consumed item, no stamina and no run, for a d100 drop row, a d100 task's Failure set and a
 * Simple result. The same task starts for a character whose roll data totals it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BAIT, consumedWorld } from './helpers/gatheringConsumedWorld.js';
import { countingRoll, withRoll } from './helpers/seededRoll.js';

const FORMULA = '@abilities.str.mod + 1';
const WEAK = { abilities: { str: { mod: 'weak' } } };
const STRONG = { abilities: { str: { mod: 2 } } };

/** Each place a dice amount is authored, written onto the stored task. */
const PLACES = {
  'a d100 drop row': {
    options: {},
    author(task) {
      task.dropRows[0].quantityFormula = FORMULA;
    },
  },
  "a d100 task's Failure set": {
    options: {},
    author(task) {
      task.resultGroups = [
        {
          id: 'failure',
          name: 'Failure',
          role: 'failure',
          results: [
            { id: 'scrap', componentId: 'comp-ore', quantity: 1, quantityFormula: FORMULA },
          ],
        },
      ];
    },
  },
  'a Simple result': {
    options: { passes: true, mode: 'simple' },
    author(task) {
      task.resultGroups[0].results[0].quantityFormula = FORMULA;
    },
  },
};

/** A world whose start consumes one bait, with `place`'s dice amount and `rollData`. */
function world(place, rollData) {
  const built = consumedWorld({
    requirements: [{ options: [{ quantity: 1, match: BAIT }] }],
    items: [{ id: 'bait', quantity: 2, componentId: 'comp-bait' }],
    ...PLACES[place].options,
  });
  PLACES[place].author(built.task());
  built.world.actor.getRollData = () => rollData;
  return built;
}

/** `fn` as a test body run under a fresh counting `Roll`. */
const rolling = (fn) => () => withRoll(countingRoll().Roll, fn);

for (const place of Object.keys(PLACES)) {
  describe(`a dice amount on ${place}`, () => {
    it(
      'this character cannot roll refuses the start before anything is spent',
      rolling(async () => {
        const built = world(place, WEAK);
        const [bait] = built.world.actor.items;

        const refused = await built.start();

        assert.equal(refused.accepted, false);
        const [reason] = refused.blockedReasons;
        assert.equal(reason.code, 'TASK_MISCONFIGURED');
        assert.equal(reason.data.errors.length, 1);
        assert.match(reason.data.errors[0], /cannot be rolled for this character$/);
        assert.equal(built.quantity(bait), 2, 'no bait was consumed');
        assert.equal(built.stamina().current, 10, 'no stamina was spent');
        assert.equal(built.world.runManager.getActiveRuns(built.world.actor).length, 0);
      })
    );

    it(
      'starts for a character who can roll it',
      rolling(async () => {
        const built = world(place, STRONG);
        const started = await built.start();
        assert.equal(started.accepted, true, JSON.stringify(started.blockedReasons));
        assert.equal(built.quantity(built.world.actor.items[0]), 1);
      })
    );
  });
}
