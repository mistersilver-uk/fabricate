/** Checks readiness for the success-counting pool's trigger, free-text formula and title rows. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  checkIssueSentence,
  checkIssueText,
} from '../src/ui/svelte/apps/manager/checks/checksCopy.js';
import { evaluateCheckReadiness } from '../src/ui/svelte/apps/manager/checks/checksReadiness.js';

import {
  count,
  described,
  issue,
  phrase,
  say,
  text,
  tick,
  tickLabel,
  titleOf,
  VALIDATION,
} from './helpers/checksCountReadiness.js';
import { createKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';

describe('countTriggerGroupUnreachable warns about dead dice triggers', () => {
  const dice = (id, groupId, aggregate, operator, value) => ({
    id,
    condition: { type: 'diceGroup', groupId, aggregate, operator, value },
    outcome: 'failure',
  });
  const withTriggers = (triggers, evaluation = count({ die: 10 })) => ({
    rollFormula: '1d20 + 1d6',
    evaluation,
    checkBreakage: { triggers },
  });
  const BREAKAGE = 'FABRICATE.Admin.Manager.Checks.Breakage';
  /** A dice-group trigger's name as the Studio resolves it, `die` already labelled. */
  const triggerName = (die, comparison, value) =>
    localized(`${BREAKAGE}.SummaryDiceGroup`, {
      aggregate: localized(`${BREAKAGE}.SummaryAnyDie`),
      comparison: localized(`${BREAKAGE}.${comparison}`),
      die,
      value,
    });
  const triggers = [
    dice('second', 1, 'anyDie', '==', 6),
    dice('twelve', 0, 'anyDie', '>=', 12),
    dice('ten', 0, 'anyDie', '==', 10),
    dice('sum', 0, 'total', '>=', 30),
    { id: 'net', condition: { type: 'rollTotal', operator: '<', value: 0 }, outcome: 'failure' },
  ];

  it('names each trigger that cannot fire against its own formula, quoted, outside the enable gate', () => {
    const draft = withTriggers(triggers);
    const before = structuredClone(draft);
    const result = evaluateCheckReadiness(draft, { mode: 'simple' });
    assert.deepEqual(described(result, 'countTriggerGroupUnreachable', 'countTriggersReachable'), {
      severity: 'warning',
      section: 'triggers',
      tick: tickLabel('countTriggersReachable'),
      satisfied: false,
      sentence: say('countTriggerGroupUnreachable', {
        names: [
          phrase('QuotedName', { name: triggerName('1d6', 'OpExactly', '6') }),
          phrase('QuotedName', { name: triggerName('1d20', 'OpAtLeast', '12') }),
        ].join(', '),
      }),
    });
    assert.deepEqual(draft, before, 'the triggers are neither rewritten nor removed');
    assert.ok(
      result.issues.every(
        (entry) => entry.id !== 'countTriggerGroupUnreachable' || entry.severity !== 'critical'
      ),
      'it never feeds the blocking tally'
    );
  });

  it('names one trigger in the singular, a repeated die by its ordinal and a lost group by number', () => {
    const slotted = createKeyedI18n({ fillSlots: true });
    const slotText = (key, _fallback, data) => slotted.format(key, data);
    const sentence = (rollFormula, list) =>
      checkIssueSentence(
        'countTriggerGroupUnreachable',
        issue(
          evaluateCheckReadiness({ ...withTriggers(list), rollFormula }, { mode: 'simple' }),
          'countTriggerGroupUnreachable'
        ).data,
        slotText
      );
    const one = (die) =>
      rendered(`${VALIDATION}.IssueCountTriggerGroupUnreachableOne`, {
        names: rendered(`${BREAKAGE}.SummaryDiceGroup`, {
          aggregate: rendered(`${BREAKAGE}.SummaryAnyDie`),
          comparison: rendered(`${BREAKAGE}.OpExactly`),
          die,
          value: '6',
        }),
      });
    assert.equal(sentence('1d20 + 1d6', triggers.slice(0, 1)), one('1d6'));
    assert.equal(
      sentence('1d6 + 1d6', triggers.slice(0, 1)),
      one(rendered(`${BREAKAGE}.GroupOrdinal`, { die: '1d6', n: '2' }))
    );
    assert.equal(
      sentence('1d20', triggers.slice(0, 1)),
      one(rendered(`${VALIDATION}.CountTriggerDiceGroup`, { n: '2' }))
    );
  });

  it('is silent while the check adds the dice, and for triggers the pool can fire', () => {
    const summing = withTriggers(triggers, { product: 'sum' });
    assert.equal(
      issue(evaluateCheckReadiness(summing, { mode: 'simple' }), 'countTriggerGroupUnreachable'),
      undefined
    );
    const live = withTriggers(triggers.slice(2));
    const result = evaluateCheckReadiness(live, { mode: 'simple' });
    assert.equal(issue(result, 'countTriggerGroupUnreachable'), undefined);
    assert.equal(tick(result, 'countTriggersReachable').satisfied, true);
  });
});

describe('freeTextCountingFormula is a summing warning only', () => {
  const summed = (rollFormula, evaluation = { product: 'sum' }) => ({
    rollFormula,
    dc: 2,
    evaluation,
  });

  it('warns on a summing counting formula, never while the check counts', () => {
    const result = evaluateCheckReadiness(summed('6d10cs>=8'), { mode: 'simple' });
    assert.deepEqual(described(result, 'freeTextCountingFormula', 'summedFormulaCountsNothing'), {
      severity: 'warning',
      section: 'roll',
      tick: tickLabel('summedFormulaCountsNothing'),
      satisfied: false,
      sentence: say('freeTextCountingFormula', { convertible: true, formula: '6d10cs>=8' }),
    });
    const counting = evaluateCheckReadiness(summed('6d10cs>=8', count()), { mode: 'simple' });
    assert.equal(issue(counting, 'freeTextCountingFormula'), undefined);
  });

  it('raises nothing, not even a tick, for a formula that does not count', () => {
    for (const formula of ['2d20kh1', '1d20 + 5']) {
      const result = evaluateCheckReadiness(summed(formula), { mode: 'simple' });
      assert.equal(issue(result, 'freeTextCountingFormula'), undefined, formula);
      assert.equal(tick(result, 'summedFormulaCountsNothing'), undefined, formula);
    }
  });

  it('says what Convert keeps, leaves behind and cannot copy', () => {
    const sentence = (data) =>
      checkIssueSentence('freeTextCountingFormula', { formula: '2d20cs<=10', ...data }, text);
    const CONVERT = 'FABRICATE.Admin.Manager.Checks.Count.Convert';
    assert.ok(
      sentence({ convertible: true, dynamic: true }).endsWith(localized(`${CONVERT}.DynamicNote`))
    );
    assert.ok(
      sentence({ convertible: true, overrides: 'Iron, Tin' }).endsWith(
        localized(`${CONVERT}.OverridesNote`, { names: 'Iron, Tin' })
      )
    );
    assert.ok(
      sentence({ convertible: false, outOfRange: 21 }).endsWith(
        localized(`${CONVERT}.OutOfRange`, { value: '21' })
      )
    );
    assert.ok(
      sentence({ convertible: false, outOfRange: -1 }).endsWith(
        localized(`${CONVERT}.OutOfRange`, { value: '−1' })
      )
    );
  });
});

describe('the three new ids carry titles', () => {
  it('titles each over its sentence', () => {
    for (const id of [
      'freeTextCountingFormula',
      'countFaceMissing',
      'countTriggerGroupUnreachable',
    ]) {
      assert.equal(
        checkIssueText(id, { formula: 'x', kind: 'cancel', triggers: [] }, text).title,
        titleOf(id),
        id
      );
    }
  });
});
