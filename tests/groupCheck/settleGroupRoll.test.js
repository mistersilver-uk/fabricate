/**
 * The group seam through the real runners: a combined result replaces the roll of a prepared
 * check and of each salvage runner and is graded by the existing graders; a `group` contribution
 * lands as a `group` benefit; a modifier subset bounds every policy; no `group` changes nothing.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { evaluatePreparedRunCheck, runFormulaPassFail } from '../../src/systems/checkRoll.js';
import { sumGrading } from '../../src/systems/checkRouting.js';
import { CraftingEngine } from '../../src/systems/CraftingEngine.js';
import { settleGroupRolled, targetDeltaFor } from '../../src/systems/groupCheck/settleGroupRoll.js';
import { normalizeCheckEvaluation } from '../../src/systems/normalize/checkEvaluation.js';
import { describeVersionedCheck } from '../../src/systems/versionedCheckDescriptor.js';
import { executedCheckDisplay, foldTargetTerms } from '../../src/ui/presenters/checkDisplay.js';
import { checkEvidenceRows } from '../../src/ui/presenters/checkEvidenceRows.js';
import { installCountDice } from '../helpers/countEngineDice.js';
import { countEvaluation, preparedCountCheck } from '../helpers/countFixtures.js';
import { createKeyedI18n, mentions } from '../helpers/localizedCopy.js';

import {
  ACTOR,
  HELP,
  LIBRARY,
  MODES,
  OVER,
  UNDER,
  VALUE,
  installSumDice,
  preparedCount,
  preparedSum,
  replaced,
  salvage,
  salvageSystem,
} from './groupRollFixtures.js';

const NAT_ONE = {
  id: 'nat1',
  condition: { type: 'diceGroup', groupId: 0, aggregate: 'anyDie', operator: '==', value: 1 },
  outcome: 'failure',
};
const HIGH_TOTAL = {
  id: 'high',
  condition: { type: 'rollTotal', operator: '>=', value: 20 },
  outcome: 'success',
};
const FINAL_DICE = [{ groupId: 0, group: '1d20', sum: 1, results: [1] }];
const CAPTURED = preparedCountCheck().decisionPolicy.count;
const LOTS = Array.from({ length: 40 }, () => 9);

let dice;
beforeEach(() => {
  dice = installSumDice();
});
afterEach(() => dice.restore());

const run = (preparation, options = {}) =>
  evaluatePreparedRunCheck(preparation, ACTOR, {}, options);

/** Runs `body` with the count dice installed, every die showing 9. */
async function withCountDice(body) {
  const count = installCountDice({ faces: LOTS, chat: false });
  try {
    return await body(count);
  } finally {
    count.restore();
  }
}

describe('the seam contract', () => {
  for (const group of [null, {}, { forceDisadvantage: false }, { forceDisadvantage: 'true' }]) {
    it(`rolls untouched, once, with the options as given: ${JSON.stringify(group)}`, async () => {
      const options = { evaluation: OVER, marker: 1 };
      const answer = { engine: true, total: 4 };
      const calls = [];
      const roll = async (passed) => {
        calls.push(passed);
        return answer;
      };
      const settled = await settleGroupRolled({ group, evaluation: OVER, options, roll });
      assert.equal(settled, answer);
      assert.deepEqual(calls, [options]);
      assert.equal(calls[0], options);
    });
  }

  it('lets a combined result win over forced disadvantage without calling the roller', async () => {
    const settled = await settleGroupRolled({
      group: { replacesRoll: { total: 9 }, forceDisadvantage: true },
      evaluation: OVER,
      options: {},
      roll: () => assert.fail('the roller is never called'),
    });
    assert.deepEqual([settled.total, settled.groupSettled], [9, 'replaced']);
    assert.ok(!('groupDisadvantage' in settled));
  });

  for (const total of [NaN, Infinity, '12', undefined, null]) {
    it(`refuses a combined total of ${String(total)} as a TypeError`, async () => {
      await assert.rejects(run(preparedSum({ group: replaced({ total }) })), TypeError);
    });
  }

  it('reads a missing target delta as 0 and refuses a present one that is not finite', async () => {
    for (const targetDelta of [undefined, null]) {
      const under = preparedSum({ evaluation: UNDER, group: replaced({ total: 14, targetDelta }) });
      assert.equal((await run(under)).data.target, 14);
    }
    const bad = preparedSum({
      evaluation: UNDER,
      group: replaced({ total: 14, targetDelta: '2' }),
    });
    await assert.rejects(run(bad), TypeError);
  });

  it('settles a combined result with no dice engine', async () => {
    dice.restore();
    const settled = await run(preparedSum({ group: replaced({ total: 15 }) }));
    dice = installSumDice();
    assert.deepEqual([settled.success, settled.data.total], [true, 15]);
  });

  it('answers a combined count result with the values the count graders read', async () => {
    const options = {
      evaluation: normalizeCheckEvaluation(preparedCountCheck().checkConfig.evaluation),
      reportVisibility: true,
      rollMode: 'gmroll',
    };
    const settled = await settleGroupRolled({
      group: replaced({ total: 2 }),
      evaluation: options.evaluation,
      formula: '',
      options,
      actor: ACTOR,
      roll: () => assert.fail('a combined result rolls nothing'),
    });
    const { policy } = settled;
    assert.deepEqual(
      [settled.engine, settled.total, settled.diceGroups, settled.zeroPool, settled.rollMode],
      [true, 2, [], false, 'gmroll']
    );
    assert.deepEqual(settled.countProjection, { successes: null, cancelled: null });
    assert.deepEqual(settled.modifierPlacement, { targetDelta: 0 });
    assert.deepEqual(settled.countTerms, { pool: [], threshold: [] });
    assert.equal(settled.thresholdSource, 'fixed');
    assert.deepEqual(
      [policy.dice, policy.threshold, policy.zeroPool],
      [CAPTURED.base, CAPTURED.threshold, false]
    );
  });

  it('refuses a combined count result whose threshold does not resolve for the character', async () => {
    const evaluation = normalizeCheckEvaluation(countEvaluation({ threshold: '@skills.missing' }));
    const result = await withCountDice(() =>
      runFormulaPassFail({
        formula: '',
        dc: 2,
        actor: ACTOR,
        evaluation,
        rollOptions: { evaluation, group: replaced({ total: 2 }) },
      })
    );
    assert.equal(result.misconfigured, true);
    assert.equal(result.data.targetRefusal, 'unresolved-path');
  });
});

describe('a combined result on a prepared summed check', () => {
  it('fails a combined 13.5 against 14', async () => {
    const result = await run(preparedSum({ group: replaced({ total: 13.5 }) }));
    assert.deepEqual([result.success, result.data.total], [false, 13.5]);
  });

  it('passes a combined 14 against 14 when the check is met', async () => {
    assert.equal((await run(preparedSum({ group: replaced({ total: 14 }) }))).success, true);
  });

  it('uses the check comparison: 14 fails and 14.5 passes when it must be exceeded', async () => {
    const at = async (total) =>
      (await run(preparedSum({ thresholdMode: 'exceed', group: replaced({ total }) }))).success;
    assert.deepEqual([await at(14), await at(14.5)], [false, true]);
  });

  it('rolls, posts and hands back nothing', async () => {
    const result = await run(preparedSum({ group: replaced({ total: 15 }) }));
    assert.deepEqual(result.data.diceGroups, []);
    assert.ok(!('rollHandoff' in result), 'a replaced roll hands nothing back');
    assert.deepEqual(dice.constructed, []);
  });

  it('grades roll-under against the mean target, evidenced as one group benefit', async () => {
    const targetDelta = targetDeltaFor(14, sumGrading(UNDER), 9.5);
    const at = (total) =>
      run(preparedSum({ evaluation: UNDER, group: replaced({ total, targetDelta }) }));
    const failed = await at(10);
    assert.deepEqual(
      [failed.success, failed.data.target, (await at(9)).success],
      [false, 9.5, true]
    );
    const benefits = failed.data.targetTerms.filter((term) => term.kind === 'benefit');
    assert.deepEqual(benefits, [{ kind: 'benefit', value: targetDelta, source: 'group' }]);
    assert.equal(foldTargetTerms(failed.data.targetTerms), failed.data.target);
  });

  it('fires no dice trigger when no dice are given', async () => {
    const result = await run(preparedSum({ triggers: [NAT_ONE], group: replaced({ total: 15 }) }));
    assert.deepEqual([result.success, result.data.forcedOutcome], [true, undefined]);
  });

  it('fires a dice trigger on the dice given', async () => {
    const group = replaced({ total: 15, diceGroups: FINAL_DICE });
    const result = await run(preparedSum({ triggers: [NAT_ONE], group }));
    assert.deepEqual([result.success, result.data.forcedOutcome], [false, 'failure']);
  });

  it('reads the combined total in a total trigger', async () => {
    const result = await run(
      preparedSum({ triggers: [HIGH_TOTAL], group: replaced({ total: 21 }) })
    );
    assert.equal(result.data.forcedOutcome, 'success');
  });

  it('routes the combined total, clamping a negative one to the lowest tier', async () => {
    const fine = await run(preparedSum({ kind: 'routed', group: replaced({ total: 15 }) }));
    const low = await run(preparedSum({ kind: 'routed', group: replaced({ total: -3 }) }));
    assert.deepEqual([fine.data.outcomeId, low.data.outcomeId], ['fine', 'botch']);
  });

  it('spends the combined total on a progressive check', async () => {
    const result = await run(
      preparedSum({ kind: 'progressive', group: replaced({ total: 17.5 }) })
    );
    assert.equal(result.value, 17.5);
  });

  it('ignores a group key in the check config', async () => {
    const config = { group: replaced({ total: 99 }) };
    const result = await run(preparedSum({ config }));
    const plain = await run(preparedSum());
    assert.equal(result.data.total, plain.data.total);
    assert.equal(dice.constructed.length, 2, 'both checks rolled');
  });

  it('still rolls without the group option', async () => {
    const result = await run(preparedSum());
    assert.equal(dice.constructed.length, 1);
    assert.equal(result.data.diceGroups.length, 1);
  });
});

describe('a combined result on a prepared count check', () => {
  const at = (kind, replacesRoll, count = {}) =>
    withCountDice(async (countDice) => {
      const result = await run(preparedCount(kind, replaced(replacesRoll), count));
      assert.deepEqual(countDice.constructed, [], 'a combined count result rolls nothing');
      return result;
    });

  it('passes a combined net that meets the required count', async () => {
    const result = await at('simple', { total: 2 });
    assert.deepEqual([result.success, result.data.total, result.countDisplay.net], [true, 2, 2]);
  });

  it('fails a combined net below the required count, a fractional one included', async () => {
    assert.equal((await at('simple', { total: 1 })).success, false);
    const fraction = await at('simple', { total: 1.5 });
    assert.deepEqual([fraction.success, fraction.countDisplay.net], [false, 1.5]);
  });

  it('routes the combined net', async () => {
    assert.equal((await at('routed', { total: -3 })).data.outcomeId, 'botch');
  });

  it('spends max(0, combined) on a progressive check', async () => {
    const values = [
      (await at('progressive', { total: -2 })).value,
      (await at('progressive', { total: 3 })).value,
    ];
    assert.deepEqual(values, [0, 3]);
  });

  for (const kind of MODES) {
    it(`grades a zero pool the combined result names: ${kind}`, async () => {
      const zero = await at(kind, { total: 0, zeroPool: true });
      assert.deepEqual([zero.data.zeroPool, zero.value], [true, 0]);
    });
  }

  it('grades a zero pool only when the combined result names it', async () => {
    assert.equal((await at('simple', { total: 2, zeroPool: true })).success, false);
    assert.equal(
      (await at('simple', { total: 2 }, { base: 0 })).success,
      true,
      'an empty own pool'
    );
  });

  it('keeps the captured per-die comparison and destination', async () => {
    const exceed = await at('simple', { total: 2 }, { comparison: 'exceed' });
    assert.equal(exceed.data.comparison, 'exceed');
    const threshold = await at('simple', { total: 2 }, { modifierDestination: 'threshold' });
    assert.equal(threshold.success, true);
  });
});

describe('a combined result on each salvage runner', () => {
  const EXPECTED = {
    simple: (result) => [result.success, result.data.total],
    routed: (result) => [result.data.outcomeId, result.data.total],
    progressive: (result) => [result.value, result.data.total],
  };
  const WANTED = { simple: [false, 13.5], routed: ['botch', 13.5], progressive: [13.5, 13.5] };
  const WANTED_COUNT = { simple: [true, 2], routed: ['fine', 2], progressive: [2, 2] };

  for (const mode of MODES) {
    it(`replaces the summed roll: ${mode}`, async () => {
      const group = replaced({ total: 13.5 });
      const result = await salvage(salvageSystem({ mode }), { group });
      assert.deepEqual(EXPECTED[mode](result), WANTED[mode]);
      assert.deepEqual([result.data.diceGroups, dice.constructed], [[], []]);
    });

    it(`replaces the count roll: ${mode}`, async () => {
      const evaluation = normalizeCheckEvaluation(countEvaluation({ required: 2 }));
      const system = salvageSystem({ mode, check: { rollFormula: '', dc: 0, evaluation } });
      const result = await withCountDice(async (countDice) => {
        const answer = await salvage(system, { group: replaced({ total: 2 }) });
        assert.deepEqual(countDice.constructed, []);
        return answer;
      });
      assert.deepEqual(EXPECTED[mode](result), WANTED_COUNT[mode]);
    });
  }

  for (const mode of ['simple', 'routed']) {
    it(`moves a roll-under target by the combined delta: ${mode}`, async () => {
      const targetDelta = targetDeltaFor(14, sumGrading(UNDER), 9.5);
      const system = salvageSystem({ mode, check: { evaluation: UNDER } });
      const result = await salvage(system, { group: replaced({ total: 9, targetDelta }) });
      assert.equal(result.data.target, 9.5);
      const benefits = result.data.targetTerms.filter((term) => term.kind === 'benefit');
      assert.deepEqual(benefits, [{ kind: 'benefit', value: targetDelta, source: 'group' }]);
    });
  }

  it('keeps an exceed per-die comparison on a salvage count check', async () => {
    const evaluation = normalizeCheckEvaluation(countEvaluation({ required: 2 }));
    const check = { rollFormula: '', dc: 0, evaluation, thresholdMode: 'exceed' };
    const result = await withCountDice(() =>
      salvage(salvageSystem({ check }), { group: replaced({ total: 2 }) })
    );
    assert.equal(result.data.comparison, 'exceed');
  });
});

describe('each salvage runner without the group option', () => {
  const MIDDLE_FACE = 11;

  /** The bags the runner built and its result, with `request` joined to the plain request. */
  async function traced(mode, request) {
    const engine = new CraftingEngine({}, null, {});
    const bags = [];
    const build = engine._salvageRollOptions.bind(engine);
    engine._salvageRollOptions = (input) => {
      const bag = build(input);
      bags.push(
        Object.fromEntries(
          Object.entries(bag).map(([key, value]) => [
            key,
            typeof value === 'function' ? 'function' : value,
          ])
        )
      );
      return bag;
    };
    const system = salvageSystem({ mode, marked: ['flat'] });
    const result = await engine._runSalvageCraftingCheck(
      { id: 'ore', name: 'Ore', salvage: { enabled: true } },
      system,
      ACTOR,
      { interactive: false, ...request }
    );
    return { bags, result };
  }

  for (const mode of MODES) {
    it(`passes the same options and gives the same result: ${mode}`, async () => {
      const plain = await traced(mode, {});
      const defaults = await traced(mode, {
        group: null,
        contributions: [],
        modifierIdsAllowed: null,
      });
      assert.deepEqual(defaults.bags, plain.bags);
      assert.deepEqual(defaults.result, plain.result);
      assert.ok(!('group' in plain.bags[0]), 'no group key reaches the roll');
      const { resolvedFormula, total } = plain.result.data;
      assert.deepEqual(
        [resolvedFormula, total],
        [`1d20 + ${VALUE.flat}[Modifiers]`, MIDDLE_FACE + VALUE.flat]
      );
    });
  }
});

describe('a group contribution placed as a group benefit', () => {
  for (const mode of MODES) {
    it(`moves a roll-high total by the contribution: ${mode}`, async () => {
      const system = salvageSystem({ mode });
      const helped = await salvage(system, { contributions: HELP });
      const plain = await salvage(system);
      assert.equal(helped.data.total, plain.data.total + HELP[0].value);
    });
  }

  it('moves a roll-under target and names the group on the Target row', async () => {
    const system = salvageSystem({ check: { evaluation: UNDER } });
    const helped = await salvage(system, { contributions: HELP });
    const plain = await salvage(system);
    assert.equal(helped.data.target, plain.data.target + HELP[0].value);
    const localize = createKeyedI18n({ fillSlots: true }).localize;
    const [row] = checkEvidenceRows(executedCheckDisplay(helped), localize);
    assert.ok(mentions(row.text, 'FABRICATE.Check.Evidence.Group'), row.text);
  });

  for (const destination of ['pool', 'threshold']) {
    it(`moves a count ${destination} by the contribution`, async () => {
      const evaluation = normalizeCheckEvaluation(
        countEvaluation({ modifierDestination: destination })
      );
      const system = salvageSystem({ check: { rollFormula: '', evaluation } });
      const [helped, plain] = await withCountDice(async () => [
        (await salvage(system, { contributions: HELP })).countDisplay,
        (await salvage(system)).countDisplay,
      ]);
      const moved =
        destination === 'pool'
          ? helped.pool.rolled - plain.pool.rolled
          : plain.threshold.effective - helped.threshold.effective;
      assert.equal(moved, HELP[0].value);
      assert.deepEqual(
        helped[destination].terms.map((term) => term.source),
        ['group']
      );
    });
  }
});

/** A crafting engine whose one system authors `simple`, described and evaluated on the GM. */
function craftingCheck(simple, { policy = 'addAll', marked = [] } = {}) {
  const system = {
    id: 'sys',
    resolutionMode: 'simple',
    features: { craftingChecks: true },
    modifiers: LIBRARY,
    craftingCheck: {
      enabled: true,
      defaultModifierPolicy: policy,
      defaultModifierIds: marked,
      simple: { rollFormula: '1d20', dc: 10, dcMode: 'static', ...simple },
    },
  };
  const engine = new CraftingEngine({ getToolsForSet: () => [] }, null, {
    getMode: () => 'simple',
    getResultSelection: () => ({ provider: 'check' }),
  });
  engine._getRecipeSystem = () => system;
  return async ({ contributions = [], modifierIdsAllowed = null, decision = {} } = {}) => {
    const { privateEvaluation } = await describeVersionedCheck(engine, {
      actor: ACTOR,
      componentSourceActors: [],
      recipe: { id: 'recipe', name: 'Tonic', craftingSystemId: 'sys' },
      step: { id: 'step' },
      stepIndex: 0,
      selectedSet: { id: 'set' },
      prepareTools: async () => [],
      contributions,
      modifierIdsAllowed,
    });
    return evaluatePreparedRunCheck(privateEvaluation, ACTOR, decision);
  };
}

describe('a group contribution on a prepared check', () => {
  it('moves a roll-high total', async () => {
    const check = craftingCheck({});
    const [helped, plain] = [await check({ contributions: HELP }), await check()];
    assert.equal(helped.data.total, plain.data.total + HELP[0].value);
  });

  it('moves a roll-under target with a group term', async () => {
    const check = craftingCheck({ evaluation: UNDER });
    const [helped, plain] = [await check({ contributions: HELP }), await check()];
    assert.equal(helped.data.target, plain.data.target + HELP[0].value);
    const sources = helped.data.targetTerms.map((term) => term.source).filter(Boolean);
    assert.deepEqual(sources, ['group']);
  });

  for (const destination of ['pool', 'threshold']) {
    it(`moves a count ${destination}`, async () => {
      const evaluation = normalizeCheckEvaluation(
        countEvaluation({ modifierDestination: destination })
      );
      const check = craftingCheck({ rollFormula: '', evaluation });
      const [helped, plain] = await withCountDice(async () => [
        (await check({ contributions: HELP })).countDisplay,
        (await check()).countDisplay,
      ]);
      const moved =
        destination === 'pool'
          ? helped.pool.rolled - plain.pool.rolled
          : plain.threshold.effective - helped.threshold.effective;
      assert.equal(moved, HELP[0].value);
    });
  }
});

describe('a modifier subset', () => {
  const totals = async (system, requests) => {
    const answers = [];
    for (const request of requests) answers.push((await salvage(system, request)).data.total);
    return answers;
  };

  for (const mode of MODES) {
    it(`bounds each salvage runner, ignoring an id the check does not mark: ${mode}`, async () => {
      const [none] = await totals(salvageSystem({ mode }), [{}]);
      const system = salvageSystem({ mode, marked: ['flat', 'big'] });
      const [whole, subset] = await totals(system, [{}, { modifierIdsAllowed: ['flat', 'stray'] }]);
      assert.deepEqual([whole - none, subset - none], [VALUE.flat + VALUE.big, VALUE.flat]);
    });
  }

  it('allows nothing when empty, and leaves the context unchanged when not an array', async () => {
    const [none] = await totals(salvageSystem(), [{}]);
    const system = salvageSystem({ marked: ['flat', 'big'] });
    const [empty, text, object, whole] = await totals(system, [
      { modifierIdsAllowed: [] },
      { modifierIdsAllowed: 'flat' },
      { modifierIdsAllowed: {} },
      {},
    ]);
    assert.equal(empty, none);
    assert.deepEqual([text, object], [whole, whole]);
  });

  it('never admits under bySubject a modifier the pick cap left out', async () => {
    const component = {
      id: 'ore',
      name: 'Ore',
      salvage: { enabled: true, checkModifierIds: ['flat', 'big', 'third'] },
    };
    const system = salvageSystem({
      policy: 'bySubject',
      marked: ['flat', 'big', 'third'],
      settings: { maxModifierPicks: 2 },
    });
    const [none] = await totals(salvageSystem(), [{}]);
    const at = async (modifierIdsAllowed) =>
      (await salvage(system, { modifierIdsAllowed }, component)).data.total - none;
    assert.deepEqual(
      [await at(null), await at(['third']), await at(['big', 'third'])],
      [VALUE.flat + VALUE.big, 0, VALUE.big]
    );
  });

  for (const [policy, settings] of [
    ['playerPicks', { maxModifierPicks: 1 }],
    ['highest', { highestModifierCount: 1 }],
  ]) {
    it(`keeps the ${policy} limit inside the subset`, async () => {
      const [none] = await totals(salvageSystem(), [{}]);
      const system = salvageSystem({ policy, marked: ['flat', 'big', 'third'], settings });
      const [both, flat] = await totals(system, [
        { modifierIdsAllowed: ['flat', 'big'] },
        { modifierIdsAllowed: ['flat'] },
      ]);
      assert.deepEqual([both - none, flat - none], [VALUE.big, VALUE.flat]);
    });
  }

  it('is captured by the prepared check, so a decision outside it has no effect', async () => {
    const check = craftingCheck({}, { policy: 'playerPicks', marked: ['flat', 'big'] });
    const none = (await craftingCheck({})()).data.total;
    const decision = { modifierIds: ['big'] };
    const chosen = (await check({ decision })).data.total;
    const bounded = (await check({ decision, modifierIdsAllowed: ['flat'] })).data.total;
    assert.deepEqual([chosen - none, bounded - none], [VALUE.big, VALUE.flat]);
  });
});
