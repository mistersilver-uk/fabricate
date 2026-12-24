/**
 * `game.fabricate.readPartyHoldings` through the real facade: who may read a party, that the
 * answer is the total only, which members count, and the `macro` world's relayed currency.
 */

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import {
  COMPANION_OUTCOMES,
  POOLED_ACTORS_MAX,
  POOLED_HOLDINGS_READ_MESSAGE_KEYS,
} from '../src/systems/companionContract.js';
import { PARTY_HOLDINGS_READ_MESSAGE_KEYS } from '../src/systems/companionPartyContract.js';
import { PARTY_RELAYED_COSTS_MAX } from '../src/systems/companionPartyHoldings.js';
import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { MacroExecutor } from '../src/utils/MacroExecutor.js';

import {
  FabricateFacadeUnderTest,
  installFacadeGame,
  makeFacadeActor,
} from './helpers/fabricateFacadeHarness.js';
import { POOLED_LADDER, POOLED_MACROS } from './helpers/pooled-currency-fixtures.js';

const O = COMPANION_OUTCOMES;
const GM = { id: 'user-gm', isGM: true };
const PLAYER = { id: 'user-player', isGM: false };
const ORE = { id: 'ore', name: 'Iron Ore' };
const FORGE = { id: 'forge', name: 'The Forge', components: [ORE], tools: [] };
const MACRO_WORLD = { units: POOLED_LADDER, spendStrategy: 'macro', macros: POOLED_MACROS };

const COSTS = [
  { type: 'component', name: 'Iron Ore', quantity: 5 },
  { type: 'currency', name: 'gp', quantity: 1 },
];

/** A member `ownerIds` own, holding `ore` Iron Ore and `gp` gold. */
function makeMember(id, ownerIds, ore = 0, gp = 0) {
  const actor = makeFacadeActor(id, { ownerUserIds: ownerIds });
  actor.items = ore
    ? [{ id: `${id}-ore`, name: 'Iron Ore', parent: actor, system: { quantity: ore }, flags: {} }]
    : [];
  actor.system = { currency: { gp, sp: 0, cp: 0 } };
  return actor;
}

let macroRuns;
let matcherCalls;
let restoreMacroRun;

beforeEach(() => {
  macroRuns = [];
  matcherCalls = [];
  const original = MacroExecutor.run;
  MacroExecutor.run = async (uuid) => {
    macroRuns.push(uuid);
    return 300;
  };
  restoreMacroRun = () => {
    MacroExecutor.run = original;
  };
});

afterEach(() => restoreMacroRun());

/** The real facade over a party store holding `parties`. */
function standUp({
  user,
  actors,
  documents = [],
  parties,
  currency = { units: POOLED_LADDER },
  relay = null,
  ready = true,
}) {
  installFacadeGame({ user, actors, documents });
  Reflect.set(globalThis, 'fromUuid', async () => ({ type: 'script', command: 'return 300;' }));
  const byId = new Map(parties.map((party) => [party.id, party]));
  return new FabricateFacadeUnderTest({
    ready,
    craftingSystemManager: { getSystems: () => [FORGE], getSystem: () => FORGE },
    craftingEngine: {
      findComponentItems: (actor, component, system) => {
        matcherCalls.push(actor.uuid);
        return CraftingEngine.prototype.findComponentItems.call(null, actor, component, system);
      },
    },
    currencyConfigStore: { get: () => ({ spendStrategy: 'actorProperty', ...currency }) },
    gatheringPartyStore: { get: (id) => structuredClone(byId.get(id) ?? null) },
    companionPartyRelay: relay,
  });
}

const party = (id, members, enabled = true) => ({
  id,
  name: `Party ${id}`,
  enabled,
  memberActorUuids: members.map((member) => (typeof member === 'string' ? member : member.uuid)),
});

/** The read's whole refusal, so a field that appeared or moved fails here. */
function refusal(outcome, messageData = null) {
  return {
    success: false,
    partyId: null,
    readings: [],
    outcome,
    message: PARTY_HOLDINGS_READ_MESSAGE_KEYS[outcome],
    ...(messageData && { messageData }),
  };
}

/** Every actor id, UUID and name, none of which may appear anywhere in an answer. */
function assertNamesNoActor(answer, actors) {
  const serialised = JSON.stringify(answer);
  for (const actor of actors) {
    for (const value of [actor.id, actor.uuid, actor.name]) {
      assert.ok(!serialised.includes(value), `the answer carries ${value}`);
    }
  }
  assert.deepEqual(Object.keys(answer), ['success', 'partyId', 'readings', 'outcome', 'message']);
}

const plain = (value) => structuredClone(value);

describe('readPartyHoldings answers a member with the party’s total only', () => {
  it('reads the combined total for a player owning one of three members', async () => {
    const own = makeMember('own', [PLAYER.id], 2, 1);
    const ally = makeMember('ally', ['user-ally'], 3, 2);
    const other = makeMember('other', [], 4, 0);
    const facade = standUp({
      user: PLAYER,
      actors: [own, ally, other],
      parties: [party('p1', [own, ally, other])],
    });
    const answer = await facade.readPartyHoldings({ partyId: 'p1', costs: COSTS });
    assert.equal(answer.outcome, O.read);
    assert.equal(answer.success, true);
    assert.equal(answer.partyId, 'p1');
    assert.deepEqual(
      answer.readings.map((reading) => [reading.outcome, reading.available, reading.sufficient]),
      [
        [O.read, 9, true],
        [O.read, 3, true],
      ]
    );
    assert.equal(answer.readings[0].message, POOLED_HOLDINGS_READ_MESSAGE_KEYS[O.read]);
    assertNamesNoActor(answer, [own, ally, other]);
    assert.ok(Object.isFrozen(answer) && Object.isFrozen(answer.readings[0]));
  });

  it('lets a GM read any enabled party, and answers noActor when no member resolves', async () => {
    const ally = makeMember('ally', ['user-ally'], 3);
    const facade = standUp({
      user: GM,
      actors: [ally],
      parties: [party('p1', [ally]), party('ghosts', ['Actor.nobody'])],
    });
    const answer = await facade.readPartyHoldings({ partyId: 'p1', costs: COSTS });
    assert.equal(answer.readings[0].available, 3);
    assertNamesNoActor(answer, [ally]);
    const empty = await facade.readPartyHoldings({ partyId: 'ghosts', costs: COSTS });
    assert.deepEqual(plain(empty), refusal(O.noActor));
  });

  it('skips a member that does not resolve or sits in a compendium, naming neither', async () => {
    const own = makeMember('own', [PLAYER.id], 2);
    const packed = {
      ...makeMember('packed', [PLAYER.id], 50),
      inCompendium: true,
      uuid: 'Compendium.world.party.Actor.packed',
    };
    const facade = standUp({
      user: PLAYER,
      actors: [own],
      documents: [packed],
      parties: [party('p1', [own, 'Actor.nobody', packed, own]), party('packedOnly', [packed])],
    });
    const answer = await facade.readPartyHoldings({ partyId: 'p1', costs: COSTS });
    assert.equal(answer.readings[0].available, 2, 'one resolved member, counted once');
    assert.ok(!JSON.stringify(answer).includes('nobody'));
    assertNamesNoActor(answer, [own, packed]);
    const packedOnly = await facade.readPartyHoldings({ partyId: 'packedOnly', costs: COSTS });
    assert.deepEqual(plain(packedOnly), refusal(O.partyNotFound));
  });
});

describe('which members count as distinct holdings', () => {
  it('counts a member listed twice once, and an unlinked token beside its base actor twice', async () => {
    const own = makeMember('own', [PLAYER.id], 2, 1);
    const token = {
      ...makeMember('own', [PLAYER.id], 5, 4),
      uuid: 'Scene.s1.Token.t1.Actor.own',
      isToken: true,
    };
    const facade = standUp({
      user: PLAYER,
      actors: [own],
      documents: [token],
      parties: [party('twice', [own, own]), party('token', [own, token])],
    });
    const twice = await facade.readPartyHoldings({ partyId: 'twice', costs: COSTS });
    assert.deepEqual(
      twice.readings.map((reading) => reading.available),
      [2, 1],
      'one actor, read once'
    );
    const tokened = await facade.readPartyHoldings({ partyId: 'token', costs: COSTS });
    assert.deepEqual(
      tokened.readings.map((reading) => reading.available),
      [7, 5],
      'the unlinked token is its own document, so its own holdings'
    );
  });
});

describe('readPartyHoldings refuses everyone else alike', () => {
  it('answers partyNotFound for no member owned, an unknown party and a disabled one', async () => {
    const own = makeMember('own', [PLAYER.id], 2);
    const ally = makeMember('ally', ['user-ally'], 3);
    const parties = [party('theirs', [ally]), party('off', [own], false)];
    for (const [user, partyId] of [
      [PLAYER, 'theirs'],
      [PLAYER, 'nope'],
      [PLAYER, 'off'],
      [GM, 'off'],
      [GM, 'nope'],
      [PLAYER, null],
      [PLAYER, 42],
    ]) {
      matcherCalls = [];
      const facade = standUp({ user, actors: [own, ally], parties });
      const answer = await facade.readPartyHoldings({ partyId, costs: COSTS });
      assert.deepEqual(plain(answer), refusal(O.partyNotFound), `${user.id} ${partyId}`);
      assert.deepEqual(matcherCalls, [], 'no leaf ran');
    }
  });

  it('answers notReady to a member before readiness, and the read’s own refusals after', async () => {
    const own = makeMember('own', [PLAYER.id], 2);
    const parties = [party('p1', [own])];
    const early = standUp({ user: PLAYER, actors: [own], parties, ready: false });
    assert.deepEqual(
      plain(await early.readPartyHoldings({ partyId: 'p1', costs: COSTS })),
      refusal(O.notReady)
    );
    const facade = standUp({ user: PLAYER, actors: [own], parties });
    const answer = await facade.readPartyHoldings({ partyId: 'p1', costs: [] });
    assert.equal(answer.outcome, O.invalidCosts);
    assert.equal(answer.message, PARTY_HOLDINGS_READ_MESSAGE_KEYS[O.invalidCosts]);
  });

  it('answers invalidActorUuids for a party past the pooled bound', async () => {
    const many = Array.from({ length: POOLED_ACTORS_MAX + 1 }, (_, index) =>
      makeMember(`m${index}`, [PLAYER.id], 1)
    );
    const facade = standUp({ user: PLAYER, actors: many, parties: [party('big', many)] });
    const answer = await facade.readPartyHoldings({ partyId: 'big', costs: COSTS });
    assert.deepEqual(plain(answer), refusal(O.invalidActorUuids, { max: POOLED_ACTORS_MAX }));
  });
});

describe('readPartyHoldings in a macro world', () => {
  /** A relay that records each request and answers as `respond` says. */
  const recordingRelay = (respond) => {
    const requests = [];
    return {
      requests,
      request: async (request) => {
        requests.push(structuredClone(request));
        return respond(request);
      },
    };
  };

  it('asks the elected GM for the currency readings alone, and runs no macro', async () => {
    const own = makeMember('own', [PLAYER.id], 2);
    const ally = makeMember('ally', ['user-ally'], 3);
    const relay = recordingRelay(() => ({
      status: 'answered',
      readings: [{ outcome: O.read, available: 6 }],
    }));
    const facade = standUp({
      user: PLAYER,
      actors: [own, ally],
      parties: [party('p1', [own, ally])],
      currency: MACRO_WORLD,
      relay,
    });
    const answer = await facade.readPartyHoldings({ partyId: 'p1', costs: COSTS });
    assert.deepEqual(relay.requests, [{ partyId: 'p1', costs: [COSTS[1]] }]);
    assert.deepEqual(
      answer.readings.map((reading) => [reading.outcome, reading.available, reading.sufficient]),
      [
        [O.read, 5, true],
        [O.read, 6, true],
      ]
    );
    assert.equal(answer.readings[1].unitId, 'gp');
    assert.deepEqual(macroRuns, [], 'no balance macro ran on a player’s client');
    assertNamesNoActor(answer, [own, ally]);
  });

  it('keeps the currency unseen with no GM to ask, or an answer it cannot trust', async () => {
    const own = makeMember('own', [PLAYER.id], 2);
    const answers = [
      null,
      { status: 'pending', indeterminate: true, reason: 'timeout' },
      { status: 'refused', reason: 'rate-limited' },
      { status: 'answered', readings: [] },
      { status: 'answered', readings: [{ outcome: O.read, available: -1 }] },
      { status: 'answered', readings: [{ outcome: 'leaked', available: 4, actorUuid: own.uuid }] },
    ];
    for (const response of answers) {
      const facade = standUp({
        user: PLAYER,
        actors: [own],
        parties: [party('p1', [own])],
        currency: MACRO_WORLD,
        relay: recordingRelay(() => response),
      });
      const answer = await facade.readPartyHoldings({ partyId: 'p1', costs: COSTS });
      assert.deepEqual(
        [answer.readings[1].outcome, answer.readings[1].available],
        [O.balanceNotConfigured, null],
        JSON.stringify(response)
      );
      assertNamesNoActor(answer, [own]);
    }
  });

  it('keeps the currency unseen with no relay, and sends nothing past its cost bound', async () => {
    const own = makeMember('own', [PLAYER.id], 2);
    const parties = [party('p1', [own])];
    const bare = standUp({ user: PLAYER, actors: [own], parties, currency: MACRO_WORLD });
    const unseen = await bare.readPartyHoldings({ partyId: 'p1', costs: COSTS });
    assert.equal(unseen.readings[1].outcome, O.balanceNotConfigured);
    const relay = recordingRelay(() => null);
    const facade = standUp({ user: PLAYER, actors: [own], parties, currency: MACRO_WORLD, relay });
    const coins = Array.from({ length: PARTY_RELAYED_COSTS_MAX + 1 }, () => COSTS[1]);
    await facade.readPartyHoldings({ partyId: 'p1', costs: coins });
    assert.deepEqual(relay.requests, []);
  });

  it('runs the macro on a GM’s own client and relays nothing', async () => {
    const ally = makeMember('ally', ['user-ally']);
    const relay = recordingRelay(() => null);
    const facade = standUp({
      user: GM,
      actors: [ally],
      parties: [party('p1', [ally])],
      currency: MACRO_WORLD,
      relay,
    });
    const answer = await facade.readPartyHoldings({ partyId: 'p1', costs: COSTS });
    assert.deepEqual(macroRuns, [POOLED_MACROS.balance]);
    assert.equal(answer.readings[1].available, 3);
    assert.deepEqual(relay.requests, []);
  });
});

describe('the elected GM’s answer to a relayed read', () => {
  it('re-checks the sender’s membership and answers outcome and available alone', async () => {
    const own = makeMember('own', [PLAYER.id]);
    const ally = makeMember('ally', ['user-ally']);
    const facade = standUp({
      user: GM,
      actors: [own, ally],
      parties: [party('p1', [own, ally])],
      currency: MACRO_WORLD,
    });
    const request = { partyId: 'p1', costs: [COSTS[1]] };
    const answered = await facade._answerPartyCurrency(request, PLAYER);
    assert.deepEqual(answered, {
      status: 'answered',
      readings: [{ outcome: O.read, available: 6 }],
    });
    assert.deepEqual(macroRuns, [POOLED_MACROS.balance, POOLED_MACROS.balance]);
    macroRuns = [];
    const stranger = { id: 'user-stranger', isGM: false };
    assert.deepEqual(await facade._answerPartyCurrency(request, stranger), {
      status: 'refused',
      reason: O.partyNotFound,
    });
    assert.deepEqual(macroRuns, [], 'a non-member runs no macro');
  });

  it('answers nothing on a client that is not a GM’s', async () => {
    const own = makeMember('own', [PLAYER.id]);
    const facade = standUp({ user: PLAYER, actors: [own], parties: [party('p1', [own])] });
    const answer = await facade._answerPartyCurrency({ partyId: 'p1', costs: [COSTS[1]] }, PLAYER);
    assert.equal(answer.status, 'refused');
  });
});
