/**
 * The real shapes the in-app gathering outcome reads, made by the real engine and the real Journal
 * builder rather than written by hand: the start reply and the executed reply as the journal-run
 * command serializes them (`serializedOperationResult`, a secret check's settle included, which
 * lies over the start as `executePublicGather` lays it), and the player's Journal listing before
 * the execute, after it, and as it reads while the awards are still being applied (the engine
 * records the finished run first, its execution journal `planned`). Plain data, so a test may build
 * them before it installs its own globals.
 */
import { serializedOperationResult } from '../../src/systems/journalRunReply.js';
import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';

import { BLIND_PLAYER } from './gathering-blind-runs.js';
import { economyWorld } from './gatheringEconomyWorld.js';

/** The stored run as the engine holds it between recording the run and applying its awards. */
function awardsPlanned(run) {
  const journal = run.executionJournal;
  if (!journal) return run;
  const effects = (journal.effects ?? []).map((effect) =>
    effect?.effectId === 'results' ? { ...effect, phase: 'planned' } : effect
  );
  return { ...run, executionJournal: { ...journal, status: 'planned', effects } };
}

/** The run as a legacy attempt is held then: no lifecycle version or
 * execution journal, its settlement pending. */
function legacyPending(run) {
  const legacy = { ...run };
  delete legacy.lifecycleVersion;
  delete legacy.executionJournal;
  return { ...legacy, historySettlement: { awards: 'pending' } };
}

/** The player's Journal listing of `world`'s gatherer, each history run passed through `mutate`. */
function playerListing(world, mutate = (run) => run) {
  // The player owns the gatherer, as a player's own character is.
  world.actor.testUserPermission = (user, level) =>
    user?.isGM === true || (level === 'OWNER' && user?.id === BLIND_PLAYER.id);
  const runs = world.runManager;
  const source = new Proxy(runs, {
    get(target, property) {
      const value = Reflect.get(target, property);
      if (property === 'getRunHistory') {
        return (...args) => value.apply(target, args).map((run) => mutate(structuredClone(run)));
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  return new RunJournalBuilder({
    gatheringRunSource: source,
    getSystem: () => world.systems[0],
    getGatheringTask: (_environmentId, taskId) => world.composedTask(taskId),
    getGatheringBlindSecret: null,
    isGatheringIdentityHidden: () => false,
    getResultItem: () => null,
    getComponent: () => null,
    localize: (key) => key,
    nowWorldTime: () => world.clock.worldTime,
  }).buildListing({ actor: world.actor, viewer: BLIND_PLAYER });
}

/**
 * One real attempt under `economyWorld(options)`.
 *
 * @returns {Promise<{started: object, reply: object, secretReply: object, before: object,
 *   listing: object, planned: object, legacyPlanned: object}>} the start reply, the executed reply and its secret form,
 *   and the listing before the execute, after it, and while its awards are planned, under each
 *   stored shape
 */
export async function realOutcomeShapes(options = {}) {
  const economy = economyWorld(options);
  const { world } = economy;
  const startedRaw = await economy.start();
  const started = serializedOperationResult(startedRaw);
  const before = playerListing(world);
  const settledRaw = await economy.execute(startedRaw);
  const shapes = {
    started,
    reply: { ...started, ...serializedOperationResult(settledRaw) },
    secretReply: { ...started, ...serializedOperationResult(settledRaw, { secret: true }) },
    before,
    listing: playerListing(world),
    planned: playerListing(world, awardsPlanned),
    legacyPlanned: playerListing(world, legacyPending),
  };
  return JSON.parse(JSON.stringify(shapes));
}
