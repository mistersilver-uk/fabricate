/**
 * Two blind worlds that differ only in failure policy, stamina cost and node timing, each with a
 * failed timed run and a disabled place. Before and after maturity a player receives the same
 * listing, run records, Journal rows and hooks, apart from the player's own stamina, and chat
 * differs only by the net stamina.
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';

import { BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import { playerViewer } from './helpers/gatheringAttemptHarness.js';
import { economyWorld } from './helpers/gatheringEconomyWorld.js';

const OWN = '<own stamina>';
const posted = [];

afterEach(() => {
  delete globalThis.ChatMessage;
});

function journalOf(world) {
  const tasks = () =>
    world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[BLIND_SYSTEM_ID].tasks;
  return new RunJournalBuilder({
    gatheringRunSource: world.runManager,
    getSystem: () => ({ id: BLIND_SYSTEM_ID, name: 'Blind System' }),
    getGatheringTask: (_environmentId, taskId) => tasks().find(({ id }) => id === taskId) ?? null,
    getGatheringBlindSecret: (runId) => world.blindStore.get(runId),
    localize: (key) => key,
    nowWorldTime: () => world.clock.worldTime,
  });
}

/** What the player receives at each stage of one failed blind run. */
async function playerView(options) {
  posted.length = 0;
  const create = async (data) => {
    posted.push(data.content);
  };
  Object.assign(globalThis, { ChatMessage: { getSpeaker: () => ({}), create } });
  const economy = economyWorld({
    selectionMode: 'blind',
    passes: false,
    timed: true,
    chat: true,
    closedPlaces: ['env-closed'],
    ...options,
  });
  const { world } = economy;
  const hooks = [];
  const publishAttemptCompleted = (payload) => {
    hooks.push(payload);
  };
  world.engine.hookPublisher = { publishAttemptCompleted };
  const journal = journalOf(world);
  const stage = async (response) => ({
    response,
    listing: await world.engine.listForActor({ viewer: playerViewer, actor: world.actor }),
    runs: structuredClone(world.actor.flags.fabricate.gatheringRuns),
    journal: journal.buildListing({ actor: world.actor, viewer: playerViewer }),
    hooks: structuredClone(hooks),
    chat: [...posted],
  });
  const started = await economy.start();
  const before = await stage(started);
  return { before, after: await stage(await economy.execute(started)) };
}

/** `value` with the player's own stamina set aside: pools, stamina evidence and the refund. */
function withoutOwnStamina(value) {
  if (Array.isArray(value)) return value.map((entry) => withoutOwnStamina(entry));
  if (!value || typeof value !== 'object') return value;
  if (value.effectId === 'refund') return OWN;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) =>
      ['stamina', 'staminaPool'].includes(key) ? [key, OWN] : [key, withoutOwnStamina(entry)]
    )
  );
}

/** A chat card with only its stamina figure masked. */
const maskNetStamina = (content) =>
  content.replace(/(fa-bolt[\s\S]*?__stat-value">)[^<]*/u, `$1${OWN}`);

const WORLDS = [
  { policy: { failureStamina: 'half', failureDepletesNode: true }, cost: 3 },
  {
    policy: { failureStamina: 'none', failureDepletesNode: false },
    cost: 4,
    depletionTiming: 'onSuccess',
  },
  // At maturity the first world takes its reserved unit and this one releases it.
  { policy: { failureStamina: 'none', failureDepletesNode: false }, cost: 4 },
];

function assertSameView(first, second) {
  for (const stage of ['before', 'after']) {
    const [a, b] = [first[stage], second[stage]];
    assert.deepEqual(a.journal, b.journal, `${stage}: Journal rows`);
    assert.deepEqual(a.hooks, b.hooks, `${stage}: hooks`);
    for (const part of ['response', 'listing', 'runs']) {
      assert.deepEqual(withoutOwnStamina(a[part]), withoutOwnStamina(b[part]), `${stage}: ${part}`);
    }
    assert.deepEqual(a.chat.map(maskNetStamina), b.chat.map(maskNetStamina), `${stage}: chat`);
  }
}

test('a player receives the same from worlds that differ only in policy, cost and timing', async () => {
  const [first, second] = [await playerView(WORLDS[0]), await playerView(WORLDS[1])];
  assertSameView(first, second);
  assert.equal(first.after.chat.length, 1, 'each failed run posted its card');
  assert.notEqual(first.after.chat[0], second.after.chat[0], 'the net stamina does differ');
});

test('a player cannot tell a unit taken at maturity from a reservation released', async () => {
  const [taken, released] = [await playerView(WORLDS[0]), await playerView(WORLDS[2])];
  assertSameView(taken, released);
});
