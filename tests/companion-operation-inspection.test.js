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
  giveItem,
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

/** `effects` run once by the real executor over a hero `setup` may give items to. */
async function runWorld(effects, { hooks = {}, setup = () => {} } = {}) {
  const hero = makeWorldActor(HERO, { system: { currency: { gp: 1 } }, hooks });
  setup(hero);
  const world = rewardWorld();
  const seams = seamsFor([hero]);
  await world.store().accept({ operationId: OPERATION_ID, plan: rewardPlan(effects) });
  const executor = createCompanionOperationEffectExecutor({ ...seams, clock: world.clock });
  const { record } = await world.store().read(OPERATION_ID);
  const summary = await executor({ record, heldClaim: world.heldClaim() });
  return { hero, world, executor, summary, record: world.record() };
}

/** Every effect applied by the real executor, then the hero and the completed record. */
async function landedWorld(effects = EFFECTS, options = {}) {
  const landed = await runWorld(effects, options);
  assert.equal(landed.summary.status, 'completed');
  return landed;
}

/** The completed record with `effectId`'s subwrite settled uncertain, as recovery leaves it. */
function uncertainAt(record, effectId, index = 0) {
  const next = structuredClone(record);
  const slot = next.effectStates.find((entry) => entry.effectId === effectId);
  const subwrite = slot.evidence.subwrites[index];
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

const receiptOf = (record, effectId, index = 0) =>
  record.effectStates.find((slot) => slot.effectId === effectId).evidence.subwrites[index].receipt;

const award = (...quantities) => [
  'award',
  'componentAward',
  {
    systemId: SYSTEM.id,
    recipients: [
      {
        actorId: HERO,
        awards: quantities.map((quantity, index) => ({ componentId: `c${index}`, quantity })),
      },
    ],
  },
];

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

test('a stored payload the inspection cannot read is unavailable', async () => {
  const { executor, record } = await landedWorld();
  const award = uncertainAt(record, 'award');
  award.plan.effects[0].payload.recipients[0].awards[0].quantity = null;
  const grant = uncertainAt(record, 'grant');
  grant.plan.effects[2].payload.grantedBy = 7;
  for (const [stored, effectId] of [
    [award, 'award'],
    [grant, 'grant'],
  ]) {
    const where = { record: stored, effectId, subwriteId: SUBWRITES[effectId] };
    assert.deepEqual(await executor.inspect(where), { status: 'unavailable', receipt: null });
  }
});

test("an award's later entry is judged by its own marker and quantity", async () => {
  let creates = 0;
  const create = () => {
    creates += 1;
    if (creates === 2) throw new Error('socket lost');
  };
  const lost = await runWorld([award(2, 2)], { hooks: { create } });
  const where = { effectId: 'award', subwriteId: 'r0.a1' };
  assert.equal(lost.record.effectStates[0].evidence.subwrites[1].phase, 'uncertain');
  const unproven = await lost.executor.inspect({ record: lost.record, ...where });
  assert.deepEqual(unproven, { status: 'unproven', receipt: null });

  const { executor, record } = await landedWorld([award(2, 3)]);
  const answer = await executor.inspect({ record: uncertainAt(record, 'award', 1), ...where });
  assert.deepEqual(answer, { status: 'landed', receipt: receiptOf(record, 'award', 1) });
});

test('a stacked award inspects landed with its stacked receipt, then marked once moved', async () => {
  const setup = (hero) => giveItem(hero, { name: 'c0', system: { quantity: 3 }, flags: {} });
  const { hero, executor, record } = await landedWorld([award(2)], { setup });
  const receipt = receiptOf(record, 'award');
  assert.equal(receipt.stacked, true);
  const stored = uncertainAt(record, 'award');
  const where = { record: stored, effectId: 'award', subwriteId: 'r0.a0' };
  assert.deepEqual(await executor.inspect(where), { status: 'landed', receipt });
  hero.items[0]._source.system.quantity = 9;
  assert.deepEqual(await executor.inspect(where), { status: 'marked', receipt: null });
});

test('a kind or strategy with no check answers none', async () => {
  const { executor, record } = await landedWorld();
  const where = { effectId: 'credit', subwriteId: 'r0' };
  for (const strategy of ['macro', 'actorInventory']) {
    const stored = uncertainAt(record, 'credit');
    Object.assign(stored.effectStates[1].evidence.subwrites[0].intent, { strategy });
    assert.deepEqual(await executor.inspect({ record: stored, ...where }), {
      status: 'none',
      receipt: null,
    });
  }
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
  const unreadable = Object.defineProperty({ ...hero }, 'items', {
    get() {
      throw new Error('items unreadable');
    },
  });
  for (const answer of [
    { ...hero, uuid: 'Actor.OtherActor000001' },
    { ...hero, isToken: true },
    null,
    new Error('lookup threw'),
    unreadable,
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

test('the executor completes a record whose other effects a GM waived, one after it failed', async () => {
  const hero = makeWorldActor(HERO, { system: { currency: { gp: 1 } } });
  const world = rewardWorld();
  const ghost = (actorId) => ({ ...EFFECTS[1][2], recipients: [{ actorId, amount: 5 }] });
  const plan = rewardPlan([
    EFFECTS[0],
    ['lost', 'currencyCredit', ghost('GhostActor000001')],
    ['failed', 'currencyCredit', ghost('GhostActor000002')],
  ]);
  await world.store().accept({ operationId: OPERATION_ID, plan });
  const waive = (effectId, index) =>
    world.store().applyCommand(OPERATION_ID, {
      commandId: `Cmd000000000000${index}`,
      requestId: `request-${index}`,
      expectedRevision: world.record().revision,
      command: 'waive',
      effectIds: [effectId],
      reason: 'Paid by hand',
      userId: 'gm',
    });
  assert.equal((await waive('lost', 1)).status, 'updated');
  const executor = createCompanionOperationEffectExecutor({
    ...seamsFor([hero]),
    clock: world.clock,
  });
  const run = () => executor({ record: world.record(), heldClaim: world.heldClaim() });
  await run();
  assert.equal(world.record().effectStates[2].phase, 'knownFailure');
  assert.equal((await waive('failed', 2)).status, 'updated');
  assert.equal((await run()).status, 'completed');
  const completed = world.record();
  assert.equal(completed.state, 'completedWithOmissions');
  assert.deepEqual(
    completed.outcome.effects.map(({ waiver }) => waiver?.reason ?? null),
    [null, 'Paid by hand', 'Paid by hand']
  );
  assert.deepEqual(completed.outcome.effects[1].subwrites, []);
  assert.equal(hero.items.length, 1);
});
