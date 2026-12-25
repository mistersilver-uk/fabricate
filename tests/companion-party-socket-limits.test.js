/**
 * The relayed party currency read's bounds: a GM read that throws or never settles is answered
 * `readFailed` and frees its sender, hung reads are capped per sender, a malformed cost is
 * dropped, and a player's reads queue one at a time so an honest client is never rate-limited.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  PARTY_CURRENCY_HUNG_MAX,
  PARTY_CURRENCY_QUEUE_MAX,
  PARTY_CURRENCY_SOCKET_KIND,
} from '../src/systems/companionPartySocket.js';

import { COIN, GM, PLAYER, makeBus, rawRequest, tick } from './helpers/partyCurrencyBus.js';

const ANSWERED = Object.freeze({ status: 'answered', readings: [] });
const FAILED = { status: 'refused', reason: 'readFailed' };

/** A deferred answer the test settles by hand. */
function deferred() {
  let settle;
  const promise = new Promise((resolve) => (settle = resolve));
  return { promise, settle };
}

/** Silence the GM's expected error log for one call. */
async function quietly(run) {
  const original = console.error;
  console.error = () => {};
  try {
    return await run();
  } finally {
    console.error = original;
  }
}

describe('the GM’s deadline on its own read', () => {
  it('answers a read that throws readFailed, then answers the next request', async () => {
    let calls = 0;
    const gm = makeBus().connect(GM, {
      answer: async () => {
        calls += 1;
        if (calls === 1) throw new Error('macro broke');
        return ANSWERED;
      },
    });
    const thrown = await quietly(() => gm.handleSocketMessage(rawRequest(), PLAYER.id));
    assert.deepEqual(thrown.response, FAILED);
    const next = await gm.handleSocketMessage(rawRequest({ requestId: 'req-2' }), PLAYER.id);
    assert.deepEqual(next.response, ANSWERED);
  });

  it('answers a read that never settles readFailed at its deadline, then frees it', async () => {
    const answers = [new Promise(() => {}), Promise.resolve(ANSWERED)];
    const gm = makeBus().connect(GM, { deadlineMs: 10, answer: () => answers.shift() });
    const hung = await gm.handleSocketMessage(rawRequest(), PLAYER.id);
    assert.deepEqual(hung.response, FAILED);
    const next = await gm.handleSocketMessage(rawRequest({ requestId: 'req-2' }), PLAYER.id);
    assert.deepEqual(next.response, ANSWERED);
  });

  it('refuses a sender at the hung bound until one settles, sending no late result', async () => {
    const pending = Array.from({ length: PARTY_CURRENCY_HUNG_MAX }, deferred);
    const queue = [...pending.map((entry) => entry.promise), Promise.resolve(ANSWERED)];
    const gm = makeBus().connect(GM, { deadlineMs: 10, answer: () => queue.shift() });
    for (const [index] of pending.entries()) {
      const reply = await gm.handleSocketMessage(
        rawRequest({ requestId: `h-${index}` }),
        PLAYER.id
      );
      assert.deepEqual(reply.response, FAILED);
    }
    const refused = await gm.handleSocketMessage(rawRequest({ requestId: 'over' }), PLAYER.id);
    assert.deepEqual(refused.response, { status: 'refused', reason: 'rate-limited' });
    pending[0].settle({ status: 'answered', readings: [{ outcome: 'read', available: 9 }] });
    await pending[0].promise;
    await tick();
    const freed = await gm.handleSocketMessage(rawRequest({ requestId: 'freed' }), PLAYER.id);
    assert.deepEqual(freed.response, ANSWERED, 'the late result was not sent; a slot came back');
  });
});

describe('a relayed cost is checked field by field', () => {
  it('drops a request whose name or quantity is the wrong type or out of range', async () => {
    const bus = makeBus();
    const gm = bus.connect(GM);
    const costs = [
      { ...COIN, name: 7 },
      { ...COIN, name: '\t' },
      { ...COIN, name: 'g'.repeat(129) },
      { ...COIN, quantity: '2' },
      { ...COIN, quantity: 0 },
      { ...COIN, quantity: 1.5 },
      { ...COIN, quantity: Infinity },
      { ...COIN, quantity: 2 ** 53 },
    ];
    for (const cost of costs) {
      assert.equal(await gm.handleSocketMessage(rawRequest({ costs: [cost] }), PLAYER.id), null);
    }
    assert.deepEqual(bus.sent, []);
  });
});

describe('a player’s reads queue one at a time', () => {
  /** A GM that answers each read with its own request id, after a turn of the event loop. */
  const echoingGm = (bus) =>
    bus.connect(GM, {
      answer: async (request) => {
        await tick();
        return {
          status: 'answered',
          readings: [{ outcome: 'read', available: request.costs[0].quantity }],
        };
      },
    });
  const read = (player, quantity) =>
    player.request({ partyId: 'p1', costs: [{ ...COIN, quantity }] });

  for (const count of [2, 3]) {
    it(`answers ${count} reads asked at once, each in order, none rate-limited`, async () => {
      const bus = makeBus();
      echoingGm(bus);
      const player = bus.connect(PLAYER);
      const answers = await Promise.all(
        Array.from({ length: count }, (_, index) => read(player, index + 1))
      );
      assert.deepEqual(
        answers.map((answer) => answer.readings[0].available),
        Array.from({ length: count }, (_, index) => index + 1)
      );
      const { REQUEST, REPLY } = PARTY_CURRENCY_SOCKET_KIND;
      assert.deepEqual(
        bus.sent.map((entry) => entry.message.kind),
        Array.from({ length: count }, () => [REQUEST, REPLY]).flat(),
        'each read is sent only once the one before it is answered'
      );
    });
  }

  it('sends the next read once one ahead of it times out, which starts its own wait', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let first = true;
    const bus = makeBus({
      drop: (message) => {
        const lost = first && message.kind === PARTY_CURRENCY_SOCKET_KIND.REQUEST;
        if (lost) first = false;
        return lost;
      },
    });
    echoingGm(bus);
    const player = bus.connect(PLAYER, { timeoutMs: 30 });
    const reads = Promise.all([read(player, 1), read(player, 2)]);
    const asked = () =>
      bus.sent
        .filter((entry) => entry.message.kind === PARTY_CURRENCY_SOCKET_KIND.REQUEST)
        .map((entry) => entry.message.costs[0].quantity);
    await tick();
    t.mock.timers.tick(29);
    await tick();
    assert.deepEqual(asked(), [1], 'the second is held for the whole of the first wait');
    t.mock.timers.tick(1);
    const [lost, answered] = await reads;
    assert.equal(lost.status, 'pending');
    assert.equal(answered.readings[0].available, 2);
    assert.deepEqual(asked(), [1, 2]);
  });

  it('answers a read past the queue bound null at once, sending nothing for it', async () => {
    const bus = makeBus();
    echoingGm(bus);
    const player = bus.connect(PLAYER);
    const reads = Array.from({ length: PARTY_CURRENCY_QUEUE_MAX + 1 }, (_, index) =>
      read(player, index + 1)
    );
    const answers = await Promise.all(reads);
    assert.equal(answers.at(-1), null);
    assert.equal(answers.filter(Boolean).length, PARTY_CURRENCY_QUEUE_MAX);
    assert.notEqual(await read(player, 9), null, 'the queue empties and takes reads again');
  });
});
