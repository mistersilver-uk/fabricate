/**
 * What a player receives at each stage of one blind gathering run (listing, run records, Journal
 * rows, public hooks, chat and the command responses), and the comparison of two such views with only
 * the player's own stamina set aside.
 */
import assert from 'node:assert/strict';

import { SETTING_KEYS } from '../../src/config/settings.js';
import { GatheringHookPublisher } from '../../src/systems/GatheringHookPublisher.js';
import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';

import { BLIND_SYSTEM_ID } from './gathering-blind-runs.js';
import { playerViewer } from './gatheringAttemptHarness.js';
import { economyWorld } from './gatheringEconomyWorld.js';

export const OWN = '<own stamina>';
const posted = [];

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
export async function playerView(options) {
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
  // The real publisher, on the primary GM's client, so every public hook payload is caught.
  const hooks = [];
  const callAll = (name, payload) => {
    hooks.push([name, payload]);
  };
  world.engine.hookPublisher = new GatheringHookPublisher({ hooks: { callAll } });
  world.engine.isPrimaryGM = () => true;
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

export function assertSameView(first, second) {
  for (const stage of ['before', 'after']) {
    const [a, b] = [first[stage], second[stage]];
    assert.deepEqual(a.journal, b.journal, `${stage}: Journal rows`);
    assert.deepEqual(a.hooks, b.hooks, `${stage}: hooks`);
    if (stage === 'after') assert.ok(a.hooks.length > 0, 'the attempt published its hooks');
    for (const part of ['response', 'listing', 'runs']) {
      assert.deepEqual(withoutOwnStamina(a[part]), withoutOwnStamina(b[part]), `${stage}: ${part}`);
    }
    assert.deepEqual(a.chat.map(maskNetStamina), b.chat.map(maskNetStamina), `${stage}: chat`);
  }
}
