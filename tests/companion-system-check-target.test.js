/** `describeSystemCheck`'s `target`: the slot's own target, read by the rule the roll uses. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { COMPANION_OUTCOMES } from '../src/systems/companionContract.js';
import { describeSystemCheck } from '../src/systems/companionSystemCheck.js';

import { countEvaluation } from './helpers/countFixtures.js';
import {
  FabricateFacadeUnderTest,
  installFacadeGame,
  makeFacadeActor,
} from './helpers/fabricateFacadeHarness.js';
import {
  installClient,
  installRoll,
  makeSeams,
  makeSystem,
  roll,
} from './helpers/systemCheckFixtures.js';

const O = COMPANION_OUTCOMES;
const REFERENCE = { systemId: 'sys-1', checkKind: 'crafting' };

const SKILL = Object.freeze({
  product: 'sum',
  direction: 'over',
  target: { source: 'attribute', expression: '@skill', adjustmentKind: 'add', baseAdjustment: 2 },
});

const skilled = (skill) => ({ getRollData: () => ({ skill }) });

function targetOf(system, { isGm = true, actor = null } = {}) {
  const { seams } = makeSeams({ isGm, system });
  return describeSystemCheck(REFERENCE, { ...seams, actor }).target;
}

describe('describeSystemCheck answers the slot target', () => {
  it('answers a fixed target as its DC, met or beaten as the slot compares', () => {
    assert.deepEqual(targetOf(makeSystem()), {
      source: 'dc',
      value: 10,
      direction: 'over',
      compare: 'meet',
      adjustmentKind: null,
      expression: null,
      actorValue: null,
    });
    assert.equal(targetOf(makeSystem({ check: { thresholdMode: 'exceed' } })).compare, 'exceed');
    const routed = targetOf(makeSystem({ mode: 'routedByCheck', check: { dc: 12 } }));
    assert.deepEqual([routed.source, routed.value], ['dc', 12]);
  });

  it('answers the DC the roll grades against', async () => {
    installClient();
    installRoll(13);
    for (const check of [{ dc: 11 }, { dc: 11, dcMode: 'dynamic', macroUuid: 'Macro.dc' }]) {
      const system = makeSystem({ marked: [], check });
      const rolled = await roll({}, makeSeams({ system }));
      assert.equal(targetOf(system).value, 11);
      assert.equal(rolled.evaluation.target, 11);
    }
  });

  it('answers the character value the roll grades against', async () => {
    installClient();
    installRoll(13);
    const actor = { ...skilled(9), id: 'actor-skilled' };
    for (const mode of ['simple', 'routedByCheck']) {
      const system = makeSystem({ mode, marked: [], check: { evaluation: SKILL } });
      const rolled = await roll({ actor }, makeSeams({ system }));
      assert.equal(rolled.evaluation.target, 11);
      assert.equal(targetOf(system, { actor }).actorValue, 11);
    }
  });

  it('answers a gathering slot by the economy mode it follows', () => {
    const system = makeSystem();
    const targetIn = (gatheringMode) =>
      describeSystemCheck(
        { ...REFERENCE, checkKind: 'gathering' },
        makeSeams({ system, gatheringMode }).seams
      ).target;
    assert.equal(targetIn('routed').value, 10);
    assert.equal(targetIn('progressive'), null);
  });

  it('answers a character value as its default adjustment, and its value only for an actor', () => {
    const system = makeSystem({ check: { evaluation: SKILL } });
    assert.deepEqual(targetOf(system), {
      source: 'adjustment',
      value: 2,
      direction: 'over',
      compare: 'meet',
      adjustmentKind: 'add',
      expression: '@skill',
      actorValue: null,
    });
    assert.equal(targetOf(system, { actor: skilled(9) }).actorValue, 11);
    assert.equal(targetOf(system, { actor: { getRollData: () => ({}) } }).actorValue, null);
  });

  it('answers a count as the successes it needs, with no compare', () => {
    const system = makeSystem({ check: { evaluation: countEvaluation({ required: 3 }) } });
    assert.deepEqual(targetOf(system), {
      source: 'successes',
      value: 3,
      direction: null,
      compare: null,
      adjustmentKind: null,
      expression: null,
      actorValue: null,
    });
  });

  const NONE = [
    [
      'a routed slot graded by its value ranges',
      makeSystem({ mode: 'routedByCheck', check: { type: 'fixed' } }),
    ],
    ['a progressive slot', makeSystem({ mode: 'progressive' })],
  ];
  for (const [label, system] of NONE) {
    it(`answers null for ${label}`, () => {
      const { seams } = makeSeams({ system });
      const described = describeSystemCheck(REFERENCE, seams);
      assert.equal(described.outcome, O.read);
      assert.equal(described.target, null);
    });
  }

  it('answers null on a refusal', () => {
    const { seams } = makeSeams();
    assert.equal(describeSystemCheck({ ...REFERENCE, checkKind: 'brewing' }, seams).target, null);
  });

  it('tells a player the same target, frozen, less an expression the prompt does not show', () => {
    const asGm = targetOf(makeSystem({ check: { evaluation: SKILL } }));
    const { seams } = makeSeams({
      isGm: false,
      system: makeSystem({ check: { evaluation: SKILL } }),
    });
    const described = describeSystemCheck(REFERENCE, seams);
    assert.deepEqual(described.target, { ...asGm, expression: null });
    assert.ok(Object.isFrozen(described.target));
  });
});

describe('the facade resolves a character value only for an actor the caller may read', () => {
  const PLAYER = { id: 'user-player', isGM: false };

  it('answers the owned actor its value and an unowned one none', async () => {
    const system = makeSystem({ check: { evaluation: SKILL } });
    const owned = makeFacadeActor('owned', { ownerUserIds: [PLAYER.id] });
    const other = makeFacadeActor('other');
    for (const actor of [owned, other]) actor.getRollData = () => ({ skill: 9 });
    installFacadeGame({ user: PLAYER, actors: [owned, other] });
    const facade = new FabricateFacadeUnderTest({
      ready: true,
      craftingSystemManager: { getSystem: (id) => (id === system.id ? system : null) },
      systemCheckSeams: makeSeams({ isGm: false, system }).seams,
    });
    delete facade._systemCheckSeams;
    const actorValue = async (actorId) =>
      (await facade.describeSystemCheck({ ...REFERENCE, actorId })).target.actorValue;
    assert.equal(await actorValue('owned'), 11);
    assert.equal(await actorValue('other'), null);
  });
});
