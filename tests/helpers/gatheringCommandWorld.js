/**
 * One economy world under the GM's Journal command service and the engine's run authority, as a
 * GM's client composes them: a run is started as a player's request is, and the Journal's Finish
 * is the command the GM's client executes.
 */
import assert from 'node:assert/strict';

import {
  createGatheringJournalRunOperations,
  createJournalRunCommandService,
  installGatheringJournalRunAuthority,
} from '../../src/systems/journalRunCommands.js';

import { TASK_ID, economyWorld } from './gatheringEconomyWorld.js';
import { onlyRun } from './gatheringEffectCrash.js';
import { replicatedAuthorityFixture } from './replicatedJournalAuthority.js';

const GM = { id: 'gm', isGM: true };

/** The GM's command service and the engine's run authority over one economy world. */
export function authorityWorld(options) {
  const economy = economyWorld(options);
  const { world } = economy;
  const fixture = replicatedAuthorityFixture({ now: () => 1000 });
  const services = {};
  let sequence = 0;
  const operations = createGatheringJournalRunOperations({
    engine: world.engine,
    runManager: world.runManager,
    getService: () => services.gm,
    getUser: () => GM,
  });
  services.gm = createJournalRunCommandService({
    authority: fixture.authority,
    operations: { gathering: operations },
    currentUser: () => GM,
    activeGM: () => GM,
    getUser: () => GM,
    resolveUuid: async (uuid) => (uuid === world.actor.uuid ? world.actor : null),
    emit: () => {},
    randomId: () => `gm-${++sequence}`,
    timeoutMs: 2000,
    now: () => 1000,
    promptCheck: async () => ({ confirmed: true }),
    postRollHandoff: async () => ({ success: true }),
  });
  installGatheringJournalRunAuthority({
    engine: world.engine,
    service: services.gm,
    evaluatePreparedRunCheck: () => ({ engineEvaluated: true, success: true, data: {} }),
  });
  return { ...economy, service: services.gm };
}

/**
 * A timed run started through the engine's request, then matured: `completionMode` is how it
 * finishes, on world time or at the Journal's Finish.
 */
export async function startedTimedRun(economy, { completionMode = 'worldTime' } = {}) {
  const { world } = economy;
  const started = await world.engine.requestStart({
    actor: world.actor,
    environmentId: world.environments[0].id,
    taskId: TASK_ID,
    lifecycleVersion: 1,
    completionMode,
  });
  assert.equal(started.success, true, JSON.stringify(started));
  world.clock.worldTime += 120;
  return onlyRun(economy);
}

/** The Journal's Finish for `run`, as the GM's client executes it. */
export function manualCollect(economy, run) {
  return economy.service.executeJournalRunCommand(
    {
      actorUuid: economy.world.actor.uuid,
      runType: 'gathering',
      runId: run.id,
      expectedRevision: run.runRevision,
      action: 'execute',
      payload: { trigger: 'manual' },
    },
    { interactive: false }
  );
}
