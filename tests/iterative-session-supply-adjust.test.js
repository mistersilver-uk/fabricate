/**
 * `Fabricate#adjustCraftingSessions` (`recipes-and-steps` § Session Supply on Crafting Sessions):
 * GM-only signed deltas, applied per actor by the elected GM under the shared Journal authority,
 * relayed by any other GM, replayed by `requestId`, and answered per row.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createSessionAdjustmentsForFabricate } from '../src/bootstrap/sessionAdjustments.js';
import { CraftingRunManager } from '../src/systems/CraftingRunManager.js';
import { EVENT_SCENE_SOCKET } from '../src/systems/eventSceneCoordinator.js';
import { readSupplyPolicy } from '../src/systems/iterative/sessionSupply.js';
import { ITERATIVE_LIBRARY_VERSION } from '../src/systems/normalize/iterativeLibrary.js';
import {
  adjustmentRetry,
  applySessionAdjustments,
  createSessionAdjustAuthority,
  SESSION_ADJUST_SOCKET_KIND,
} from '../src/systems/sessionAdjustAuthority.js';

import { installFlagUpdate } from './helpers/iterativeCommandWorld.js';
import { replicatedAuthorityFixture } from './helpers/replicatedJournalAuthority.js';
import { FakeActor } from './helpers/run-manager-fakes.js';

const HOUR = 3600;
const runManager = new CraftingRunManager();
const USERS = new Map([
  ['gm', { id: 'gm', isGM: true }],
  ['gm2', { id: 'gm2', isGM: true }],
  ['player', { id: 'player', isGM: false }],
]);

function supplyActor(name, supply = null) {
  const actor = new FakeActor(name);
  installFlagUpdate(actor);
  if (supply) actor._flags.fabricate = { 'fabricate.sessionSupply': { forge: { ...supply } } };
  return actor;
}

const supplyOf = (actor) => actor.getFlag('fabricate', 'fabricate.sessionSupply')?.forge;

/**
 * One GM's browser. `world.actors` and `world.policy` are read at every request; `deliver` carries
 * an emitted message to the browser it names, and a dropped reply never arrives.
 */
function browser(world, userId, { authority = world.authority, timeoutMs = 10_000 } = {}) {
  let ids = 0;
  const service = createSessionAdjustAuthority({
    authority,
    currentUser: () => USERS.get(userId),
    activeGM: () => (world.elected ? USERS.get(world.elected) : null),
    getUser: (id) => USERS.get(id) ?? null,
    emit: (message, { recipients }) => {
      world.sent.push({ from: userId, recipients, message });
    },
    randomId: () => `${userId}-${++ids}`,
    adjust: (request) => {
      world.applied += 1;
      return applySessionAdjustments(request, {
        getActor: (actorId) => world.actors.get(actorId) ?? null,
        readPolicy: () =>
          readSupplyPolicy(
            {
              version: ITERATIVE_LIBRARY_VERSION,
              counters: [],
              actions: [],
              sessionSupply: world.policy,
            },
            (time) => runManager.durationToSeconds(time)
          ),
        now: () => world.now,
      });
    },
    timeoutMs,
  });
  world.browsers.set(userId, service);
  return service;
}

function adjustWorld({ policy = { mode: 'gm', start: 2 }, actors = [] } = {}) {
  const world = {
    policy,
    now: 1000,
    elected: 'gm',
    actors: new Map(actors.map((actor) => [actor.id, actor])),
    sent: [],
    applied: 0,
    browsers: new Map(),
    authority: replicatedAuthorityFixture().authority,
  };
  /** Delivers every message sent so far, but drops replies when `dropReplies` is set. */
  world.deliver = async ({ dropReplies = false } = {}) => {
    const pending = [...world.sent];
    world.sent.length = 0;
    for (const { from, recipients, message } of pending) {
      if (dropReplies && message.kind === SESSION_ADJUST_SOCKET_KIND.REPLY) continue;
      for (const id of recipients) await world.browsers.get(id)?.handleSocketMessage(message, from);
    }
  };
  return world;
}

/** Submits from `service` and pumps the socket until the submission answers. */
async function submitted(world, service, request, options = {}) {
  const answer = service.submit(request);
  for (let turn = 0; turn < 5; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await world.deliver(options);
  }
  return answer;
}

describe('a GM adjustment', () => {
  it('adds the delta to the accrued count and answers each row', async () => {
    const smith = supplyActor('Smith', { available: 0, accruedThrough: 1000 - 2 * HOUR });
    const world = adjustWorld({
      policy: { mode: 'both', every: 1, unit: 'hours', bankLimit: 5 },
      actors: [smith],
    });
    const answer = await browser(world, 'gm').submit({
      systemId: 'forge',
      adjustments: [{ actorId: smith.id, delta: 4 }],
    });
    assert.equal(answer.success, true, JSON.stringify(answer));
    assert.deepEqual(answer.results, [{ actorId: smith.id, success: true, available: 6 }]);
    assert.deepEqual(supplyOf(smith), { available: 6, accruedThrough: 1000 }, 'past the bank');
    assert.equal(answer.retry, null);
  });

  it('floors a removal at zero', async () => {
    const smith = supplyActor('Smith');
    const world = adjustWorld({ actors: [smith] });
    const answer = await browser(world, 'gm').submit({
      systemId: 'forge',
      adjustments: [{ actorId: smith.id, delta: -5 }],
    });
    assert.equal(answer.results[0].available, 0);
    assert.equal(supplyOf(smith).available, 0);
  });

  it('answers actor-not-found for one row and still writes the others', async () => {
    const smith = supplyActor('Smith');
    const world = adjustWorld({ actors: [smith] });
    const answer = await browser(world, 'gm').submit({
      systemId: 'forge',
      adjustments: [
        { actorId: 'nobody', delta: 1 },
        { actorId: smith.id, delta: 1 },
      ],
    });
    assert.equal(answer.success, false);
    assert.deepEqual(answer.results, [
      { actorId: 'nobody', success: false, reason: 'actor-not-found' },
      { actorId: smith.id, success: true, available: 3 },
    ]);
    assert.equal(supplyOf(smith).available, 3);
  });

  it('answers each row after a throw part-way, the earlier rows written', async () => {
    const [first, broken, last] = ['First', 'Broken', 'Last'].map((name) => supplyActor(name));
    broken.update = async () => {
      throw new Error('vetoed');
    };
    const world = adjustWorld({ actors: [first, broken, last] });
    const answer = await browser(world, 'gm').submit({
      systemId: 'forge',
      adjustments: [first, broken, last].map((actor) => ({ actorId: actor.id, delta: 1 })),
    });
    assert.deepEqual(
      answer.results.map((row) => row.reason ?? 'applied'),
      ['applied', 'operation-failed', 'applied']
    );
    assert.equal(supplyOf(first).available, 3);
    assert.equal(supplyOf(last).available, 3);
    assert.notEqual(answer.retry.requestId, answer.requestId);
    assert.deepEqual(answer.retry.adjustments, [{ actorId: broken.id, delta: 1 }]);
  });

  it('answers a removal that changes nothing as applied, with no write', async () => {
    const smith = supplyActor('Smith', { available: 0, accruedThrough: 1000 });
    const world = adjustWorld({ actors: [smith] });
    const answer = await browser(world, 'gm').submit({
      systemId: 'forge',
      adjustments: [{ actorId: smith.id, delta: -1 }],
    });
    assert.deepEqual(answer.results, [{ actorId: smith.id, success: true, available: 0 }]);
    assert.equal(answer.retry, null, 'no Retry can clear a row that is already right');
    assert.deepEqual(smith.updates, [], 'Foundry would resolve undefined for an empty diff');
  });

  it('writes a first removal, then answers a repeat of it as applied without a write', async () => {
    const smith = supplyActor('Smith');
    const world = adjustWorld({ actors: [smith] });
    const service = browser(world, 'gm');
    const request = { systemId: 'forge', adjustments: [{ actorId: smith.id, delta: -5 }] };
    const first = await service.submit(request);
    const second = await service.submit(request);
    for (const answer of [first, second]) {
      assert.deepEqual(answer.results, [{ actorId: smith.id, success: true, available: 0 }]);
    }
    assert.equal(smith.updates.length, 1, 'the first write made the key; the repeat changed none');
    assert.deepEqual(supplyOf(smith), { available: 0, accruedThrough: 1000 });
  });

  it('refuses outside gm and both, and a delta that is not a whole number up to 999', async () => {
    const smith = supplyActor('Smith');
    for (const mode of ['none', 'time']) {
      const world = adjustWorld({ policy: { mode }, actors: [smith] });
      const answer = await browser(world, 'gm').submit({
        systemId: 'forge',
        adjustments: [{ actorId: smith.id, delta: 1 }],
      });
      assert.equal(answer.results[0].reason, 'session-grants-off', mode);
    }
    const world = adjustWorld({ actors: [smith] });
    const answer = await browser(world, 'gm').submit({
      systemId: 'forge',
      adjustments: [0, 1.5, 1000].map((delta) => ({ actorId: smith.id, delta })),
    });
    assert.deepEqual(
      answer.results.map((row) => row.reason),
      ['session-grant-invalid', 'session-grant-invalid', 'session-grant-invalid']
    );
    assert.equal(supplyOf(smith), undefined);
  });
});

describe('a request id', () => {
  it('refuses an id that is not one flag-key segment of up to 64 characters', async () => {
    const smith = supplyActor('Smith');
    const world = adjustWorld({ actors: [smith] });
    const service = browser(world, 'gm');
    for (const requestId of ['a.b', '-=x', 'a b', '', 'x'.repeat(65), '__proto__', 'constructor']) {
      const answer = await service.submit({
        systemId: 'forge',
        requestId,
        adjustments: [{ actorId: smith.id, delta: 1 }],
      });
      assert.deepEqual(answer, { success: false, reason: 'invalid-command' }, requestId);
    }
    assert.equal(world.applied, 0);
    const accepted = await service.submit({
      systemId: 'forge',
      requestId: `${'x'.repeat(63)}-`,
      adjustments: [{ actorId: smith.id, delta: 1 }],
    });
    assert.equal(accepted.success, true, 'a 64-character id of letters, digits, _ and - is kept');
  });

  it('refuses a relayed id that is not one flag-key segment', async () => {
    const world = adjustWorld({ actors: [supplyActor('Smith')] });
    const reply = await browser(world, 'gm').handleSocketMessage(
      {
        kind: SESSION_ADJUST_SOCKET_KIND.REQUEST,
        systemId: 'forge',
        requestId: 'grant.1',
        sessionId: 's',
        adjustments: [{ actorId: 'smith', delta: 1 }],
      },
      'gm2'
    );
    assert.equal(reply.response.reason, 'invalid-command');
    assert.equal(world.applied, 0);
  });
});

describe('who may adjust, and where it is applied', () => {
  it('refuses a non-GM caller gm-required with nothing sent', async () => {
    const world = adjustWorld({ actors: [supplyActor('Smith')] });
    const answer = await browser(world, 'player').submit({
      systemId: 'forge',
      adjustments: [{ actorId: 'smith', delta: 1 }],
    });
    assert.deepEqual(answer, { success: false, reason: 'gm-required' });
    assert.deepEqual(world.sent, []);
    assert.equal(world.applied, 0);
  });

  it('answers active-gm-missing with no GM connected', async () => {
    const world = adjustWorld({ actors: [supplyActor('Smith')] });
    world.elected = null;
    const answer = await browser(world, 'gm').submit({
      systemId: 'forge',
      adjustments: [{ actorId: 'smith', delta: 1 }],
    });
    assert.equal(answer.reason, 'active-gm-missing');
    assert.deepEqual(world.sent, []);
  });

  it('relays a non-elected GM to the elected GM, which applies it', async () => {
    const smith = supplyActor('Smith');
    const world = adjustWorld({ actors: [smith] });
    browser(world, 'gm');
    const answer = await submitted(world, browser(world, 'gm2'), {
      systemId: 'forge',
      adjustments: [{ actorId: smith.id, delta: 2 }],
    });
    assert.equal(answer.success, true, JSON.stringify(answer));
    assert.equal(supplyOf(smith).available, 4);
    assert.equal(world.applied, 1);
  });

  it('re-checks that a relayed sender is a GM', async () => {
    const world = adjustWorld({ actors: [supplyActor('Smith')] });
    const elected = browser(world, 'gm');
    const reply = await elected.handleSocketMessage(
      {
        kind: SESSION_ADJUST_SOCKET_KIND.REQUEST,
        systemId: 'forge',
        requestId: 'spoofed',
        sessionId: 'player-session',
        adjustments: [{ actorId: 'smith', delta: 9 }],
      },
      'player'
    );
    assert.equal(reply.response.reason, 'gm-required');
    assert.equal(world.applied, 0);
  });

  it('stays silent when a second browser of the elected GM loses the claim', async () => {
    const world = adjustWorld({ actors: [supplyActor('Smith')] });
    const held = { run: async () => ({ success: false, reason: 'claim-held' }) };
    const loser = browser(world, 'gm', { authority: held });
    const reply = await loser.handleSocketMessage(
      {
        kind: SESSION_ADJUST_SOCKET_KIND.REQUEST,
        systemId: 'forge',
        requestId: 'r',
        sessionId: 's',
        adjustments: [{ actorId: 'smith', delta: 1 }],
      },
      'gm2'
    );
    assert.equal(reply, null);
    assert.deepEqual(world.sent, []);
  });
});

describe('a Retry', () => {
  it('takes a fresh requestId after a handler that threw before any row', async () => {
    const smith = supplyActor('Smith');
    const world = adjustWorld({ actors: [smith] });
    let broken = true;
    Object.defineProperty(world, 'now', {
      get() {
        if (broken) {
          broken = false;
          throw new Error('the clock is unreadable');
        }
        return 1000;
      },
    });
    const service = browser(world, 'gm');
    const failed = await service.submit({
      systemId: 'forge',
      adjustments: [{ actorId: smith.id, delta: 1 }],
    });
    assert.equal(failed.reason, 'operation-failed');
    assert.equal(failed.results, undefined);
    assert.notEqual(failed.retry.requestId, failed.requestId, 'a settled id replays its failure');
    assert.deepEqual(failed.retry.adjustments, [{ actorId: smith.id, delta: 1 }]);
    const retried = await service.submit(failed.retry);
    assert.equal(retried.success, true, JSON.stringify(retried));
    assert.equal(supplyOf(smith).available, 3);
  });

  it('answers operation-failed, keeping the requestId, when the authority rejects', async () => {
    const world = adjustWorld({ actors: [supplyActor('Smith')] });
    const rejecting = {
      run: async () => {
        throw new Error('the settle write was rejected');
      },
    };
    const request = {
      systemId: 'forge',
      requestId: 'keep-me',
      adjustments: [{ actorId: 'a', delta: 1 }],
    };
    const answer = await browser(world, 'gm', { authority: rejecting }).submit(request);
    assert.equal(answer.success, false);
    assert.equal(answer.reason, 'operation-failed');
    assert.equal(answer.requestId, 'keep-me');
    assert.deepEqual(answer.retry, request, 'rows may have applied, so only the same id is safe');
  });

  it('reuses the requestId when no answer arrived, so the ledger applies it once', async () => {
    const smith = supplyActor('Smith');
    const world = adjustWorld({ actors: [smith] });
    browser(world, 'gm');
    const relaying = browser(world, 'gm2', { timeoutMs: 500 });
    const request = { systemId: 'forge', adjustments: [{ actorId: smith.id, delta: 2 }] };
    const lost = await submitted(world, relaying, request, { dropReplies: true });
    assert.equal(lost.reason, 'command-timeout');
    assert.equal(supplyOf(smith).available, 4, 'it did apply; only the answer was lost');
    assert.equal(lost.retry.requestId, lost.requestId);
    const retried = await submitted(world, relaying, lost.retry);
    assert.equal(retried.success, true, JSON.stringify(retried));
    assert.equal(supplyOf(smith).available, 4, 'applied once');
  });

  it('replays a lost partial answer, then re-sends only its failed rows', async () => {
    const smith = supplyActor('Smith');
    const late = supplyActor('Late');
    const world = adjustWorld({ actors: [smith] });
    browser(world, 'gm');
    const relaying = browser(world, 'gm2', { timeoutMs: 500 });
    const request = {
      systemId: 'forge',
      adjustments: [
        { actorId: smith.id, delta: 1 },
        { actorId: late.id, delta: 1 },
      ],
    };
    const lost = await submitted(world, relaying, request, { dropReplies: true });
    assert.equal(lost.reason, 'command-timeout');
    assert.equal(lost.retry.requestId, lost.requestId);
    const replayed = await submitted(world, relaying, lost.retry);
    assert.equal(world.applied, 1, 'the ledger answered the Retry');
    assert.deepEqual(
      replayed.results?.map((row) => row.success),
      [true, false],
      JSON.stringify(replayed)
    );
    assert.equal(supplyOf(smith).available, 3, 'applied once');
    assert.notEqual(replayed.retry.requestId, lost.requestId);
    assert.deepEqual(replayed.retry.adjustments, [{ actorId: late.id, delta: 1 }]);
    world.actors.set(late.id, late);
    const settled = await submitted(world, relaying, replayed.retry);
    assert.equal(settled.success, true, JSON.stringify(settled));
    assert.equal(supplyOf(smith).available, 3);
    assert.equal(supplyOf(late).available, 3);
  });

  it('re-sends only the failed rows under a fresh requestId once rows were answered', async () => {
    const smith = supplyActor('Smith');
    const late = supplyActor('Late');
    const world = adjustWorld({ actors: [smith] });
    const service = browser(world, 'gm');
    const first = await service.submit({
      systemId: 'forge',
      adjustments: [
        { actorId: smith.id, delta: 1 },
        { actorId: late.id, delta: 1 },
      ],
    });
    assert.equal(first.results[1].reason, 'actor-not-found');
    assert.notEqual(first.retry.requestId, first.requestId);
    assert.deepEqual(first.retry.adjustments, [{ actorId: late.id, delta: 1 }]);
    world.actors.set(late.id, late);
    const retried = await service.submit(first.retry);
    assert.equal(retried.success, true, JSON.stringify(retried));
    assert.equal(supplyOf(late).available, 3);
    assert.equal(supplyOf(smith).available, 3, 'the applied row was not sent again');
  });

  it('answers no retry once every row applied', () => {
    const request = { systemId: 'forge', requestId: 'r', adjustments: [] };
    assert.equal(
      adjustmentRetry(request, { success: true, results: [] }, () => 'x'),
      null
    );
  });
});

describe('the composition root', () => {
  const NOW = 50_000;
  const POLICY = { mode: 'both', every: 1, unit: 'hours', bankLimit: 5 };

  /**
   * One delta submitted, then one relayed by `gm2`, through `createSessionAdjustmentsForFabricate`
   * over `runManager`, under stand-in `game` and `foundry` globals restored afterwards.
   */
  async function composedAdjust(runManager) {
    const saved = { game: globalThis.game, foundry: globalThis.foundry };
    const smith = supplyActor('Smith', { available: 0, accruedThrough: NOW - 2 * HOUR });
    const users = { gm: { id: 'gm', isGM: true }, gm2: { id: 'gm2', isGM: true } };
    const emitted = [];
    const game = {
      time: { worldTime: 0 },
      user: users.gm,
      users: { activeGM: users.gm, get: (id) => users[id] ?? null },
      actors: { get: (id) => (id === smith.id ? smith : null) },
      socket: {
        emit: (...args) => {
          emitted.push(args);
        },
      },
    };
    Object.assign(globalThis, { game, foundry: { utils: { randomID: () => 'fixed-id' } } });
    try {
      const library = {
        version: ITERATIVE_LIBRARY_VERSION,
        counters: [],
        actions: [],
        sessionSupply: POLICY,
      };
      const fabricate = {
        craftingRunManager: runManager,
        craftingSystemManager: {
          getSystem: (id) => (id === 'forge' ? { iterative: library } : null),
        },
      };
      const authority = replicatedAuthorityFixture().authority;
      const service = createSessionAdjustmentsForFabricate({ fabricate, authority });
      game.time.worldTime = NOW;
      const adjustments = [{ actorId: smith.id, delta: 1 }];
      const answer = await service.submit({ systemId: 'forge', adjustments });
      const submitted = supplyOf(smith);
      const relayed = { systemId: 'forge', requestId: 'relayed', sessionId: 'other', adjustments };
      await service.handleSocketMessage(
        { kind: SESSION_ADJUST_SOCKET_KIND.REQUEST, ...relayed },
        'gm2'
      );
      return { answer, submitted, relayed: supplyOf(smith), emitted };
    } finally {
      Object.assign(globalThis, saved);
    }
  }

  it('accrues to the world time it reads at each request, not at composition', async () => {
    const { answer, submitted, relayed, emitted } = await composedAdjust(new CraftingRunManager());
    assert.equal(answer.success, true, JSON.stringify(answer));
    assert.deepEqual(submitted, { available: 3, accruedThrough: NOW });
    assert.deepEqual(relayed, { available: 4, accruedThrough: NOW });
    assert.equal(emitted.length, 1);
    const [event, reply, options] = emitted[0];
    assert.equal(event, EVENT_SCENE_SOCKET);
    assert.equal(reply.kind, SESSION_ADJUST_SOCKET_KIND.REPLY);
    assert.deepEqual(options, { recipients: ['gm2'] });
  });

  it('reads that world time through the manager’s public nowWorldTime alone', async () => {
    const real = new CraftingRunManager();
    const manager = {
      durationToSeconds: (time) => real.durationToSeconds(time),
      nowWorldTime: () => real.nowWorldTime(),
    };
    const { answer, submitted, relayed } = await composedAdjust(manager);
    assert.equal(answer.success, true, JSON.stringify(answer));
    assert.deepEqual(submitted, { available: 3, accruedThrough: NOW });
    assert.deepEqual(relayed, { available: 4, accruedThrough: NOW });
  });
});
