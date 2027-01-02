/**
 * The group seam through the real runners: a combined result replaces the roll of a prepared
 * check and of a salvage check, in every evaluation and routing, and is graded by the existing
 * graders; modifier help lands as a `group` benefit; a Group Stage subset bounds every decision.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { evaluatePreparedRunCheck } from '../../src/systems/checkRoll.js';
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
import { installTermBearingRoll } from '../helpers/termBearingRoll.js';

const OVER = { product: 'sum', direction: 'over', target: { source: 'fixed' } };
const UNDER = { product: 'sum', direction: 'under', target: { source: 'fixed' } };
const ACTOR = { id: 'roller', uuid: 'Actor.roller', name: 'Roller', getRollData: () => ({}) };
const TIERS = [
  { id: 'fine', name: 'Fine', success: true, breakTools: false, dc: 0 },
  { id: 'botch', name: 'Botch', success: false, breakTools: false, dc: -5 },
];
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
const LIBRARY = [
  { id: 'flat', label: 'Flat', expression: '2' },
  { id: 'big', label: 'Big', expression: '5' },
];
const HELP = [{ source: 'group', label: 'Help', form: 'scalar', value: 3 }];
const replaced = (replacesRoll) => ({ replacesRoll });

let constructed = [];
let restore = () => {};

beforeEach(() => {
  constructed = [];
  // The double rolls the middle face, 11 on a d20.
  const dice = installTermBearingRoll({
    onConstruct: (roll) => {
      constructed.push(roll._formula);
    },
  });
  Reflect.set(globalThis, 'game', { user: { id: 'user-1', name: 'GM' } });
  restore = dice.restore;
});

afterEach(() => {
  restore();
  Reflect.deleteProperty(globalThis, 'game');
});

/** A prepared summed check of `kind` against 14, carrying the GM's `group` when given. */
function prepared({ kind = 'simple', evaluation = OVER, group = null, triggers = [] } = {}) {
  const graded = kind !== 'progressive';
  const mode = { simple: 'simple', routed: 'routedByCheck', progressive: 'progressive' }[kind];
  return {
    mode,
    slot: kind,
    rollFormula: '1d20',
    checkConfig: { rollFormula: '1d20', dc: 14, evaluation, checkBreakage: { triggers } },
    decisionPolicy: {
      dc: graded ? 14 : null,
      target: graded ? 14 : null,
      targetSource: graded ? 'fixed' : null,
      targetTerms: graded ? [{ kind: 'anchor', value: 14 }] : null,
      thresholdMode: 'meet',
      type: kind === 'routed' ? 'relative' : null,
      relativeOutcomes: kind === 'routed' ? TIERS : [],
      fixedOutcomes: [],
      clampToNearest: kind === 'routed',
      minOutcomeId: null,
      ...(group && { group }),
    },
  };
}

const run = (preparation) => evaluatePreparedRunCheck(preparation, ACTOR, {});

describe('a combined result on a prepared summed check', () => {
  it('grades a staged mean of 13.5 against 14 as a failure, rolling and posting nothing', async () => {
    const failed = await run(prepared({ group: replaced({ total: 13.5 }) }));
    const passed = await run(prepared({ group: replaced({ total: 14 }) }));
    assert.deepEqual([failed.success, failed.data.total, passed.success], [false, 13.5, true]);
    assert.deepEqual(failed.data.diceGroups, []);
    assert.ok(!('rollHandoff' in failed), 'a replaced roll hands nothing back');
    assert.deepEqual(constructed, []);
    const plain = await run(prepared());
    assert.equal(plain.data.total, 11, 'without the group option the check still rolls');
  });

  it('grades roll-under against the mean stage target, evidenced as a group benefit', async () => {
    const targetDelta = targetDeltaFor(14, sumGrading(UNDER), 9.5);
    const at = (total) =>
      run(prepared({ evaluation: UNDER, group: replaced({ total, targetDelta }) }));
    const failed = await at(10);
    assert.deepEqual(
      [failed.success, failed.data.target, (await at(9)).success],
      [false, 9.5, true]
    );
    const benefits = failed.data.targetTerms.filter((term) => term.kind === 'benefit');
    assert.deepEqual(benefits, [{ kind: 'benefit', value: targetDelta, source: 'group' }]);
    assert.equal(foldTargetTerms(failed.data.targetTerms), failed.data.target);
  });

  it('fires no dice trigger without dice, reads the combined total, and routes and spends it', async () => {
    const staged = await run(prepared({ triggers: [NAT_ONE], group: replaced({ total: 15 }) }));
    assert.deepEqual([staged.success, staged.data.forcedOutcome], [true, undefined]);
    const diceGroups = [{ groupId: 0, group: '1d20', sum: 1, results: [1] }];
    const final = await run(
      prepared({ triggers: [NAT_ONE], group: replaced({ total: 15, diceGroups }) })
    );
    assert.deepEqual([final.success, final.data.forcedOutcome], [false, 'failure']);
    const high = await run(prepared({ triggers: [HIGH_TOTAL], group: replaced({ total: 21 }) }));
    assert.equal(high.data.forcedOutcome, 'success');
    const routed = await run(prepared({ kind: 'routed', group: replaced({ total: 10 }) }));
    assert.equal(routed.data.outcomeId, 'botch');
    const progressive = await run(
      prepared({ kind: 'progressive', group: replaced({ total: 17.5 }) })
    );
    assert.equal(progressive.value, 17.5);
    assert.deepEqual(constructed, []);
  });
});

/** A prepared count check of `kind`, needing 2, carrying the GM's `group`. */
function preparedCount(kind, group, count = {}) {
  const preparation = preparedCountCheck({ count: { required: 2, ...count } });
  const mode = { simple: 'simple', routed: 'routedByCheck', progressive: 'progressive' }[kind];
  Object.assign(preparation, { mode, slot: kind });
  Object.assign(preparation.decisionPolicy, { group, type: 'relative', relativeOutcomes: TIERS });
  return preparation;
}

describe('a combined result on a prepared count check', () => {
  it('is graded as the net by the pass/fail, routed and progressive count graders', async () => {
    const dice = installCountDice({ faces: [], chat: false });
    try {
      const simple = async (total) => run(preparedCount('simple', replaced({ total })));
      const [met, missed] = [await simple(2), await simple(1)];
      assert.deepEqual([met.success, met.data.total, missed.success], [true, 2, false]);
      assert.equal(met.countDisplay.net, 2);
      const routed = await run(preparedCount('routed', replaced({ total: -3 })));
      assert.equal(routed.data.outcomeId, 'botch');
      const spent = await run(preparedCount('progressive', replaced({ total: -2 })));
      const kept = await run(preparedCount('progressive', replaced({ total: 3 })));
      assert.deepEqual([spent.value, kept.value], [0, 3]);
      assert.deepEqual(dice.constructed, []);
    } finally {
      dice.restore();
    }
  });

  it('grades a zero pool only when the combined result says so', async () => {
    const dice = installCountDice({ faces: [], chat: false });
    try {
      for (const kind of ['simple', 'routed', 'progressive']) {
        const zero = await run(preparedCount(kind, replaced({ total: 0, zeroPool: true })));
        assert.equal(zero.data.zeroPool, true, kind);
        assert.equal(zero.value, 0, kind);
      }
      const zero = await run(preparedCount('simple', replaced({ total: 2, zeroPool: true })));
      const counted = await run(preparedCount('simple', replaced({ total: 2 })));
      const emptyPool = await run(preparedCount('simple', replaced({ total: 2 }), { base: 0 }));
      assert.deepEqual([zero.success, counted.success, emptyPool.success], [false, true, true]);
    } finally {
      dice.restore();
    }
  });

  it('carries every field the count graders read, with the policy from the actor pool', async () => {
    const { evaluation } = preparedCountCheck().checkConfig;
    const options = { evaluation: normalizeCheckEvaluation(evaluation), reportVisibility: true };
    const settled = await settleGroupRolled({
      group: replaced({ total: 2 }),
      evaluation: options.evaluation,
      formula: '',
      options,
      actor: ACTOR,
      roll: () => assert.fail('a replaced result rolls nothing'),
    });
    const read = ['engine', 'total', 'diceGroups', 'policy', 'zeroPool', 'countProjection'];
    const displayed = ['modifierPlacement', 'rollMode', 'countTerms', 'thresholdSource'];
    for (const field of [...read, ...displayed]) assert.ok(Object.hasOwn(settled, field), field);
    assert.deepEqual([settled.policy.dice, settled.policy.threshold], [2, 8]);
  });
});

const COMPONENT = Object.freeze({ id: 'ore', name: 'Ore', salvage: { enabled: true } });

/** A salvage simple check over `check`, adding every `marked` library modifier. */
function salvageSystem(check, marked = ['flat', 'big']) {
  return {
    id: 'sys',
    salvageResolutionMode: 'simple',
    modifiers: LIBRARY,
    salvageCraftingCheck: {
      defaultModifierPolicy: 'addAll',
      defaultModifierIds: marked,
      simple: { rollFormula: '1d20', dc: 14, thresholdMode: 'meet', ...check },
    },
  };
}

const salvage = (system, request = {}) =>
  new CraftingEngine({}, null, {})._runSalvageCraftingCheck(COMPONENT, system, ACTOR, {
    interactive: false,
    ...request,
  });

describe('a combined result on a salvage check', () => {
  it('replaces the summed roll', async () => {
    const result = await salvage(salvageSystem({}), { group: replaced({ total: 13.5 }) });
    assert.deepEqual(
      [result.success, result.data.total, result.data.diceGroups],
      [false, 13.5, []]
    );
    assert.deepEqual(constructed, []);
  });

  it('replaces the count roll', async () => {
    const evaluation = normalizeCheckEvaluation(countEvaluation({ required: 2 }));
    const dice = installCountDice({ faces: [], chat: false });
    try {
      const result = await salvage(salvageSystem({ rollFormula: '', evaluation }), {
        group: replaced({ total: 2 }),
      });
      assert.deepEqual([result.success, result.data.total], [true, 2]);
      assert.deepEqual(dice.constructed, []);
    } finally {
      dice.restore();
    }
  });
});

describe('modifier help placed as a group benefit', () => {
  const none = salvageSystem({}, []);

  it('moves a roll-high total by 3', async () => {
    const helped = await salvage(none, { contributions: HELP });
    const plain = await salvage(none);
    assert.equal(helped.data.total, plain.data.total + 3);
  });

  it('moves a roll-under target by 3 and names group help on the Target row', async () => {
    const under = salvageSystem({ evaluation: UNDER }, []);
    const helped = await salvage(under, { contributions: HELP });
    const plain = await salvage(under);
    assert.equal(helped.data.target, plain.data.target + 3);
    const [row] = checkEvidenceRows(
      executedCheckDisplay(helped),
      createKeyedI18n({ fillSlots: true }).localize
    );
    assert.ok(mentions(row.text, 'FABRICATE.Check.Evidence.Group'), row.text);
  });

  for (const [destination, read] of [
    ['pool', (result) => result.countDisplay.pool],
    ['threshold', (result) => result.countDisplay.threshold],
  ]) {
    it(`moves a count ${destination} by 3`, async () => {
      const evaluation = normalizeCheckEvaluation(
        countEvaluation({ modifierDestination: destination })
      );
      const system = salvageSystem({ rollFormula: '', evaluation }, []);
      const dice = installCountDice({ faces: [9, 9, 9, 9, 9, 9, 9, 9, 9, 9], chat: false });
      try {
        const helped = read(await salvage(system, { contributions: HELP }));
        const plain = read(await salvage(system));
        const moved =
          destination === 'pool'
            ? helped.rolled - plain.rolled
            : plain.effective - helped.effective;
        assert.equal(moved, 3);
        assert.deepEqual(
          helped.terms.map((term) => term.source),
          ['group']
        );
      } finally {
        dice.restore();
      }
    });
  }
});

describe('a Group Stage modifier subset', () => {
  it('bounds a salvage roll to the subset, ignoring an id the check does not mark', async () => {
    const system = salvageSystem({});
    const whole = await salvage(system);
    const subset = await salvage(system, { modifierIdsAllowed: ['flat', 'stray'] });
    assert.deepEqual([whole.data.total, subset.data.total], [11 + 7, 11 + 2]);
  });

  it('is captured by the prepared check, so a decision outside it has no effect', async () => {
    const system = {
      id: 'sys',
      resolutionMode: 'simple',
      features: { craftingChecks: true },
      modifiers: LIBRARY,
      craftingCheck: {
        enabled: true,
        defaultModifierPolicy: 'playerPicks',
        defaultModifierIds: ['flat', 'big'],
        simple: { rollFormula: '1d20', dc: 10, dcMode: 'static' },
      },
    };
    const engine = new CraftingEngine({ getToolsForSet: () => [] }, null, {
      getMode: () => 'simple',
      getResultSelection: () => ({ provider: 'check' }),
    });
    engine._getRecipeSystem = () => system;
    const describe = (modifierIdsAllowed) =>
      describeVersionedCheck(engine, {
        actor: ACTOR,
        componentSourceActors: [],
        recipe: { id: 'recipe', name: 'Tonic', craftingSystemId: 'sys' },
        step: { id: 'step' },
        stepIndex: 0,
        selectedSet: { id: 'set' },
        prepareTools: async () => [],
        modifierIdsAllowed,
      });
    const picking = async (modifierIdsAllowed) => {
      const { privateEvaluation } = await describe(modifierIdsAllowed);
      const result = await evaluatePreparedRunCheck(privateEvaluation, ACTOR, {
        modifierIds: ['big'],
      });
      return result.data.total;
    };
    assert.deepEqual([await picking(null), await picking(['flat'])], [11 + 5, 11 + 2]);
  });
});
