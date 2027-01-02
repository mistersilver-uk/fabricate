/**
 * Help and the combined result: the helper's pass mark for each family, the margin less one
 * under `exceed`, the cap under both methods, and the combine for stages and for one roll
 * (`resolution-modes/spec.md` § Group Help and § Combined Group Result).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from '../helpers/foundryEnv.js';

installFoundryEnv();

const {
  GROUP_COMBINE_REFUSALS,
  combineGroupResult,
  groupHelpTotal,
  helpRollAdds,
  helperOutcome,
  helperPassMark,
  modifierHelpAdds,
} = await import('../../src/systems/groupCheck/openCheckRulesHelp.js');
const { settleGroupRolled } = await import('../../src/systems/groupCheck/settleGroupRoll.js');
const { ANA, BEN, CAL, STARTER, contribution, groupSettings, openCheck, stagedSettings } =
  await import('./openCheckFixtures.js');

const OVER = { family: 'over', anchor: 14, exceed: false };
const UNDER = { family: 'under', anchor: 12, exceed: false };
const COUNT = { family: 'count', anchor: 3 };
const PROGRESSIVE = { family: 'progressive', anchor: null };

describe("a helper's pass mark", () => {
  it('is the target rolling high, one more under exceed', () => {
    assert.equal(helperPassMark(OVER), 14);
    assert.equal(helperPassMark({ ...OVER, exceed: true }), 15);
  });

  it('is the target rolling under, one less under exceed', () => {
    assert.equal(helperPassMark(UNDER), 12);
    assert.equal(helperPassMark({ ...UNDER, exceed: true }), 11);
  });

  it("is the lowest successful tier's threshold on a relative routed check", () => {
    assert.equal(helperPassMark({ ...OVER, passTarget: 19 }), 19);
    assert.equal(helperPassMark({ ...UNDER, passTarget: 7, exceed: true }), 6);
  });

  it('is the near edge of the lowest successful fixed band, which has no comparison', () => {
    const band = { start: 11, end: 15 };
    assert.equal(helperPassMark({ family: 'over', band }), 11);
    assert.equal(helperPassMark({ family: 'over', band, exceed: true }), 11);
    assert.equal(helperPassMark({ family: 'under', band, exceed: true }), 15);
  });

  it('is the successes needed on a count check, and none on a progressive check', () => {
    assert.equal(helperPassMark(COUNT), 3);
    assert.equal(helperPassMark(PROGRESSIVE), null);
  });
});

describe('one help roll', () => {
  it('passes at the mark rolling high, with the margin past it', () => {
    assert.deepEqual(helperOutcome(OVER, { total: 14 }), { passed: true, margin: 0 });
    assert.deepEqual(helperOutcome(OVER, { total: 17 }), { passed: true, margin: 3 });
    assert.deepEqual(helperOutcome(OVER, { total: 13 }), { passed: false, margin: -1 });
  });

  it('takes one off the margin under exceed, so meeting the target fails', () => {
    const exceed = { ...OVER, exceed: true };
    assert.deepEqual(helperOutcome(exceed, { total: 14 }), { passed: false, margin: -1 });
    assert.deepEqual(helperOutcome(exceed, { total: 17 }), { passed: true, margin: 2 });
  });

  it('rolling under, passes at or below its own target, which its benefits move', () => {
    assert.deepEqual(helperOutcome(UNDER, { total: 9 }), { passed: true, margin: 3 });
    assert.deepEqual(helperOutcome(UNDER, { total: 14, targetDelta: 2 }), {
      passed: true,
      margin: 0,
    });
    assert.deepEqual(helperOutcome({ ...UNDER, exceed: true }, { total: 12 }), {
      passed: false,
      margin: -1,
    });
  });

  it('measures a fixed band check from the band start, keeping a fraction', () => {
    const banded = { family: 'over', band: { start: 11, end: 15 } };
    assert.deepEqual(helperOutcome(banded, { total: 12.5 }), { passed: true, margin: 1.5 });
  });

  it('passes a roll above the top fixed band, by how far it beat the pass mark', () => {
    const banded = { family: 'over', band: { start: 11, end: 15 }, exceed: true };
    assert.deepEqual(helperOutcome(banded, { total: 20 }), { passed: true, margin: 9 });
  });

  it('rolling under a fixed band, passes up to its end, or below the band', () => {
    const banded = { family: 'under', anchor: 0, band: { start: 6, end: 10 } };
    assert.deepEqual(helperOutcome(banded, { total: 10 }), { passed: true, margin: 0 });
    assert.deepEqual(helperOutcome(banded, { total: 3 }), { passed: true, margin: 7 });
    assert.deepEqual(helperOutcome(banded, { total: 12, targetDelta: 2 }), {
      passed: true,
      margin: 0,
    });
    assert.equal(helperOutcome(banded, { total: 11 }).passed, false);
  });

  it('grades a fractional total as the engine does', async () => {
    const { compareToTarget } = await import('../../src/systems/checkEvaluation.js');
    const { fixedRangeHolds } = await import('../../src/systems/checkRouting.js');
    const band = { start: 6, end: 10 };
    for (const total of [5.5, 6, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13.5, 14, 14.5, 15]) {
      for (const comparison of ['meet', 'exceed']) {
        const exceed = comparison === 'exceed';
        assert.equal(
          helperOutcome({ ...OVER, exceed }, { total }).passed,
          compareToTarget(total, 14, comparison, 'over'),
          `over ${total} ${comparison}`
        );
        assert.equal(
          helperOutcome({ ...UNDER, exceed }, { total }).passed,
          compareToTarget(total, 12, comparison, 'under'),
          `under ${total} ${comparison}`
        );
      }
      const passed = helperOutcome({ family: 'under', band }, { total }).passed;
      const expected = total < band.start || fixedRangeHolds(band, total);
      assert.equal(passed, expected, `band ${total}`);
    }
  });

  it('keeps a fraction of a margin, and never adds below 0', () => {
    const margin = { adds: 'margin', amount: 2 };
    assert.equal(helpRollAdds(margin, helperOutcome(OVER, { total: 15.5 })), 1.5);
    assert.equal(helpRollAdds(margin, helperOutcome({ ...OVER, exceed: true }, { total: 15 })), 0);
  });

  it('on a count check, adds net minus required, and a zero pool never passes', () => {
    assert.deepEqual(helperOutcome(COUNT, { total: 5 }), { passed: true, margin: 2 });
    assert.deepEqual(helperOutcome(COUNT, { total: 2 }), { passed: false, margin: -1 });
    assert.equal(helperOutcome(COUNT, { total: 3, zeroPool: true }).passed, false);
  });

  it('always passes on a progressive check', () => {
    assert.deepEqual(helperOutcome(PROGRESSIVE, { total: 1 }), { passed: true, margin: null });
  });

  it('adds the fixed amount or the margin when it passes, and nothing when it fails', () => {
    const fixed = { adds: 'fixed', amount: 2 };
    const margin = { adds: 'margin', amount: 2 };
    assert.equal(helpRollAdds(fixed, { passed: true, margin: 6 }), 2);
    assert.equal(helpRollAdds(margin, { passed: true, margin: 6 }), 6);
    assert.equal(helpRollAdds(margin, { passed: true, margin: 0 }), 0);
    assert.equal(helpRollAdds(margin, { passed: false, margin: -3 }), 0);
    assert.equal(helpRollAdds(fixed, { passed: false, margin: -3 }), 0);
  });

  it('by modifier, adds the scalar floored and at least 0', () => {
    assert.equal(modifierHelpAdds(3.7), 3);
    assert.equal(modifierHelpAdds(-2), 0);
    assert.equal(modifierHelpAdds(NaN), 0);
  });
});

const help = (actorUuid, fields) => contribution('help', actorUuid, fields);
const oneRoll = (contributions, helpSettings = {}) =>
  openCheck({
    asked: [ANA, BEN, CAL],
    settings: groupSettings({ help: { min: 0, max: 3, ...helpSettings } }),
    contributions,
  });

describe('the help total', () => {
  it('sums the stored adds of public help rolls, bounded by the cap', () => {
    const check = oneRoll(
      [help(ANA, { adds: 4 }), help(BEN, { adds: 4 }), help(CAL, { adds: 0 })],
      { cap: 5 }
    );
    assert.deepEqual(groupHelpTotal(check, OVER), { method: 'roll', total: 5 });
    const uncapped = oneRoll([help(ANA, { adds: 4 }), help(BEN, { adds: 4 })], { cap: null });
    assert.equal(groupHelpTotal(uncapped, OVER).total, 8);
  });

  it('derives a private help roll from its total against the pass mark', () => {
    const settings = { adds: 'margin', cap: null };
    const check = oneRoll([help(ANA, { private: true, total: 18 })], settings);
    assert.equal(groupHelpTotal(check, OVER).total, 4);
    const exceed = { ...OVER, exceed: true };
    assert.equal(groupHelpTotal(check, exceed).total, 3);
  });

  it('derives a private roll-under help from its own target less the anchor', () => {
    const check = oneRoll([help(ANA, { private: true, total: 11, target: 14 })], {
      adds: 'margin',
      cap: null,
    });
    assert.equal(groupHelpTotal(check, UNDER).total, 3);
  });

  it('derives a private help roll on a count check from its net against the successes needed', () => {
    const check = oneRoll([help(ANA, { private: true, total: 5 })], { adds: 'margin', cap: null });
    assert.equal(groupHelpTotal(check, COUNT).total, 2);
    const zero = oneRoll([help(ANA, { private: true, total: 5, zeroPool: true })], {
      adds: 'margin',
      cap: null,
    });
    assert.equal(groupHelpTotal(zero, COUNT).total, 0);
  });

  it('derives a private help roll on a fixed band from the band start', () => {
    const band = { family: 'over', band: { start: 11, end: 15 } };
    const check = oneRoll([help(ANA, { private: true, total: 13.5 })], {
      adds: 'margin',
      cap: null,
    });
    assert.equal(groupHelpTotal(check, band).total, 2.5);
  });

  it('by modifier, takes the stored adds, and the total when private', () => {
    const settings = { method: 'modifier', cap: null };
    const stored = oneRoll([help(ANA, { total: 3, adds: 5 })], settings);
    assert.equal(groupHelpTotal(stored, OVER).total, 5);
    const hidden = oneRoll([help(ANA, { private: true, total: 3, adds: 5 })], settings);
    assert.equal(groupHelpTotal(hidden, OVER).total, 3);
  });

  it('bounds help by modifier by the cap too', () => {
    const check = oneRoll([help(ANA, { total: 3, adds: 3 }), help(BEN, { total: 4, adds: 4 })], {
      method: 'modifier',
      cap: 5,
    });
    assert.deepEqual(groupHelpTotal(check, OVER), { method: 'modifier', total: 5 });
  });
});

const final = (fields) => contribution('final', STARTER, fields);
const stageRoll = (actorUuid, stageId, fields) =>
  contribution('stage', actorUuid, { stageId, ...fields });
const stagedCheck = (contributions, settings = {}) =>
  openCheck({
    asked: [],
    settings: stagedSettings(['a', 'b'], settings),
    contributions,
  });
const replaced = (check, facts) => combineGroupResult(check, facts).replacesRoll;

describe('a staged result', () => {
  const rolls = [stageRoll(ANA, 'a', { total: 13 }), stageRoll(BEN, 'b', { total: 14 })];

  it('is the sum of the stage totals under sum', () => {
    assert.deepEqual(replaced(stagedCheck(rolls, { combine: 'sum' }), OVER), {
      total: 27,
      diceGroups: [],
      targetDelta: 0,
      zeroPool: false,
    });
  });

  it('is the unrounded mean under average, so 13.5 against 14 fails', async () => {
    const replacesRoll = replaced(stagedCheck(rolls), OVER);
    assert.equal(replacesRoll.total, 13.5);
    const rolled = await settleGroupRolled({
      group: { replacesRoll },
      evaluation: { product: 'sum', direction: 'over' },
      options: {},
      roll: () => assert.fail('a combined result rolls nothing'),
    });
    assert.equal(rolled.total, 13.5);
    assert.ok(rolled.total < OVER.anchor);
  });

  it('rolling under, is the mean total against the mean of the stage targets', () => {
    const under = [
      stageRoll(ANA, 'a', { total: 8, target: 12 }),
      stageRoll(BEN, 'b', { total: 11, target: 15 }),
    ];
    const replacesRoll = replaced(stagedCheck(under, { combine: 'sum' }), UNDER);
    assert.equal(replacesRoll.total, 9.5);
    assert.equal(UNDER.anchor + replacesRoll.targetDelta, 13.5);
  });

  it('rolling under, is refused when a stage target is missing', () => {
    const under = [
      stageRoll(ANA, 'a', { total: 8, target: 12 }),
      stageRoll(BEN, 'b', { total: 11 }),
    ];
    assert.deepEqual(combineGroupResult(stagedCheck(under), UNDER), { refusal: 'target-missing' });
  });

  it('on a count check, combines the nets with a zero-pool stage counting 0', () => {
    const counted = [
      stageRoll(ANA, 'a', { total: 3, zeroPool: true }),
      stageRoll(BEN, 'b', { total: 4 }),
    ];
    assert.equal(replaced(stagedCheck(counted, { combine: 'sum' }), COUNT).total, 4);
    assert.equal(replaced(stagedCheck(counted), COUNT).total, 2);
    assert.equal(replaced(stagedCheck(counted), COUNT).zeroPool, false);
  });

  it('takes a private stage by its total', () => {
    const hidden = [
      stageRoll(ANA, 'a', { total: 13, private: true }),
      stageRoll(BEN, 'b', { total: 14 }),
    ];
    assert.equal(replaced(stagedCheck(hidden, { combine: 'sum' }), OVER).total, 27);
  });

  it('passes no dice', () => {
    const withDice = [
      stageRoll(ANA, 'a', { total: 13, diceGroups: [{ faces: 20 }] }),
      stageRoll(BEN, 'b', { total: 14 }),
    ];
    assert.deepEqual(replaced(stagedCheck(withDice), OVER).diceGroups, []);
  });

  it('is refused until every stage is recorded', () => {
    const one = stagedCheck([stageRoll(ANA, 'a', { total: 13 })]);
    assert.deepEqual(combineGroupResult(one, OVER), { refusal: 'check-incomplete' });
  });
});

describe('a one-roll result', () => {
  const diceGroups = [{ faces: 20, results: [11] }];

  it('is the final total plus the roll help, with the final dice', () => {
    const check = oneRoll([
      help(ANA, { adds: 2 }),
      help(BEN, { adds: 2 }),
      final({ total: 11, diceGroups }),
    ]);
    assert.deepEqual(replaced(check, OVER), {
      total: 15,
      diceGroups,
      targetDelta: 0,
      zeroPool: false,
    });
  });

  it('takes a private final roll by its total, with no dice', () => {
    const check = oneRoll([
      help(ANA, { adds: 2 }),
      final({ total: 11, private: true, diceGroups }),
    ]);
    assert.deepEqual(replaced(check, OVER), {
      total: 13,
      diceGroups: [],
      targetDelta: 0,
      zeroPool: false,
    });
  });

  it('rolling under, raises the final target by the help and keeps the total', async () => {
    const check = oneRoll([help(ANA, { adds: 2 }), final({ total: 13, target: 13 })]);
    const replacesRoll = replaced(check, UNDER);
    assert.equal(replacesRoll.total, 13);
    assert.equal(UNDER.anchor + replacesRoll.targetDelta, 15);
    const rolled = await settleGroupRolled({
      group: { replacesRoll },
      evaluation: { product: 'sum', direction: 'under' },
      options: {},
      roll: () => assert.fail('a combined result rolls nothing'),
    });
    assert.equal(rolled.modifierPlacement.targetDelta, 3);
  });

  it('on a count check, adds the help to the net', () => {
    const check = oneRoll([help(ANA, { adds: 2 }), final({ total: 2 })]);
    assert.equal(replaced(check, COUNT).total, 4);
  });

  it('keeps a zero-pool final a zero pool only when no help was added', () => {
    const alone = oneRoll([help(ANA, { adds: 0 }), final({ total: 0, zeroPool: true })]);
    assert.deepEqual(replaced(alone, COUNT), {
      total: 0,
      diceGroups: [],
      targetDelta: 0,
      zeroPool: true,
    });
    const helped = oneRoll([help(ANA, { adds: 2 }), final({ total: 0, zeroPool: true })]);
    assert.equal(replaced(helped, COUNT).zeroPool, false);
    assert.equal(replaced(helped, COUNT).total, 2);
  });

  it('adds no help by modifier, which the final roll already placed', () => {
    const check = oneRoll([help(ANA, { total: 3, adds: 3 }), final({ total: 16 })], {
      method: 'modifier',
    });
    assert.equal(replaced(check, OVER).total, 16);
  });

  it('is refused when the starter anchor cannot be read rolling under', () => {
    const check = oneRoll([final({ total: 13, target: 13 })]);
    const answer = combineGroupResult(check, { ...UNDER, anchor: null });
    assert.deepEqual(answer, { refusal: 'anchor-unresolved' });
  });

  it('names every refusal it can answer in GROUP_COMBINE_REFUSALS, and no other', () => {
    const huge = Number.MAX_VALUE;
    const overflow = [stageRoll(ANA, 'a', { total: huge }), stageRoll(BEN, 'b', { total: huge })];
    const cases = [
      ['check-damaged', () => combineGroupResult(openCheck({ version: 2 }), OVER)],
      ['check-incomplete', () => combineGroupResult(oneRoll([]), OVER)],
      ['target-missing', () => combineGroupResult(oneRoll([final({ total: 9 })]), UNDER)],
      [
        'anchor-unresolved',
        () =>
          combineGroupResult(oneRoll([final({ total: 9, target: 9 })]), { ...UNDER, anchor: null }),
      ],
      [
        'combine-not-finite',
        () => combineGroupResult(stagedCheck(overflow, { combine: 'sum' }), OVER),
      ],
    ];
    for (const [code, answer] of cases) assert.deepEqual(answer(), { refusal: code }, code);
    assert.equal(GROUP_COMBINE_REFUSALS.length, cases.length);
    assert.deepEqual(new Set(GROUP_COMBINE_REFUSALS), new Set(cases.map(([code]) => code)));
  });
});
