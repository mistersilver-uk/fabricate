/**
 * `game.fabricate.readPooledHoldings` for an actor's owner, wired through the real `Fabricate`
 * and its own pooled seam bags: who may read, what a non-owner gets, the tag axis end to end, and
 * that a non-GM runs no `balance` macro. The consume stays GM-only for the same owner.
 */

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import {
  COMPANION_OUTCOMES,
  POOLED_ACTORS_MAX,
  POOLED_HOLDINGS_CONSUME_MESSAGE_KEYS,
  POOLED_HOLDINGS_READ_MESSAGE_KEYS,
} from '../src/systems/companionContract.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { MacroExecutor } from '../src/utils/MacroExecutor.js';

import {
  FabricateFacadeUnderTest,
  installFacadeGame,
  makeFacadeActor,
} from './helpers/fabricateFacadeHarness.js';
import { POOLED_LADDER, POOLED_MACROS } from './helpers/pooled-currency-fixtures.js';

const GM = { id: 'user-gm', isGM: true };
const OWNER = { id: 'user-owner', isGM: false };

const ORE = { id: 'ore', name: 'Iron Ore', tags: ['metal'] };
const FORGE = { id: 'forge', name: 'The Forge', itemTags: ['metal'], components: [ORE], tools: [] };

/** A held stack the shipped matcher and the tag rule both read. */
function heldStack(actor, id, name, quantity, flagTags = null) {
  const flags = flagTags ? { fabricate: { fabricate: { tags: flagTags } } } : {};
  return {
    id,
    name,
    uuid: `${actor.uuid}.Item.${id}`,
    parent: actor,
    system: { quantity },
    flags,
    getFlag: (scope, key) => key.split('.').reduce((node, part) => node?.[part], flags[scope]),
  };
}

/** An actor `ownerIds` own, holding `stacks` and a purse, recording any embedded write. */
function makeHolder(id, ownerIds, stacks = [], gp = 0) {
  const actor = makeFacadeActor(id, { ownerUserIds: ownerIds });
  actor.items = stacks.map(([itemId, name, quantity, tags]) =>
    heldStack(actor, itemId, name, quantity, tags)
  );
  actor.system = { currency: { gp, sp: 0, cp: 0 } };
  actor.writes = [];
  for (const method of ['update', 'updateEmbeddedDocuments', 'deleteEmbeddedDocuments']) {
    actor[method] = async (...args) => {
      actor.writes.push([method, ...args]);
      return [];
    };
  }
  return actor;
}

let macroRuns;
let restoreMacroRun;
let matcherCalls;

beforeEach(() => {
  macroRuns = [];
  matcherCalls = [];
  const original = MacroExecutor.run;
  MacroExecutor.run = async (uuid) => {
    macroRuns.push(uuid);
    return 900;
  };
  restoreMacroRun = () => {
    MacroExecutor.run = original;
  };
});

afterEach(() => restoreMacroRun());

/** The real facade, its production seam bags over these collaborators; `user` is the caller. */
function standUp({ user, actors, documents = [], currency = { units: POOLED_LADDER } }) {
  installFacadeGame({ user, actors, documents });
  Reflect.set(globalThis, 'fromUuid', async () => ({ type: 'script', command: 'return 900;' }));
  const facade = new FabricateFacadeUnderTest({
    ready: true,
    craftingSystemManager: { getSystems: () => [FORGE], getSystem: () => FORGE },
    craftingEngine: {
      findComponentItems: (actor, component, system) => {
        matcherCalls.push(actor.uuid);
        return CraftingEngine.prototype.findComponentItems.call(null, actor, component, system);
      },
    },
    currencyConfigStore: { get: () => ({ spendStrategy: 'actorProperty', ...currency }) },
  });
  return facade;
}

const COSTS = [
  { type: 'component', name: 'Iron Ore', quantity: 2 },
  { type: 'tag', tag: 'Metal', systemId: 'The Forge', quantity: 3 },
  { type: 'currency', name: 'gp', quantity: 1 },
];

/** The read's whole refusal, so a field that appeared or moved fails here. */
function readRefusal(outcome, messageData = null) {
  return {
    success: false,
    actorUuids: [],
    readings: [],
    outcome,
    message: POOLED_HOLDINGS_READ_MESSAGE_KEYS[outcome],
    ...(messageData && { messageData }),
  };
}

const plain = (value) => structuredClone(value);

describe('readPooledHoldings as an owner, through the real facade', () => {
  it('reads an owner’s own characters on every axis, tags over the components’ remainder', async () => {
    const own = makeHolder(
      'own',
      [OWNER.id],
      [
        ['i1', 'Iron Ore', 2],
        ['i2', 'Scrap', 2, ['metal']],
      ],
      4
    );
    const alt = makeHolder('alt', [OWNER.id], [['a1', 'Iron Ore', 3]]);
    const facade = standUp({ user: OWNER, actors: [own, alt] });

    const result = await facade.readPooledHoldings({
      actorUuids: [alt.uuid, own.uuid],
      costs: COSTS,
    });

    assert.equal(result.outcome, COMPANION_OUTCOMES.read);
    assert.equal(result.success, true);
    assert.deepEqual([...result.actorUuids], [alt.uuid, own.uuid]);
    assert.deepEqual(
      result.readings.map((reading) => [reading.outcome, reading.available, reading.sufficient]),
      [
        [COMPANION_OUTCOMES.read, 5, true],
        // Seven metal held, two of them spoken for by the component cost on `alt`'s first stack.
        [COMPANION_OUTCOMES.read, 5, true],
        [COMPANION_OUTCOMES.read, 4, true],
      ]
    );
    assert.equal(result.readings[1].tag, 'metal');
    assert.equal(result.readings[1].systemId, 'forge');
    assert.deepEqual(alt.writes, [], 'the read writes nothing');
    assert.deepEqual(own.writes, []);
  });

  it('answers gmOnly, whole, for any set the caller does not own all of, reaching no leaf', async () => {
    const own = makeHolder('own', [OWNER.id], [['i1', 'Iron Ore', 2]]);
    const other = makeHolder('other', ['user-someone-else'], [['o1', 'Iron Ore', 9]]);
    const sets = [
      ['another player’s actor beside their own', [own.uuid, other.uuid]],
      ['only another player’s actor', [other.uuid]],
      ['an address that resolves to nothing', [own.uuid, 'Actor.nobody']],
      ['nothing resolving at all', ['Actor.nobody']],
      ['a document that is not an actor', [own.uuid, 'Item.loose']],
    ];
    for (const [label, actorUuids] of sets) {
      matcherCalls = [];
      const facade = standUp({
        user: OWNER,
        actors: [own, other],
        documents: [{ uuid: 'Item.loose', documentName: 'Item', name: 'Loose' }],
      });
      const result = await facade.readPooledHoldings({ actorUuids, costs: COSTS });
      assert.deepEqual(plain(result), readRefusal(COMPANION_OUTCOMES.gmOnly), label);
      assert.deepEqual(matcherCalls, [], `${label}: no leaf ran`);
    }
    assert.deepEqual(macroRuns, []);
  });

  it('keeps invalidActorUuids for a list that is wrong whoever owns it', async () => {
    const own = makeHolder('own', [OWNER.id]);
    for (const actorUuids of [null, [], [own.uuid, own.uuid], [own.uuid, 42]]) {
      const facade = standUp({ user: OWNER, actors: [own] });
      const result = await facade.readPooledHoldings({ actorUuids, costs: COSTS });
      assert.deepEqual(
        plain(result),
        readRefusal(COMPANION_OUTCOMES.invalidActorUuids, { max: POOLED_ACTORS_MAX }),
        JSON.stringify(actorUuids)
      );
    }
  });

  it('reads isGM only as `=== true`: a truthy non-boolean is a player', async () => {
    const other = makeHolder('other', ['user-someone-else'], [['o1', 'Iron Ore', 9]]);
    const facade = standUp({ user: { id: 'user-x', isGM: 'true' }, actors: [other] });
    const result = await facade.readPooledHoldings({ actorUuids: [other.uuid], costs: COSTS });
    assert.equal(result.outcome, COMPANION_OUTCOMES.gmOnly);
  });

  it('binds the read leaf’s isGm seam as `=== true` of the current user', () => {
    const answers = [GM, OWNER, { id: 'user-x', isGM: 'true' }].map(
      (user) => standUp({ user, actors: [] })._pooledHoldingsSeams().isGm
    );
    assert.deepEqual(answers, [true, false, false]);
  });

  it('lets a GM read any set, including actors no player owns', async () => {
    const own = makeHolder('own', [OWNER.id], [['i1', 'Iron Ore', 2]]);
    const other = makeHolder('other', [], [['o1', 'Iron Ore', 9]]);
    const facade = standUp({ user: GM, actors: [own, other] });
    const result = await facade.readPooledHoldings({
      actorUuids: [own.uuid, other.uuid],
      costs: COSTS,
    });
    assert.equal(result.outcome, COMPANION_OUTCOMES.read);
    assert.equal(result.readings[0].available, 11);
  });
});

describe('the macro strategy, through the real facade', () => {
  const MACRO_WORLD = { units: POOLED_LADDER, spendStrategy: 'macro', macros: POOLED_MACROS };

  it('reads an owner’s currency as unreadable and never calls the balance macro runner', async () => {
    const own = makeHolder('own', [OWNER.id], [['i1', 'Iron Ore', 2]]);
    const facade = standUp({ user: OWNER, actors: [own], currency: MACRO_WORLD });
    const result = await facade.readPooledHoldings({ actorUuids: [own.uuid], costs: COSTS });
    assert.deepEqual(
      result.readings.map((reading) => [reading.outcome, reading.available]),
      [
        [COMPANION_OUTCOMES.read, 2],
        [COMPANION_OUTCOMES.read, 0],
        [COMPANION_OUTCOMES.balanceNotConfigured, null],
      ]
    );
    assert.deepEqual(macroRuns, [], 'no balance macro ran on a player’s client');
  });

  it('runs the balance macro for a GM, the positive control', async () => {
    const own = makeHolder('own', [OWNER.id]);
    const facade = standUp({ user: GM, actors: [own], currency: MACRO_WORLD });
    const result = await facade.readPooledHoldings({ actorUuids: [own.uuid], costs: COSTS });
    assert.deepEqual(macroRuns, [POOLED_MACROS.balance]);
    assert.equal(result.readings[2].available, 9);
  });
});

describe('consumePooledHoldings stays GM-only', () => {
  it('answers an owner of every actor gmOnly, writing nothing', async () => {
    const own = makeHolder('own', [OWNER.id], [['i1', 'Iron Ore', 5]]);
    const facade = standUp({ user: OWNER, actors: [own] });
    const result = await facade.consumePooledHoldings({
      actorUuids: [own.uuid],
      callSite: 'gmAction',
      costs: [{ type: 'component', systemId: 'forge', componentId: 'ore', quantity: 1 }],
    });
    assert.deepEqual(plain(result), {
      success: false,
      actorUuids: [],
      consumed: null,
      ledger: [],
      outcome: COMPANION_OUTCOMES.gmOnly,
      message: POOLED_HOLDINGS_CONSUME_MESSAGE_KEYS.gmOnly,
    });
    assert.deepEqual(own.writes, []);
    assert.deepEqual(matcherCalls, []);
  });
});
