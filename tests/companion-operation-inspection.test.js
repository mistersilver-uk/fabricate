/**
 * The stored-intent inspection over records the real executor wrote, with one subwrite turned
 * uncertain, and the executor completing a record whose other effect a GM waived.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { ActorPropertyCoinSpender } from '../src/systems/CoinSpenders.js';
import { createCompanionOperationEffectExecutor } from '../src/systems/companionOperationEffects.js';
import { observeCompanionOperationRecord } from '../src/systems/companionOperationRecord.js';

import {
  OPERATION_ID,
  makeWorldActor,
  rewardPlan,
  rewardWorld,
} from './helpers/companionRewardWorld.js';

const HERO = 'HeroActor0000001';
const SYSTEM = Object.freeze({ id: 'sys-1', name: 'Test System' });
const UNITS = [
  { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [] },
];
const OTHER_MARKER = { operationId: 'ZzCdEfGhIjKlMn01', effectId: 'later', subwriteId: 'r0' };

function seamsFor(actors) {
  const byId = new Map(actors.map((actor) => [actor.id, actor]));
  return {
    resolveActor: (id) => byId.get(id) ?? null,
    resolveSystem: (id) => (id === SYSTEM.id ? SYSTEM : null),
    resolveComponent: (_system, id) => ({ id, name: id, registeredItemUuid: null }),
    findComponentItems: async (actor, component) =>
      actor.items.filter((item) => item.name === component.name),
    resolveSourceItem: async () => null,
    resolveRecipe: (id) => ({ id }),
    resolveRecipeSystem: () => SYSTEM,
    isKnowledgeObservable: () => true,
    readFlag: (actor, key, fallback) => actor._source.flags.fabricate?.fabricate?.[key] ?? fallback,
    writeFlag: (actor, key, value) => actor.update({ [`flags.fabricate.fabricate.${key}`]: value }),
    getCurrencyConfig: () => ({ spendStrategy: 'actorProperty', units: UNITS, macros: {} }),
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
  };
}

const EFFECTS = [
  [
    'award',
    'componentAward',
    {
      systemId: SYSTEM.id,
      recipients: [{ actorId: HERO, awards: [{ componentId: 'iron', quantity: 2 }] }],
    },
  ],
  ['credit', 'currencyCredit', { unitId: 'gp', recipients: [{ actorId: HERO, amount: 5 }] }],
  [
    'grant',
    'recipeKnowledgeGrant',
    { grantedBy: 'Quest', recipients: [{ actorId: HERO, recipeIds: ['recipe-a'] }] },
  ],
];
const SUBWRITES = { award: 'r0.a0', credit: 'r0', grant: 'r0.k0' };

/** Every effect applied by the real executor, then the hero and the completed record. */
async function landedWorld() {
  const hero = makeWorldActor(HERO, { system: { currency: { gp: 1 } } });
  const world = rewardWorld();
  const seams = seamsFor([hero]);
  await world.store().accept({ operationId: OPERATION_ID, plan: rewardPlan(EFFECTS) });
  const executor = createCompanionOperationEffectExecutor({ ...seams, clock: world.clock });
  const { record } = await world.store().read(OPERATION_ID);
  assert.equal((await executor({ record, heldClaim: world.heldClaim() })).status, 'completed');
  return { hero, world, executor, record: world.record() };
}

/** The completed record with `effectId`'s subwrite settled uncertain, as recovery leaves it. */
function uncertainAt(record, effectId) {
  const next = structuredClone(record);
  const slot = next.effectStates.find((entry) => entry.effectId === effectId);
  const subwrite = slot.evidence.subwrites[0];
  Object.assign(subwrite, { phase: 'uncertain', receipt: null });
  subwrite.failure = { reason: 'recoveryUnproven', detail: null };
  slot.phase = 'reviewRequired';
  return observeCompanionOperationRecord({ ...next, state: 'reviewRequired', outcome: null });
}

const inspect = (executor, record, effectId) =>
  executor.inspect({
    record: uncertainAt(record, effectId),
    effectId,
    subwriteId: SUBWRITES[effectId],
  });

const receiptOf = (record, effectId) =>
  record.effectStates.find((slot) => slot.effectId === effectId).evidence.subwrites[0].receipt;

test('a landed write inspects landed with the receipt the write produced, and writes nothing', async () => {
  const { hero, world, executor, record } = await landedWorld();
  const before = {
    updates: hero.updates.length,
    creates: hero.createCalls.length,
    record: world.record(),
  };
  for (const effectId of Object.keys(SUBWRITES)) {
    const answer = await inspect(executor, record, effectId);
    assert.deepEqual(answer, { status: 'landed', receipt: receiptOf(record, effectId) });
  }
  assert.deepEqual(
    { updates: hero.updates.length, creates: hero.createCalls.length, record: world.record() },
    before
  );
});

test('the inspection judges the stored intent, never a fresh plan', async () => {
  const { hero, record } = await landedWorld();
  const throwing = () => {
    throw new Error('configuration broken');
  };
  const executor = createCompanionOperationEffectExecutor({
    ...seamsFor([hero]),
    resolveSystem: throwing,
    getCurrencyConfig: () => ({ spendStrategy: 'macro', units: UNITS, macros: {} }),
    resolveRecipe: throwing,
  });
  for (const effectId of Object.keys(SUBWRITES)) {
    assert.equal((await inspect(executor, record, effectId)).status, 'landed');
  }
});

test('the marker alone proves a write whose value moved since', async () => {
  const { hero, executor, record } = await landedWorld();
  hero.items[0]._source.system.quantity = 7;
  hero._source.system.currency.gp = 40;
  for (const effectId of ['award', 'credit']) {
    assert.deepEqual(await inspect(executor, record, effectId), {
      status: 'marked',
      receipt: null,
    });
  }
});

test('a marker a later write replaced reads unproven, a stated limit', async () => {
  const { hero, executor, record } = await landedWorld();
  hero.items[0]._source.flags.fabricate.companionEffect = OTHER_MARKER;
  hero._source.flags.fabricate.companionEffect = OTHER_MARKER;
  hero._source.flags.fabricate.fabricate.learnedRecipes = {};
  for (const effectId of Object.keys(SUBWRITES)) {
    assert.deepEqual(await inspect(executor, record, effectId), {
      status: 'unproven',
      receipt: null,
    });
  }
});

test('a kind or strategy with no check answers none', async () => {
  const { executor, record } = await landedWorld();
  const macro = uncertainAt(record, 'credit');
  Object.assign(macro.effectStates[1].evidence.subwrites[0].intent, {
    strategy: 'macro',
    postValues: null,
  });
  const where = { effectId: 'credit', subwriteId: 'r0' };
  assert.deepEqual(await executor.inspect({ record: macro, ...where }), {
    status: 'none',
    receipt: null,
  });
  const take = uncertainAt(record, 'award');
  take.plan.effects[0].kind = 'pooledHoldingsConsume';
  const answer = await executor.inspect({ record: take, effectId: 'award', subwriteId: 'r0.a0' });
  assert.equal(answer.status, 'none');
});

test('a target that does not resolve exactly, or a check that throws, is unavailable', async () => {
  const { hero, record } = await landedWorld();
  const lookups = [];
  let resolved = hero;
  const executor = createCompanionOperationEffectExecutor({
    resolveActor: (id) => {
      lookups.push(id);
      if (resolved instanceof Error) throw resolved;
      return resolved;
    },
  });
  const stored = uncertainAt(record, 'award');
  for (const actorUuid of ['Scene.s1.Token.t1.Actor.HeroActor0000001', 'Actor.hero', null]) {
    const moved = structuredClone(stored);
    moved.effectStates[0].evidence.subwrites[0].target.actorUuid = actorUuid;
    const answer = await executor.inspect({
      record: moved,
      effectId: 'award',
      subwriteId: 'r0.a0',
    });
    assert.equal(answer.status, 'unavailable');
  }
  assert.deepEqual(lookups, [], 'no lookup for a uuid not of the form Actor.<id>');
  for (const answer of [
    { ...hero, uuid: 'Actor.OtherActor000001' },
    null,
    new Error('lookup threw'),
  ]) {
    resolved = answer;
    assert.equal((await inspect(executor, record, 'award')).status, 'unavailable');
  }
  const unknown = await executor.inspect({
    record: stored,
    effectId: 'award',
    subwriteId: 'r9.a9',
  });
  assert.equal(unknown.status, 'unavailable');
});

test('the executor completes a record whose other effect a GM waived', async () => {
  const hero = makeWorldActor(HERO, { system: { currency: { gp: 1 } } });
  const world = rewardWorld();
  const ghost = { ...EFFECTS[1][2], recipients: [{ actorId: 'GhostActor000001', amount: 5 }] };
  const plan = rewardPlan([EFFECTS[0], ['lost', 'currencyCredit', ghost]]);
  await world.store().accept({ operationId: OPERATION_ID, plan });
  const waived = await world.store().applyCommand(OPERATION_ID, {
    commandId: 'Cmd0000000000001',
    requestId: 'request-1',
    expectedRevision: 0,
    command: 'waive',
    effectIds: ['lost'],
    reason: 'Paid by hand',
    userId: 'gm',
  });
  assert.equal(waived.status, 'updated');
  const executor = createCompanionOperationEffectExecutor({
    ...seamsFor([hero]),
    clock: world.clock,
  });
  const summary = await executor({ record: waived.record, heldClaim: world.heldClaim() });
  assert.equal(summary.status, 'completed');
  const completed = world.record();
  assert.equal(completed.state, 'completedWithOmissions');
  assert.equal(completed.outcome.effects[1].waiver.reason, 'Paid by hand');
  assert.deepEqual(completed.outcome.effects[1].subwrites, []);
});
