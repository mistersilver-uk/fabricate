/**
 * A gathering check formula Foundry cannot read, in the Checks Studio: readiness raises it as its
 * own critical issue on The roll, by the rule the gathering engine refuses an attempt with, the
 * Validation tab draws it as one row, and the simulator rolls nothing. Crafting is untouched.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { buildReadoutModel } from '../src/ui/svelte/apps/manager/checks/checkReadoutModel.js';
import {
  CHECK_ISSUE_SECTIONS,
  evaluateCheckReadiness,
} from '../src/ui/svelte/apps/manager/checks/checksReadiness.js';
import { checksValidationRowStates } from '../src/ui/svelte/apps/manager/checks/checksValidationRows.js';

/** A dice engine that cannot read a formula ending in an operator. */
class ReadingRoll {
  total = null;

  constructor(formula) {
    if (/[-+*/]\s*$/.test(formula)) throw new Error(`unreadable: ${formula}`);
  }
  evaluateSync() {
    this.total = 20;
    return this;
  }
}

const SUM = { product: 'sum', direction: 'over', target: { source: 'fixed' } };
const issueIds = (check, activity) =>
  evaluateCheckReadiness(check, { mode: 'simple', activity }).issues.map((issue) => issue.id);

describe('an unreadable gathering check formula', () => {
  let previous;
  before(() => {
    previous = globalThis.Roll;
    // ratchet-exempt(lint): the preview reads the dice engine from `globalThis.Roll`, as Foundry's.
    globalThis.Roll = ReadingRoll;
  });
  after(() => {
    if (previous === undefined) delete globalThis.Roll;
    // ratchet-exempt(lint): puts back the dice engine the install above replaced.
    else globalThis.Roll = previous;
  });

  it('is a critical issue of its own on The roll, for gathering only', () => {
    const readiness = evaluateCheckReadiness(
      { rollFormula: '1d20 +', dc: 15 },
      { mode: 'simple', activity: 'gathering' }
    );
    const issue = readiness.issues.find((entry) => entry.id === 'formulaUnreadable');
    assert.equal(issue?.severity, 'critical');
    assert.equal(CHECK_ISSUE_SECTIONS.formulaUnreadable, 'roll');
    assert.ok(readiness.issues.every((entry) => entry.id !== 'noRollFormula'));
    assert.ok(!issueIds({ rollFormula: '1d20 + 2' }, 'gathering').includes('formulaUnreadable'));
    assert.ok(!issueIds({ rollFormula: '' }, 'gathering').includes('formulaUnreadable'));
    for (const activity of ['crafting', 'salvage']) {
      const ids = issueIds({ rollFormula: '1d20 +' }, activity);
      assert.ok(!ids.includes('formulaUnreadable'), activity);
    }
  });

  it('reads as one Validation row, its check crossed at the issue’s severity', () => {
    const readiness = evaluateCheckReadiness(
      { rollFormula: '1d20 +' },
      { mode: 'simple', activity: 'gathering' }
    );
    const rows = checksValidationRowStates(readiness).filter(
      (row) => row.checkId === 'formulaReadable' || row.issue?.id === 'formulaUnreadable'
    );
    assert.equal(rows.length, 1);
    assert.deepEqual(
      [rows[0].checkId, rows[0].issue?.id, rows[0].status],
      ['formulaReadable', 'formulaUnreadable', 'block']
    );
  });

  it('is never test-rolled in a gathering preview', () => {
    const plan = (formula) => ({
      kind: 'passFail',
      formula,
      dc: 15,
      dynamicDc: false,
      evaluation: SUM,
      target: null,
      args: {},
    });
    const model = (formula, activity) =>
      buildReadoutModel({ plan: plan(formula), activity }, (key) => key);
    assert.equal(model('1d20 +', 'gathering').unreadable, true);
    assert.equal(model('1d20', 'gathering').unreadable, false);
    assert.equal(model('1d20 +', 'crafting').unreadable, false);
    assert.equal(model('1d20 +', 'salvage').unreadable, false);
  });
});
