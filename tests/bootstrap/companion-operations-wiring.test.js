/**
 * The companion operation service as bootstrap composes it: the real factory over the real
 * `Fabricate` facade and the real Journal run authority and store, reached through its one
 * ingress, a GM's module-socket request, against world actors whose writes land on `_source`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createCompanionOperationsForFabricate,
  createDeferredEffectExecutor,
} from '../../src/bootstrap/companionOperations.js';
import { ActorPropertyCoinSpender } from '../../src/systems/CoinSpenders.js';
import { COMPANION_OPERATION_SOCKET_KIND } from '../../src/systems/companionOperationAuthority.js';
import {
  createCompanionOperationRecord,
  observeCompanionOperationRecord,
} from '../../src/systems/companionOperationRecord.js';
import { AUTHORITY_FLAG } from '../../src/systems/journalRunAuthority.js';
import { RecipeVisibilityService } from '../../src/systems/RecipeVisibilityService.js';
import { evidenceOf, subwrite as storedSubwrite } from '../helpers/companionEffectEvidence.js';
import {
  OPERATION_ID,
  giveItem,
  makeWorldActor,
  rewardPlan,
  rewardWorld,
} from '../helpers/companionRewardWorld.js';
import { FabricateFacadeUnderTest } from '../helpers/fabricateFacadeHarness.js';

const SYSTEM = Object.freeze({
  id: 'sys-1',
  visibilityMode: 'knowledge',
  components: [{ id: 'iron', name: 'Iron' }],
});
const RECIPE = Object.freeze({ id: 'recipe-1', craftingSystemId: SYSTEM.id });
const LADDER = [
  { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [] },
];
const USERS = new Map([
  ['gm', { id: 'gm', isGM: true }],
  ['gm2', { id: 'gm2', isGM: true }],
  ['player', { id: 'player', isGM: false }],
]);

/** A world actor the facade's flag helpers can read and write. */
function hero(id = 'hero') {
  const actor = makeWorldActor(id, { system: { currency: { gp: 1 } } });
  actor.getFlag = (scope, key) =>
    key.split('.').reduce((node, part) => node?.[part], actor._source.flags[scope]);
  actor.updateSource = () => {};
  return actor;
}

function installGame(actors) {
  const byId = new Map(actors.map((actor) => [actor.id, actor]));
  let ids = 0;
  Object.assign(globalThis, {
    foundry: { utils: { randomID: () => `rand${++ids}` } },
    game: {
      user: USERS.get('gm'),
      users: { activeGM: USERS.get('gm'), get: (id) => USERS.get(id) ?? null },
      actors: { get: (id) => byId.get(id) ?? null },
      socket: { emit: () => {} },
    },
  });
}

/** Every manager the three reward kinds read, as `composeFabricateServices` assigns them. */
function managers() {
  return {
    ready: true,
    craftingSystemManager: { getSystem: (id) => (id === SYSTEM.id ? SYSTEM : null) },
    craftingEngine: {
      findComponentItems: (actor, component) =>
        actor.items.filter((item) => item.name === component.name),
    },
    recipeManager: { getRecipe: (id) => (id === RECIPE.id ? RECIPE : null) },
    recipeVisibilityService: new RecipeVisibilityService({}),
    currencyConfigStore: { get: () => ({ spendStrategy: 'actorProperty', units: LADDER }) },
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
  };
}

/** Compose, then assign the managers, so a run sees them only by reading them when it starts. */
function composeWorld({ without = null, actorId = 'hero' } = {}) {
  const actor = hero(actorId);
  installGame([actor]);
  const world = rewardWorld();
  const { authority } = world.realm('gm');
  const fabricate = new FabricateFacadeUnderTest();
  const companion = createCompanionOperationsForFabricate({ authority, fabricate });
  const assigned = managers();
  if (without) assigned[without] = null;
  Object.assign(fabricate, assigned);
  return { actor, world, companion, fabricate };
}

const AWARDED = 2;
const CREDITED = 3;
const PLAN = rewardPlan([
  [
    'award',
    'componentAward',
    {
      systemId: SYSTEM.id,
      recipients: [{ actorId: 'hero', awards: [{ componentId: 'iron', quantity: AWARDED }] }],
    },
  ],
  [
    'credit',
    'currencyCredit',
    { unitId: 'gp', recipients: [{ actorId: 'hero', amount: CREDITED }] },
  ],
  [
    'grant',
    'recipeKnowledgeGrant',
    { grantedBy: 'Quest', recipients: [{ actorId: 'hero', recipeIds: [RECIPE.id] }] },
  ],
]);

/** A request on the module socket from `senderId`, the attested sender the server would name. */
function request(companion, senderId, plan = PLAN) {
  const payload = {
    kind: COMPANION_OPERATION_SOCKET_KIND.REQUEST,
    operationId: OPERATION_ID,
    plan,
    requestId: `${senderId}-request`,
    sessionId: `${senderId}-session`,
  };
  return companion.handleSocketMessage(payload, senderId);
}

const subwrite = (record, index) => record.effectStates[index].evidence?.subwrites[0] ?? null;

describe('the companion operation executor at bootstrap', () => {
  it("runs an elected GM's accepted request through every reward kind, with its receipts", async () => {
    const { actor, world, companion } = composeWorld();
    const goldBefore = actor._source.system.currency.gp;
    const reply = await request(companion, 'gm2');

    assert.equal(reply.response.record.state, 'completed');
    const record = world.record();
    assert.deepEqual(
      record.effectStates.map(({ phase }) => phase),
      ['applied', 'applied', 'applied']
    );
    const [item] = actor.items;
    assert.equal(item._source.system.quantity, AWARDED);
    assert.equal(subwrite(record, 0).receipt.itemUuid, item.uuid);
    assert.equal(actor._source.system.currency.gp, goldBefore + CREDITED);
    assert.equal(subwrite(record, 1).receipt.credited, CREDITED);
    assert.equal(actor._source.flags.fabricate.fabricate.learnedRecipes[RECIPE.id].granted, true);
    assert.deepEqual(subwrite(record, 2).receipt, { result: 'granted' });
  });

  it("refuses a non-GM's request with nothing written, and a GM's later one applies once", async () => {
    const { actor, world, companion } = composeWorld();
    const refused = await request(companion, 'player');

    assert.equal(refused.response.status, 'refused');
    assert.equal(refused.response.reason, 'gm-required');
    assert.equal(world.record(), null, 'no operation record');
    assert.deepEqual([actor.items.length, actor.updates.length], [0, 0]);

    await request(companion, 'gm2');
    assert.equal(world.record().state, 'completed');
    assert.deepEqual(
      actor.items.map((item) => item._source.system.quantity),
      [AWARDED]
    );
  });

  for (const [without, effectIndex, reason] of [
    ['craftingSystemManager', 0, 'systemNotFound'],
    ['currencyConfigStore', 1, 'ladderEmpty'],
    ['recipeManager', 2, 'recipeNotFound'],
  ]) {
    it(`settles an effect as a known failure when ${without} is absent, writing nothing`, async () => {
      const { actor, world, companion } = composeWorld({ without });
      const effects = PLAN.effects.slice(effectIndex, effectIndex + 1);
      const reply = await request(companion, 'gm2', { ...PLAN, effects });

      assert.equal(reply.response.recoveryRequired, undefined);
      const [state] = world.record().effectStates;
      assert.equal(state.phase, 'knownFailure');
      assert.equal(state.evidence.failure.reason, reason);
      assert.deepEqual([actor.items.length, actor.updates.length], [0, 0]);
    });
  }

  it("settles a landed award from its kind's probe at the ready check, through game.journal", async () => {
    const { actor, world, companion } = composeWorld();
    const plan = { ...PLAN, effects: PLAN.effects.slice(0, 1) };
    const marker = { operationId: OPERATION_ID, effectId: 'award', subwriteId: 'r0.a0' };
    const flags = { fabricate: { companionEffect: marker } };
    const item = giveItem(actor, { name: 'Iron', system: { quantity: AWARDED }, flags });
    const subwrites = [
      storedSubwrite('applying', 'r0.a0', { target: { actorUuid: actor.uuid, itemUuid: null } }),
    ];
    const evidence = { ...evidenceOf(['applying']), subwrites };
    const record = observeCompanionOperationRecord({
      ...createCompanionOperationRecord({ operationId: OPERATION_ID, plan }, 400),
      state: 'pending',
      revision: 1,
      effectStates: [{ effectId: 'award', phase: 'applying', evidence, waiver: null }],
    });
    world.pages.set(OPERATION_ID, {
      id: OPERATION_ID,
      flags: { fabricate: { companionOperationRecord: record } },
    });
    world.ledger.getFlag = (scope, key) => scope === 'fabricate' && key === AUTHORITY_FLAG;
    globalThis.game.journal = [world.ledger, { getFlag: world.ledger.getFlag }];
    assert.equal((await companion.recover()).status, 'idle', 'two ledgers name no work');
    globalThis.game.journal = [world.ledger];

    const { operations } = await companion.recover();
    assert.deepEqual([operations.length, operations[0].settled], [1, 'applied']);
    assert.equal(world.record().state, 'completed');
    assert.deepEqual(subwrite(world.record(), 0).receipt, {
      itemUuid: item.uuid,
      placed: AWARDED,
      stacked: false,
    });
    assert.deepEqual([actor.createCalls.length, actor.items.length], [0, 1]);
  });

  it('inspects a stored award through the executor bootstrap wires', async () => {
    const actorId = 'HeroActor0000001';
    const { actor, world, companion, fabricate } = composeWorld({ actorId });
    const effect = structuredClone(PLAN.effects[0]);
    effect.payload.recipients[0].actorId = actorId;
    await request(companion, 'gm2', { ...PLAN, effects: [effect] });
    const record = world.record();
    const where = { record, effectId: 'award', subwriteId: 'r0.a0' };

    const answer = await createDeferredEffectExecutor(fabricate).inspect(where);
    assert.deepEqual(answer, { status: 'landed', receipt: subwrite(record, 0).receipt });
    assert.equal(actor.items.length, 1);
  });
});
