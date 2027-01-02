/**
 * Forced group disadvantage through the real roll paths: each family rolls exactly what an
 * ordinary disadvantage roll on a record offering it rolls, whatever the record offers or the
 * roller chose, and a check that cannot take it rolls unchanged and records so.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { evaluateCheckRoll, evaluatePreparedRunCheck } from '../../src/systems/checkRoll.js';
import {
  forcedDisadvantageApplies,
  forcedDisadvantageRule,
} from '../../src/systems/groupCheck/forcedDisadvantage.js';
import { settleGroupRolled } from '../../src/systems/groupCheck/settleGroupRoll.js';
import { preparedDecisionPolicy } from '../../src/systems/preparedDecisionPolicy.js';
import { installCountDice } from '../helpers/countEngineDice.js';
import { preparedCountCheck } from '../helpers/countFixtures.js';
import { installTermBearingRoll } from '../helpers/termBearingRoll.js';

const FORMULA = '1d20 + 3';
const OVER = { product: 'sum', direction: 'over', target: { source: 'fixed' } };
const UNDER = { product: 'sum', direction: 'under', target: { source: 'fixed' } };
const ACTOR = { id: 'roller', uuid: 'Actor.roller', name: 'Roller', getRollData: () => ({}) };
const FORCED = Object.freeze({ forceDisadvantage: true });
const BOTH = { advantage: true, disadvantage: true, kind: 'keep', detail: null };

let rolled = [];
let restore = () => {};

beforeEach(() => {
  rolled = [];
  const dice = installTermBearingRoll({
    extend: (Base) =>
      class extends Base {
        async evaluate(options) {
          await super.evaluate(options);
          rolled.push(this._formula);
          return this;
        }
      },
  });
  Reflect.set(globalThis, 'game', { user: { id: 'user-1', name: 'GM' } });
  restore = dice.restore;
});

afterEach(() => {
  restore();
  Reflect.deleteProperty(globalThis, 'game');
});

/** A decision claiming `choice`, as a roller's client might send it. */
const decision = (choice) => ({
  ...preparedDecisionPolicy({ allowAdvantage: true, advantageOffer: BOTH }),
  advantage: choice,
  rollMode: 'selfroll',
});

/** A prepared simple summed check authoring `advantage`, with the GM's `group` when given. */
function prepared(advantage, { evaluation = OVER, group = null } = {}) {
  return {
    mode: 'simple',
    slot: 'simple',
    rollFormula: FORMULA,
    checkConfig: { rollFormula: FORMULA, dc: 12, evaluation, advantage },
    decisionPolicy: {
      dc: 12,
      target: 12,
      targetSource: 'fixed',
      targetTerms: [{ kind: 'anchor', value: 12 }],
      thresholdMode: 'meet',
      ...(group && { group }),
    },
  };
}

/** The formula the check rolled for `choice`. */
async function rolledFormula(preparation, choice) {
  rolled = [];
  await evaluatePreparedRunCheck(preparation, ACTOR, decision(choice));
  return rolled.at(-1);
}

describe('the forced rule', () => {
  it('always offers disadvantage and keeps an off record', () => {
    const rule = forcedDisadvantageRule({
      mode: 'off',
      extraDice: 2,
      offerDisadvantage: false,
      countEnabled: false,
    });
    assert.deepEqual(
      [rule.mode, rule.extraDice, rule.offerDisadvantage, rule.countEnabled],
      ['keep', 2, true, true]
    );
    assert.equal(forcedDisadvantageRule({ mode: 'bonus' }).mode, 'bonus');
  });

  it('applies unless the first dice group cannot be kept outside bonus', () => {
    const applies = (advantage, authoredFormula, evaluation = OVER) =>
      forcedDisadvantageApplies({ advantage, evaluation, authoredFormula });
    assert.equal(applies({ mode: 'off' }, FORMULA), true);
    assert.equal(applies({ mode: 'keep' }, '10 - 1d20'), false);
    assert.equal(applies({ mode: 'bonus' }, '10 - 1d20'), true);
    const count = preparedCountCheck().checkConfig.evaluation;
    assert.equal(applies({ countEnabled: false }, '', count), true);
  });
});

describe('a forced summed roll', () => {
  const families = [
    ['keep, roll-high, from an off record', { mode: 'off', extraDice: 2 }, OVER],
    ['keep, roll-under', { mode: 'keep', offerDisadvantage: false }, UNDER],
    ['bonus', { mode: 'bonus', bonusExpression: '1d6', offerDisadvantage: false }, OVER],
  ];
  for (const [family, advantage, evaluation] of families) {
    it(`rolls an ordinary disadvantage roll: ${family}`, async () => {
      const mode = advantage.mode === 'off' ? 'keep' : advantage.mode;
      const offering = { ...advantage, mode, offerDisadvantage: true };
      const ordinary = await rolledFormula(prepared(offering, { evaluation }), 'disadvantage');
      const plain = await rolledFormula(prepared(advantage, { evaluation }), 'disadvantage');
      const forced = await rolledFormula(
        prepared(advantage, { evaluation, group: FORCED }),
        'advantage'
      );
      assert.notEqual(plain, ordinary, 'the record itself does not offer it');
      assert.equal(forced, ordinary, 'the roller asked for advantage');
    });
  }

  it('rolls unchanged and records no disadvantage when the first group cannot be kept', async () => {
    const options = {
      evaluation: OVER,
      advantage: { mode: 'keep' },
      interactive: true,
      rollDecision: { confirmed: true },
    };
    const forced = await evaluateCheckRoll('10 - 1d20', ACTOR, { ...options, group: FORCED });
    const plain = await evaluateCheckRoll('10 - 1d20', ACTOR, options);
    assert.deepEqual(rolled, [plain.resolvedFormula, plain.resolvedFormula]);
    assert.equal(forced.groupDisadvantage, false);
    const kept = await evaluateCheckRoll(FORMULA, ACTOR, { ...options, group: FORCED });
    assert.equal(kept.groupDisadvantage, true);
  });
});

describe('a forced count roll', () => {
  it('removes countDice dice even when the record disables counting advantage', async () => {
    const pool = async (advantage, group = null) => {
      const preparation = preparedCountCheck();
      preparation.checkConfig.advantage = advantage;
      if (group) preparation.decisionPolicy.group = group;
      const dice = installCountDice({ faces: [9, 9, 9], chat: false });
      try {
        const result = await evaluatePreparedRunCheck(preparation, ACTOR, decision('advantage'));
        return result.countDisplay.pool.rolled;
      } finally {
        dice.restore();
      }
    };
    const disabled = { countEnabled: false, countDice: 1 };
    assert.equal(await pool(disabled), 2, 'unforced, the disabled record changes nothing');
    assert.equal(await pool(disabled, FORCED), 1);
  });
});

describe('the seam around a forced roll', () => {
  it('calls the roller once and returns a cancelled or refused roll unchanged', async () => {
    for (const answer of [
      { engine: true, cancelled: true },
      { engine: true, refusal: {} },
    ]) {
      const calls = [];
      const settled = await settleGroupRolled({
        group: FORCED,
        evaluation: OVER,
        formula: FORMULA,
        options: { advantage: { mode: 'off' } },
        roll: async (options) => {
          calls.push(options);
          return answer;
        },
      });
      assert.equal(settled, answer);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].rollDecision.advantage, 'disadvantage');
      assert.equal(calls[0].advantage.offerDisadvantage, true);
    }
  });
});
