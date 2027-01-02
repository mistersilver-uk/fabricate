/**
 * Forced group disadvantage through the real roll paths: each family rolls exactly what an
 * ordinary disadvantage roll on a record offering it rolls, whatever the record offers or the
 * roller chose; every graded result says whether it applied, and a check that cannot take it,
 * or a roll that ignores the decision, rolls unchanged and says so.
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

import {
  ACTOR,
  MODES,
  OVER,
  UNDER,
  installSumDice,
  preparedSum,
  salvage,
  salvageSystem,
} from './groupRollFixtures.js';

const FORMULA = '1d20 + 3';
const UNKEPT = '10 - 1d20';
const FORCED = Object.freeze({ forceDisadvantage: true });
const BOTH = { advantage: true, disadvantage: true, kind: 'keep', detail: null };
const OFF = Object.freeze({ mode: 'off', extraDice: 2 });

let dice;
beforeEach(() => {
  dice = installSumDice();
});
afterEach(() => dice.restore());

/** A decision claiming `choice`, as a roller's client might send it. */
const decision = (choice) => ({
  ...preparedDecisionPolicy({ allowAdvantage: true, advantageOffer: BOTH }),
  advantage: choice,
  rollMode: 'selfroll',
});

/** A prepared simple check over `formula` authoring `advantage`, with the GM's `group`. */
const prepared = (advantage, { evaluation = OVER, group = null, formula = FORMULA, config } = {}) =>
  preparedSum({ advantage, evaluation, group, formula, config });

/** The result and the formula the prepared check rolled for `choice`. */
async function preparedRoll(preparation, choice, options = {}) {
  dice.rolled.length = 0;
  const result = await evaluatePreparedRunCheck(preparation, ACTOR, decision(choice), options);
  return { result, formula: dice.rolled.at(-1) };
}

const offering = (advantage) => ({
  ...advantage,
  mode: advantage.mode === 'off' ? 'keep' : advantage.mode,
  offerDisadvantage: true,
});

describe('the forced rule', () => {
  it('always offers disadvantage and reads an off record as keep', () => {
    const rule = forcedDisadvantageRule({ ...OFF, offerDisadvantage: false, countEnabled: false });
    assert.deepEqual(
      [rule.mode, rule.extraDice, rule.offerDisadvantage, rule.countEnabled],
      ['keep', OFF.extraDice, true, true]
    );
  });

  it('keeps a bonus record as bonus', () => {
    assert.equal(forcedDisadvantageRule({ mode: 'bonus' }).mode, 'bonus');
  });

  const applies = (advantage, authoredFormula, evaluation = OVER) =>
    forcedDisadvantageApplies({ advantage, evaluation, authoredFormula });

  it('applies to a keepable first dice group, even from an off record', () => {
    assert.equal(applies(OFF, FORMULA), true);
  });

  it('does not apply when the first dice group cannot be kept outside bonus', () => {
    assert.equal(applies({ mode: 'keep' }, UNKEPT), false);
    assert.equal(applies({ mode: 'bonus' }, UNKEPT), true);
  });

  it('applies to a count check whose record disables counting advantage', () => {
    const count = preparedCountCheck().checkConfig.evaluation;
    assert.equal(applies({ countEnabled: false }, '', count), true);
  });

  it('answers without a dice engine rather than throwing', () => {
    dice.restore();
    const answer = applies(OFF, FORMULA);
    dice = installSumDice();
    assert.equal(typeof answer, 'boolean');
  });
});

describe('a forced prepared summed roll', () => {
  const families = [
    ['keep, roll-high, from an off record', OFF, OVER],
    ['keep, roll-under', { mode: 'keep', offerDisadvantage: false }, UNDER],
    ['bonus', { mode: 'bonus', bonusExpression: '1d6', offerDisadvantage: false }, OVER],
  ];
  for (const [family, advantage, evaluation] of families) {
    it(`rolls an ordinary disadvantage roll: ${family}`, async () => {
      const ordinary = await preparedRoll(
        prepared(offering(advantage), { evaluation }),
        'disadvantage'
      );
      const plain = await preparedRoll(prepared(advantage, { evaluation }), 'disadvantage');
      const forced = await preparedRoll(
        prepared(advantage, { evaluation, group: FORCED }),
        'advantage'
      );
      assert.notEqual(plain.formula, ordinary.formula, 'the record itself does not offer it');
      assert.equal(forced.formula, ordinary.formula, 'the roller asked for advantage');
    });
  }

  it('carries groupDisadvantage to the graded result', async () => {
    const { result } = await preparedRoll(prepared(OFF, { group: FORCED }), 'advantage');
    assert.equal(result.groupDisadvantage, true);
  });

  it('carries groupDisadvantage to the secret graded result', async () => {
    const preparation = prepared(OFF, { group: FORCED });
    const { result } = await preparedRoll(preparation, 'advantage', { secret: true });
    assert.deepEqual([result.secret, result.groupDisadvantage], [true, true]);
  });

  it('answers false when the first dice group cannot be kept, rolling the formula unchanged', async () => {
    const forced = await preparedRoll(
      prepared({ mode: 'keep' }, { group: FORCED, formula: UNKEPT }),
      'advantage'
    );
    const plain = await preparedRoll(prepared({ mode: 'keep' }, { formula: UNKEPT }), null);
    assert.equal(forced.formula, plain.formula);
    assert.equal(forced.result.groupDisadvantage, false);
  });

  it('carries no groupDisadvantage when nothing was forced', async () => {
    const { result } = await preparedRoll(prepared(OFF), 'advantage');
    assert.ok(!('groupDisadvantage' in result));
  });

  it('ignores a forced group key in the check config', async () => {
    const config = { group: FORCED };
    const ignored = await preparedRoll(prepared(OFF, { config }), 'advantage');
    const plain = await preparedRoll(prepared(OFF), 'advantage');
    assert.equal(ignored.formula, plain.formula);
    assert.ok(!('groupDisadvantage' in ignored.result));
  });
});

describe('a forced roll through the engine', () => {
  const options = (extra = {}) => ({
    evaluation: OVER,
    advantage: { mode: 'keep' },
    interactive: true,
    rollDecision: { confirmed: true },
    ...extra,
  });

  it('answers true for an interactive roll that takes it', async () => {
    const kept = await evaluateCheckRoll(FORMULA, ACTOR, options({ group: FORCED }));
    assert.equal(kept.groupDisadvantage, true);
  });

  it('answers false for a non-interactive roll, which ignores the forced decision', async () => {
    const forced = await evaluateCheckRoll(
      FORMULA,
      ACTOR,
      options({ group: FORCED, interactive: false })
    );
    const plain = await evaluateCheckRoll(FORMULA, ACTOR, options({ interactive: false }));
    assert.equal(forced.groupDisadvantage, false);
    assert.deepEqual(
      [dice.rolled[0], dice.rolled[1]],
      [plain.resolvedFormula, plain.resolvedFormula]
    );
  });

  it('answers no groupDisadvantage without a dice engine', async () => {
    dice.restore();
    const headless = await evaluateCheckRoll(FORMULA, ACTOR, options({ group: FORCED }));
    dice = installSumDice();
    assert.equal(headless.engine, false);
    assert.ok(!('groupDisadvantage' in headless));
  });
});

describe('a forced salvage roll', () => {
  /** One salvage roll of `mode` authoring `advantage`, the roller's decision asking `choice`. */
  async function salvageRoll(mode, advantage, choice, request = {}) {
    dice.rolled.length = 0;
    const system = salvageSystem({ mode, check: { rollFormula: FORMULA, advantage } });
    const rollDecision = { confirmed: true, bonus: null, advantage: choice };
    const result = await salvage(system, { interactive: true, rollDecision, ...request });
    return { result, formula: dice.rolled.at(-1) };
  }

  for (const mode of MODES) {
    it(`rolls an ordinary disadvantage roll and says so: ${mode}`, async () => {
      const ordinary = await salvageRoll(mode, offering(OFF), 'disadvantage');
      const forced = await salvageRoll(mode, OFF, 'advantage', { group: FORCED });
      assert.equal(forced.formula, ordinary.formula);
      assert.equal(forced.result.groupDisadvantage, true);
      assert.ok(!('groupDisadvantage' in ordinary.result));
    });
  }

  it('answers false and rolls unchanged when not interactive', async () => {
    const plain = await salvageRoll('simple', OFF, null, { interactive: false });
    const forced = await salvageRoll('simple', OFF, null, { interactive: false, group: FORCED });
    assert.equal(forced.formula, plain.formula);
    assert.equal(forced.result.groupDisadvantage, false);
  });
});

describe('a forced count roll', () => {
  const pool = async (advantage, group = null) => {
    const preparation = preparedCountCheck();
    preparation.checkConfig.advantage = advantage;
    if (group) preparation.decisionPolicy.group = group;
    const count = installCountDice({ faces: [9, 9, 9], chat: false });
    try {
      return await evaluatePreparedRunCheck(preparation, ACTOR, decision('advantage'));
    } finally {
      count.restore();
    }
  };
  const DISABLED = Object.freeze({ countEnabled: false, countDice: 1 });

  it('changes nothing when unforced on a record that disables counting advantage', async () => {
    const result = await pool(DISABLED);
    assert.equal(result.countDisplay.pool.rolled, preparedCountCheck().decisionPolicy.count.base);
  });

  it('removes countDice dice and carries groupDisadvantage', async () => {
    const result = await pool(DISABLED, FORCED);
    const base = preparedCountCheck().decisionPolicy.count.base;
    assert.equal(result.countDisplay.pool.rolled, base - DISABLED.countDice);
    assert.equal(result.groupDisadvantage, true);
  });
});

describe('the seam around a forced roll', () => {
  for (const answer of [
    { engine: true, cancelled: true },
    { engine: true, refusal: {} },
  ]) {
    it(`calls the roller once and returns ${Object.keys(answer)[1]} unchanged`, async () => {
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
      assert.deepEqual(
        [calls[0].rollDecision.advantage, calls[0].advantage.offerDisadvantage],
        ['disadvantage', true]
      );
    });
  }
});
