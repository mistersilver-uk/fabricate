/**
 * A d100 task's held Failure set where nothing can fail: the real start gate and the editor's
 * readiness read one table of cases, so a row the gate still refuses is never hidden in the editor,
 * and the editor never warns of a row no attempt reads.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createGatheringResultCreator } from '../src/gatheringResultCreation.js';
import { ActorPropertyCoinSpender } from '../src/systems/CoinSpenders.js';
import { startConfigurationRefusal } from '../src/systems/gatheringStartRefusal.js';
import { validateTaskConfiguration } from '../src/systems/gatheringTaskValidation.js';
import { HELD_FAILURE_TARGET } from '../src/ui/svelte/apps/manager/gathering-task/gatheringFailureReadiness.js';
import { gatheringTaskValidation } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { taskResultSetErrors } from '../src/ui/svelte/stores/adminGatheringResultValidation.js';

import { LADDER, purseActor } from './helpers/gatheringCurrencyWorld.js';
import { gatheringFixture } from './helpers/real-gathering-attempt.js';

const HERB = { id: 'herb', name: 'Herb' };
const DROP = { id: 'drop', componentId: 'herb', quantity: 1, dropRate: 50 };
const GOLD = { id: 'r-gold', kind: 'currency', unit: 'gp', quantity: 5 };
const ORE = { id: 'r-herb', componentId: 'herb', quantity: 1 };
const text = (key) => key;

// [case, the Failure set's results, whether currency is on, the world's units, the policy]
const CASES = [
  ['a component only', [ORE], true, LADDER, 'perRecord'],
  ['a payable currency', [GOLD], true, LADDER, 'perRecord'],
  ['a currency while currency is off', [GOLD], false, LADDER, 'perRecord'],
  ['a currency whose unit is gone', [GOLD], true, [], 'perRecord'],
  ['a fractional fixed currency', [{ ...GOLD, quantity: 2.5 }], true, LADDER, 'perRecord'],
  ['an unpayable currency while results on failure are off', [GOLD], false, [], 'never'],
];

/** The fixture's d100 task, failing on nothing, its Failure set holding `results`. */
function world(results, enabled, policy) {
  const failure = { id: 'fail', name: 'Failure', role: 'failure', results };
  const fixture = gatheringFixture({
    mode: 'd100',
    components: [HERB],
    dropRows: [DROP],
    resultGroups: [failure],
    failureResultPolicy: policy,
    modeCheck: { failureRule: 'none' },
  });
  fixture.system.requirements = { currency: { enabled } };
  return fixture;
}

/** The real start gate's refusal, or null, under the world's `units`. */
function gateRefuses({ system, environment, task }, units) {
  const currencySeams = {
    getCurrencyConfig: () => ({ spendStrategy: 'actorProperty', units, macros: {} }),
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
  };
  const engine = {
    localize: String,
    resultCreator: createGatheringResultCreator(null, { currencySeams }),
    _validateStartTask: (draft, owner) => {
      const errors = validateTaskConfiguration(draft, owner);
      return { valid: errors.length === 0, errors };
    },
    _blockedReason: (code, options) => ({ code, ...options }),
    _blockedStart: ({ reason }) => ({ started: false, reason }),
  };
  const actor = purseActor('gatherer', 0);
  actor.getRollData = () => ({});
  const start = { viewer: null, actor, system, environment, task, versionedContext: {} };
  return startConfigurationRefusal(engine, start);
}

/** The editor's rows that land on the held notice's Remove, as the editor reads the draft. */
function heldRows({ system, environment, task }, units) {
  const errors = taskResultSetErrors('d100', task.resultGroups, system, 'Task');
  const result = gatheringTaskValidation(
    {
      task,
      mode: 'd100',
      validation: { valid: errors.length === 0, errors },
      gatheringCheck: system.gatheringCraftingCheck,
      rewardRules: environment.rules,
      failureResults: system.gatheringCraftingCheck.failureResultPolicy !== 'never',
      currency: { enabled: system.requirements.currency.enabled, units },
    },
    text
  );
  const rows = result.groups.flatMap((group) => group.rows);
  return rows.filter((row) => row.focusTarget === HELD_FAILURE_TARGET && row.status !== 'pass');
}

describe('a held d100 Failure set where nothing can fail', () => {
  for (const [label, results, enabled, units, policy] of CASES) {
    it(`agrees with the start gate for ${label}`, () => {
      const fixture = world(results, enabled, policy);
      const refused = gateRefuses(fixture, units) !== null;
      const rows = heldRows(fixture, units);
      assert.equal(rows.length > 0, refused, JSON.stringify({ refused, rows }));
      assert.ok(rows.every((row) => row.group === 'results'));
    });
  }
});
