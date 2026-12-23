/** `describeSystemCheck`'s direction, expression, dice pool and withheld modifiers. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { COMPANION_OUTCOMES } from '../src/systems/companionContract.js';
import { describeSystemCheck } from '../src/systems/companionSystemCheck.js';

import { installCountDice } from './helpers/countEngineDice.js';
import { countEvaluation } from './helpers/countFixtures.js';
import {
  installClient,
  installRoll,
  makeSeams,
  makeSystem,
  roll,
} from './helpers/systemCheckFixtures.js';

const O = COMPANION_OUTCOMES;
const REFERENCE = { systemId: 'sys-1', checkKind: 'crafting' };

const skill = (direction) => ({
  product: 'sum',
  direction,
  target: { source: 'attribute', expression: '@skill', adjustmentKind: 'add', baseAdjustment: 0 },
});

const described = (system, { isGm = true } = {}) =>
  describeSystemCheck(REFERENCE, makeSeams({ isGm, system }).seams);

const GRADES = [
  ['over', 'meet', O.checkPassed],
  ['over', 'exceed', O.checkFailed],
  ['under', 'meet', O.checkPassed],
  ['under', 'exceed', O.checkFailed],
];

describe('describeSystemCheck says how the roll grades its target', () => {
  for (const [direction, compare, graded] of GRADES) {
    it(`answers ${direction} and ${compare} as a roll at the target grades them`, async () => {
      installClient();
      installRoll(10);
      const evaluation = { product: 'sum', direction, target: { source: 'fixed' } };
      const system = makeSystem({
        marked: [],
        check: { dc: 10, evaluation, thresholdMode: compare },
      });
      const { target } = described(system);
      assert.deepEqual([target.direction, target.compare], [direction, compare]);
      assert.equal((await roll({}, makeSeams({ system }))).outcome, graded);
    });
  }

  for (const [direction, compare, graded] of GRADES) {
    it(`describes a ${direction} ${compare} pool as one die at its threshold counts`, async () => {
      installClient();
      const dice = installCountDice({ faces: [5] });
      const evaluation = countEvaluation({ direction, base: '1', threshold: '5', required: 1 });
      const system = makeSystem({ marked: [], check: { evaluation, thresholdMode: compare } });
      const { pool, target } = described(system);
      assert.deepEqual(
        [pool.direction, pool.compare, pool.base, pool.threshold, pool.die],
        [direction, compare, '1', '5', 10]
      );
      assert.equal(target.direction, null);
      try {
        assert.equal((await roll({}, makeSeams({ system }))).outcome, graded);
      } finally {
        dice.restore();
      }
    });
  }
});

describe('describeSystemCheck names a character value by where Fabricate shows it', () => {
  it('names it to a GM, to a player only under a roll-under check, and never for a fixed target', () => {
    const over = makeSystem({ check: { evaluation: skill('over') } });
    const under = makeSystem({ check: { evaluation: skill('under') } });
    assert.equal(described(over).target.expression, '@skill');
    assert.equal(described(over, { isGm: false }).target.expression, null);
    assert.equal(described(under, { isGm: false }).target.expression, '@skill');
    assert.equal(described(makeSystem()).target.expression, null);
  });
});

describe('describeSystemCheck describes a count pool as stored', () => {
  it('answers every rule the roll reads, frozen', () => {
    const evaluation = countEvaluation({
      base: '@skill',
      threshold: '6',
      required: 2,
      modifierDestination: 'threshold',
      zeroPoolFails: false,
      explode: { enabled: true, faces: { kind: 'from', value: 9 }, once: true },
      cancel: { enabled: true, faces: { kind: 'worst', value: null } },
      additionalDice: {
        enabled: true,
        source: 'path',
        path: 'resources.luck',
        max: 3,
        label: 'Luck',
      },
    });
    const { pool } = described(makeSystem({ check: { evaluation, thresholdMode: 'exceed' } }));
    assert.deepEqual(pool, {
      die: 10,
      base: '@skill',
      threshold: '6',
      required: 2,
      direction: 'over',
      compare: 'exceed',
      modifierDestination: 'threshold',
      zeroPoolFails: false,
      explode: { kind: 'from', value: 9, once: true },
      cancel: { kind: 'worst', value: null },
      additionalDice: { source: 'path', path: 'resources.luck', max: 3, label: 'Luck' },
    });
    assert.ok(Object.isFrozen(pool) && Object.isFrozen(pool.explode));
    assert.ok(Object.isFrozen(pool.additionalDice));
  });

  it('tells a player the plain numbers and no character path', () => {
    const poolFor = (terms) => {
      const evaluation = countEvaluation({
        ...terms,
        additionalDice: {
          enabled: true,
          source: 'path',
          path: 'resources.luck',
          max: 3,
          label: 'Luck',
        },
      });
      return described(makeSystem({ check: { evaluation } }), { isGm: false }).pool;
    };
    const named = poolFor({ base: '@skill', threshold: '@skill' });
    assert.deepEqual([named.base, named.threshold], [null, null]);
    assert.deepEqual([named.additionalDice.path, named.additionalDice.label], [null, 'Luck']);
    const plain = poolFor({ base: '4', threshold: '6' });
    assert.deepEqual([plain.base, plain.threshold], ['4', '6']);
  });

  it('answers off rules as null, and no pool for a sum or a slot that rolls none', () => {
    const { pool } = described(makeSystem({ check: { evaluation: countEvaluation() } }));
    assert.deepEqual([pool.explode, pool.cancel, pool.additionalDice], [null, null, null]);
    assert.equal(described(makeSystem()).pool, null);
    assert.equal(described(makeSystem({ mode: 'progressive' })).pool, null);
  });
});

describe('describeSystemCheck names the library modifiers it does not offer, to a GM', () => {
  it('lists them for a GM, and answers a player null rather than an empty list', () => {
    const system = makeSystem({ marked: ['m-keen'] });
    assert.deepEqual(described(system).withheldModifierIds, ['m-steady', 'm-unmarked']);
    assert.ok(Object.isFrozen(described(system).withheldModifierIds));
    assert.equal(described(system, { isGm: false }).withheldModifierIds, null);
  });

  it('answers a GM an empty list when the check offers every entry', () => {
    const system = makeSystem({ marked: ['m-keen', 'm-steady', 'm-unmarked'] });
    assert.deepEqual(described(system).withheldModifierIds, []);
  });
});

describe('a refused description answers none of them', () => {
  it('answers pool and withheldModifierIds null', () => {
    const refused = describeSystemCheck({ ...REFERENCE, checkKind: 'brewing' }, makeSeams().seams);
    assert.equal(refused.outcome, O.invalidCheckKind);
    assert.deepEqual([refused.pool, refused.withheldModifierIds], [null, null]);
  });
});
