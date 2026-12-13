/**
 * What a result box, result card and Journal row state for an executed bonus die
 * or count pool change, rolled through the real runner and read back through the one display
 * projection: a negated pre-roll lowers the target it names, and a removed die reads as
 * disadvantage.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { runFormulaPassFail } from '../src/systems/checkRoll.js';
import { executedCheckDisplay, foldTargetTerms } from '../src/ui/presenters/checkDisplay.js';
import { checkEvidenceRows } from '../src/ui/presenters/checkEvidenceRows.js';
import { countEvidenceRows, countSummaryText } from '../src/ui/presenters/countEvidenceRows.js';

import { installCountDice } from './helpers/countEngineDice.js';
import { countEvaluation } from './helpers/countFixtures.js';
import { createKeyedI18n, installKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';
import { installTermBearingRoll } from './helpers/termBearingRoll.js';

const keyedLocalize = createKeyedI18n({ fillSlots: true }).localize;

const EVIDENCE = 'FABRICATE.Check.Evidence';
const COUNT = 'FABRICATE.Check.CountEvidence';
const SOURCE_DISADVANTAGE = rendered('FABRICATE.Check.Advantage.SourceDisadvantage');
const targetRow = (target, value) =>
  rendered(`${EVIDENCE}.TargetTerms`, {
    target,
    terms: `${rendered(`${EVIDENCE}.Fixed`)}, ${rendered(`${EVIDENCE}.Modifiers`, { value })}`,
  });
const ACTOR = { name: 'Sera Vane', items: [], getRollData: () => ({}) };
const UNDER = Object.freeze({ product: 'sum', direction: 'under', target: { source: 'fixed' } });

let restore = () => {};
afterEach(() => restore());

/** A roll-under `1d20 + 3` against 12 under a bonus-die rule; the double's d8 rolls 5. */
async function rollUnder(choice, bonusExpression) {
  const undoRoll = installTermBearingRoll().restore;
  const undoI18n = installKeyedI18n();
  restore = () => {
    undoI18n();
    undoRoll();
  };
  return runFormulaPassFail({
    formula: '1d20 + 3',
    dc: 12,
    actor: ACTOR,
    evaluation: UNDER,
    rollOptions: {
      interactive: true,
      reportVisibility: true,
      rollDecision: { advantage: choice },
      advantage: { mode: 'bonus', bonusExpression },
    },
  });
}

const rows = (display, build) => build(display, keyedLocalize).map(({ id, text }) => [id, text]);

describe('a roll-under bonus die', () => {
  it('Disadvantage names the unsigned pre-roll and the target it lowered', async () => {
    const result = await rollUnder('disadvantage', '1d8 + 1');
    assert.equal(result.data.target, 6);
    const label = localized('FABRICATE.Check.Advantage.Disadvantage');
    assert.equal(result.data.preRolls[0].label, label);
    assert.equal(foldTargetTerms(result.data.targetTerms, result.data.preRolls), 6);
    assert.deepEqual(rows(executedCheckDisplay(result), checkEvidenceRows).slice(0, 2), [
      ['target', targetRow('6', '−6')],
      [
        'preRolled',
        rendered('FABRICATE.Check.Advantage.PreRollLowering', {
          label,
          formula: '1d8 + 1',
          total: '6',
        }),
      ],
    ]);
  });

  it('Advantage names the pre-roll and the target it raised', async () => {
    const result = await rollUnder('advantage', '1d6');
    assert.equal(result.data.target, 16);
    const label = localized('FABRICATE.Check.Advantage.Advantage');
    assert.equal(result.data.preRolls[0].label, label);
    assert.deepEqual(rows(executedCheckDisplay(result), checkEvidenceRows).slice(0, 2), [
      ['target', targetRow('16', '+4')],
      [
        'preRolled',
        rendered(`${EVIDENCE}.PreRoll`, {
          label,
          formula: '1d6',
          total: '4',
        }),
      ],
    ]);
  });
});

/** A count check of 2d10 at 8+ with `choice` forwarded under `advantage`, its visibility reported. */
async function rollCount(advantage, choice, faces) {
  const dice = installCountDice({ faces, chat: false });
  restore = dice.restore;
  return runFormulaPassFail({
    formula: '',
    dc: 1,
    actor: ACTOR,
    evaluation: countEvaluation(),
    rollOptions: {
      interactive: true,
      reportVisibility: true,
      rollDecision: { advantage: choice },
      advantage,
    },
  });
}

describe('a counting pool change', () => {
  it('reads as the pool grown by the added dice', async () => {
    const result = await rollCount({ countDice: 3 }, 'advantage', [9, 3, 8, 1, 2]);
    assert.deepEqual(result.countDisplay.pool, {
      base: 2,
      terms: [{ source: 'advantage', value: 3 }],
      rolled: 5,
    });
    const display = executedCheckDisplay(result);
    assert.equal(
      countSummaryText(display, keyedLocalize),
      rendered(`${COUNT}.SummaryGrown`, {
        pool: '5',
        die: '10',
        symbol: '≥',
        threshold: '8',
        grown: '+3',
      })
    );
  });

  it('a pool that Disadvantage empties names disadvantage, not advantage', async () => {
    const result = await rollCount({ countDice: 3 }, 'disadvantage', []);
    const display = executedCheckDisplay(result);
    assert.equal(
      countSummaryText(display, keyedLocalize),
      rendered(`${COUNT}.SummaryZero`, {
        base: '2',
        die: '10',
        change: '− 3',
        source: SOURCE_DISADVANTAGE,
      })
    );
    assert.deepEqual(rows(display, countEvidenceRows), [
      ['pool', rendered(`${COUNT}.PoolReduced`, { change: '−3', source: SOURCE_DISADVANTAGE })],
      ['result', rendered(`${COUNT}.ZeroPoolResult`)],
    ]);
  });
});
