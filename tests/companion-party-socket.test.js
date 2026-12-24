/**
 * The relayed party currency read over the module socket: the wire carries no user id, the
 * elected GM answers only the attested sender after its own membership check, and a hostile
 * sender can neither read a party it is not in nor flood the GM.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installSocketRouter } from '../src/bootstrap/socketRouter.js';
import { COMPANION_OUTCOMES } from '../src/systems/companionContract.js';
import {
  PARTY_RELAYED_COSTS_MAX,
  answerRelayedPartyCurrency,
} from '../src/systems/companionPartyHoldings.js';
import {
  PARTY_CURRENCY_RATE_LIMIT,
  PARTY_CURRENCY_SOCKET_KIND,
  createPartyCurrencyRelay,
} from '../src/systems/companionPartySocket.js';
import { createDepletionRateLimiter } from '../src/systems/gatheringNodeSocket.js';

const GM = { id: 'user-gm', isGM: true };
const PLAYER = { id: 'user-player', isGM: false };
const STRANGER = { id: 'user-stranger', isGM: false };
const USERS = new Map([GM, PLAYER, STRANGER].map((user) => [user.id, user]));
const COIN = { type: 'currency', name: 'gp', quantity: 1 };

/** A module socket between clients; `emit` delivers to each recipient as the server-attested sender. */
function makeBus() {
  const clients = new Map();
  const sent = [];
  let counter = 0;
  const connect = (user, options = {}) => {
    const relay = createPartyCurrencyRelay({
      currentUser: () => user,
      activeGM: () => (options.noGm ? null : GM),
      getUser: (id) => USERS.get(id) ?? null,
      emit: (message, { recipients }) => {
        sent.push({ from: user.id, message: structuredClone(message), recipients });
        for (const id of recipients) clients.get(id)?.handleSocketMessage(message, user.id);
      },
      randomId: () => `id-${++counter}`,
      answer: options.answer ?? (async () => ({ status: 'answered', readings: [] })),
      timeoutMs: options.timeoutMs ?? 1000,
      ...(options.allowSender && { allowSender: options.allowSender }),
    });
    clients.set(user.id, relay);
    return relay;
  };
  return { connect, sent, clients };
}

/** A raw request as a hostile client would write it. */
const rawRequest = (overrides = {}) => ({
  kind: PARTY_CURRENCY_SOCKET_KIND.REQUEST,
  operationId: 'p1',
  partyId: 'p1',
  requestId: 'req-1',
  sessionId: 'sess-1',
  costs: [COIN],
  ...overrides,
});

describe('the relayed read round trip', () => {
  it('carries only the party and its currency costs, and answers the attested sender', async () => {
    const asked = [];
    const bus = makeBus();
    bus.connect(GM, {
      answer: async (request, sender) => {
        asked.push([request, sender]);
        return { status: 'answered', readings: [{ outcome: 'read', available: 4 }] };
      },
    });
    const player = bus.connect(PLAYER);
    const response = await player.request({ partyId: 'p1', costs: [COIN] });
    assert.deepEqual(response, {
      status: 'answered',
      readings: [{ outcome: 'read', available: 4 }],
    });
    assert.deepEqual(asked, [[{ partyId: 'p1', costs: [COIN] }, PLAYER]]);
    const [request, reply] = bus.sent;
    assert.deepEqual(Object.keys(request.message), [
      'kind',
      'operationId',
      'requestId',
      'sessionId',
      'partyId',
      'costs',
    ]);
    assert.deepEqual(request.recipients, [GM.id]);
    assert.deepEqual(reply.recipients, [PLAYER.id]);
  });

  it('asks nobody when no GM is connected, or when this client is the GM', async () => {
    const bus = makeBus();
    assert.equal(
      await bus.connect(PLAYER, { noGm: true }).request({ partyId: 'p1', costs: [COIN] }),
      null
    );
    assert.equal(await bus.connect(GM).request({ partyId: 'p1', costs: [COIN] }), null);
    assert.deepEqual(bus.sent, []);
  });

  it('settles only on the elected GM’s reply: a player’s forged reply times out instead', async () => {
    const bus = makeBus();
    const player = bus.connect(PLAYER, { timeoutMs: 20 });
    bus.connect(GM, { answer: () => new Promise(() => {}) });
    const pending = player.request({ partyId: 'p1', costs: [COIN] });
    const [{ message }] = bus.sent;
    const forged = {
      kind: PARTY_CURRENCY_SOCKET_KIND.REPLY,
      recipientId: PLAYER.id,
      operationId: message.operationId,
      requestId: message.requestId,
      sessionId: message.sessionId,
      response: { status: 'answered', readings: [{ outcome: 'read', available: 999 }] },
    };
    assert.equal(await player.handleSocketMessage(forged, STRANGER.id), false);
    assert.equal((await pending).status, 'pending');
  });
});

describe('a hostile sender', () => {
  it('cannot read a party it is not in by naming a member’s user in the message', async () => {
    const reads = [];
    const member = { uuid: 'Actor.member', testUserPermission: (user) => user.id === PLAYER.id };
    const seams = {
      partyStore: { get: () => ({ id: 'p1', enabled: true, memberActorUuids: [member.uuid] }) },
      resolveActor: () => member,
      readPooled: async (actors, request) => {
        reads.push(request);
        return { outcome: 'read', readings: [{ outcome: 'read', available: 1 }] };
      },
    };
    const bus = makeBus();
    const gm = bus.connect(GM, {
      answer: (request, sender) => answerRelayedPartyCurrency(request, sender, seams),
    });
    const reply = await gm.handleSocketMessage(
      rawRequest({ userId: PLAYER.id, senderId: PLAYER.id, user: PLAYER }),
      STRANGER.id
    );
    assert.deepEqual(reply.response, {
      status: 'refused',
      reason: COMPANION_OUTCOMES.partyNotFound,
    });
    assert.equal(reply.recipientId, STRANGER.id);
    assert.deepEqual(reads, [], 'no balance macro ran for a non-member');
    const owned = await gm.handleSocketMessage(rawRequest({ requestId: 'req-2' }), PLAYER.id);
    assert.equal(owned.response.status, 'answered', 'the positive control');
  });

  it('is refused past the rate limit, and while its last read is unanswered', async () => {
    let now = 0;
    let release;
    const bus = makeBus();
    const gm = bus.connect(GM, {
      allowSender: createDepletionRateLimiter({ now: () => now, limit: PARTY_CURRENCY_RATE_LIMIT }),
      answer: () => new Promise((resolve) => (release = resolve)),
    });
    const first = gm.handleSocketMessage(rawRequest(), STRANGER.id);
    const second = await gm.handleSocketMessage(rawRequest({ requestId: 'req-2' }), STRANGER.id);
    assert.deepEqual(second.response, { status: 'refused', reason: 'rate-limited' });
    release({ status: 'answered', readings: [] });
    assert.equal((await first).response.status, 'answered');

    const flood = Array.from({ length: PARTY_CURRENCY_RATE_LIMIT + 5 }, (_, index) => index);
    const statuses = [];
    for (const index of flood) {
      const pending = gm.handleSocketMessage(rawRequest({ requestId: `f-${index}` }), STRANGER.id);
      release?.({ status: 'answered', readings: [] });
      statuses.push((await pending).response.status);
    }
    const answered = statuses.filter((status) => status === 'answered').length;
    assert.equal(
      answered,
      PARTY_CURRENCY_RATE_LIMIT - 1,
      'a read refused in flight spent no budget'
    );
    now = 61_000;
    const later = gm.handleSocketMessage(rawRequest({ requestId: 'later' }), STRANGER.id);
    release({ status: 'answered', readings: [] });
    assert.equal((await later).response.status, 'answered', 'the window refills');
  });

  it('gets no reply, and spends no budget, for a malformed or unattested request', async () => {
    const charged = [];
    const bus = makeBus();
    const gm = bus.connect(GM, {
      allowSender: (id) => {
        charged.push(id);
        return true;
      },
    });
    const malformed = [
      [rawRequest({ costs: [{ type: 'component', name: 'Ore', quantity: 1 }] }), PLAYER.id],
      [
        rawRequest({ costs: Array.from({ length: PARTY_RELAYED_COSTS_MAX + 1 }, () => COIN) }),
        PLAYER.id,
      ],
      [rawRequest({ costs: [] }), PLAYER.id],
      [rawRequest({ costs: [{ ...COIN, extra: 1 }] }), PLAYER.id],
      [rawRequest({ operationId: 'other' }), PLAYER.id],
      [rawRequest({ requestId: '' }), PLAYER.id],
      [rawRequest({ partyId: 'x'.repeat(65), operationId: 'x'.repeat(65) }), PLAYER.id],
      [rawRequest(), 'user-unknown'],
      [rawRequest(), null],
    ];
    for (const [payload, senderId] of malformed) {
      assert.equal(await gm.handleSocketMessage(payload, senderId), null, JSON.stringify(payload));
    }
    assert.deepEqual(charged, []);
    assert.deepEqual(bus.sent, []);
  });

  it('is ignored by every client that is not the elected GM', async () => {
    const answers = [];
    const bus = makeBus();
    const answer = async () => {
      answers.push(1);
      return { status: 'answered', readings: [] };
    };
    const player = bus.connect(PLAYER, { answer });
    const otherGm = bus.connect({ id: 'user-gm-2', isGM: true }, { answer });
    assert.equal(await player.handleSocketMessage(rawRequest(), STRANGER.id), null);
    assert.equal(await otherGm.handleSocketMessage(rawRequest(), STRANGER.id), null);
    assert.deepEqual(answers, []);
  });
});

describe('the module socket router', () => {
  it('forwards both party currency kinds, and nothing else, with the attested sender', () => {
    const previousGame = globalThis.game;
    let listener = null;
    const forwarded = [];
    Object.assign(globalThis, {
      game: {
        socket: { on: (_name, callback) => (listener = callback), emit: () => {} },
        user: { id: PLAYER.id, isGM: false },
        users: { activeGM: GM, get: () => null },
      },
    });
    try {
      installSocketRouter({
        fabricate: {
          companionPartyRelay: {
            handleSocketMessage: (payload, senderId) => {
              forwarded.push([payload.kind, senderId]);
            },
          },
        },
      });
      const kinds = Object.values(PARTY_CURRENCY_SOCKET_KIND);
      for (const kind of [...kinds, 'fabricate.companionOperation.request']) {
        listener({ kind }, STRANGER.id);
      }
      assert.deepEqual(
        forwarded,
        kinds.map((kind) => [kind, STRANGER.id])
      );
    } finally {
      Object.assign(globalThis, { game: previousGame });
    }
  });
});
