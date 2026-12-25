/**
 * A GM's crash part-way through a gathering run's writes, and the reconstructor the next GM's
 * authority runs at boot. A crash is a write that never answers: the journal keeps the phase it
 * last persisted, as it would after a reload.
 */
import {
  createGatheringEffectRecovery,
  withGatheringEffectRecovery,
} from '../../src/systems/gatheringEffectRecovery.js';
import { createJournalExecutionReconstructor } from '../../src/systems/journalRunCommands.js';

/**
 * Arm one crash: the `nth` run-record write (`journal`) or node write (`node`) from now never
 * answers, after landing when `landed`. Resolves once the crash is reached, with the writer back.
 */
export function crashAt(economy, { kind, nth = 1, landed = false }) {
  const { world } = economy;
  const target = kind === 'journal' ? world.actor : world.environmentStore;
  const method = kind === 'journal' ? 'setFlag' : 'patchNodeRuntime';
  const original = target[method];
  let seen = 0;
  return new Promise((reached) => {
    target[method] = async function crashing(...args) {
      const counts = kind === 'node' || args[1] === 'gatheringRuns';
      if (!counts || ++seen !== nth) return original.apply(this, args);
      if (landed) await original.apply(this, args);
      target[method] = original;
      reached();
      return new Promise(() => {});
    };
  });
}

/** The reconstructor the authority runs at boot, with gathering effect recovery first. */
export function reconstructorFor(world) {
  return createJournalExecutionReconstructor({
    getCraftingRunManager: () => ({
      reconstructVersionedExecutions: async () => ({ success: true }),
    }),
    getGatheringRunManager: () =>
      withGatheringEffectRecovery(
        world.runManager,
        createGatheringEffectRecovery({
          getRunManager: () => world.runManager,
          getRichState: () => world.richState,
          getBlindStore: () => world.blindStore,
        })
      ),
  });
}

/** The world's one run as stored, read past the crashed client's cache. */
export function onlyRun({ world }) {
  world.runManager.invalidateCache(world.actor);
  return (
    world.runManager.getActiveRuns(world.actor)[0] ?? world.runManager.getRunHistory(world.actor)[0]
  );
}

export const phases = (run) =>
  Object.fromEntries(run.executionJournal.effects.map((effect) => [effect.effectId, effect.phase]));
