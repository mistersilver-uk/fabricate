/**
 * Routed and Progressive refuse to start on a check formula Foundry cannot read, as Simple does,
 * before anything is spent; a formula that only divides by a character value still starts.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { validateTaskConfiguration } from '../src/systems/GatheringEngine.js';
import { formulaReads } from '../src/utils/rollFormulaRollability.js';

import { countEvaluation } from './helpers/countFixtures.js';
import { gatheringFixture, runRealGatheringAttempt } from './helpers/real-gathering-attempt.js';
import {
  RECORDED_FRAGMENT_VALIDITY,
  recordedModifierRoll,
} from './helpers/recordedModifierRollShapes.js';

const SCRAP = { id: 'scrap', name: 'Scrap', difficulty: 1 };
const UNREADABLE = '1d20 + bogus(';

function fixtureFor(mode, check) {
  const fixture = gatheringFixture({
    mode,
    components: [SCRAP],
    resultGroups: [
      { id: 'g', name: 'Yield', results: [{ id: 'r', componentId: 'scrap', quantity: 1 }] },
    ],
  });
  fixture.task.checkEnabled = true;
  const checks = fixture.system.gatheringCraftingCheck;
  checks[mode] = { ...checks[mode], ...check };
  return fixture;
}

/** Arithmetic as Foundry totals it: an unfilled reference reads 0, so dividing by one is Infinity. */
class DividingRoll {
  constructor(formula) {
    this.formula = formula;
    this.total = null;
  }

  evaluateSync() {
    if (this.formula.includes('bogus')) throw new Error('unparsable');
    const filled = this.formula.replace('1d20', '20').replaceAll(/@[\w.]+/g, '0');
    const [, left, right, minus] = filled.match(/^(\d+)(?: \/ \(?(\d+)(?: - (\d+)\))?)?$/) ?? [];
    this.total = right === undefined ? Number(left) : left / (right - (minus ?? 0));
    return this;
  }
}

for (const mode of ['routed', 'progressive']) {
  describe(`a ${mode} check whose formula cannot be read`, () => {
    it('refuses exactly the formulas the recorded dice stack cannot roll', async () => {
      const recorded = new Map(
        RECORDED_FRAGMENT_VALIDITY.map(([formula, , rolls]) => [formula, rolls])
      );
      for (const formula of ['1d20', '1d20 + 2', UNREADABLE, '1d20zz']) {
        const rolls = recorded.get(formula) === 'rolls';
        const result = await runRealGatheringAttempt({
          ...fixtureFor(mode, { rollFormula: formula }),
          beforeStart: () => Object.assign(globalThis, { Roll: recordedModifierRoll() }),
        });
        const codes = (result.response.blockedReasons ?? []).map((reason) => reason.code);
        assert.deepEqual(codes, rolls ? [] : ['TASK_MISCONFIGURED'], formula);
        assert.equal(result.response.started, rolls, formula);
        if (!rolls) {
          assert.equal(result.history.length, 0, 'no run is recorded');
          assert.equal(result.runManagerCalls.createTerminalRun.length, 0);
        }
      }
    });

    it('names one configuration error, and none for a check that never rolls the text', () => {
      const errors = (check) => {
        const { task, system } = fixtureFor(mode, check);
        return validateTaskConfiguration(task, system, DividingRoll).length;
      };
      assert.equal(errors({ rollFormula: '1d20' }), 0, 'positive control');
      assert.equal(errors({ rollFormula: UNREADABLE }), 1);
      assert.equal(errors({ rollFormula: '20 / @abilities.str.mod' }), 0, 'a character divides');
      const evaluation = countEvaluation();
      assert.equal(errors({ rollFormula: UNREADABLE, evaluation }), 0, 'a count rolls its pool');
    });
  });
}

it('reads a formula an unfilled reference divides, and none that divides by zero itself', () => {
  assert.equal(formulaReads('20 / @abilities.str.mod', DividingRoll), true);
  const difference = '20 / (@abilities.str.value - @abilities.dex.value)';
  assert.equal(formulaReads(difference, DividingRoll), true, 'two references differ');
  const cancelled = '20 / (@abilities.str.value - @abilities.str.value)';
  assert.equal(formulaReads(cancelled, DividingRoll), false, 'one reference less itself is 0');
  assert.equal(formulaReads('20 / 0', DividingRoll), false);
  assert.equal(formulaReads(`${UNREADABLE}@abilities.str.mod`, DividingRoll), false);
  assert.equal(formulaReads('20 / @abilities.str.mod', undefined), true, 'no engine, no verdict');
});
