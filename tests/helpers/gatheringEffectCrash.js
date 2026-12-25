/**
 * A GM's crash part-way through a gathering run's writes, and the next GM's boot through the
 * module's own run authority. A crash is a write that never answers: the journal keeps the phase it
 * last persisted, as it would after a reload.
 */
import { createJournalAuthorityForFabricate } from '../../src/bootstrap/journalOperations.js';

import { authorityLedger, installGlobals } from './bootstrapJournalRealms.js';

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

/**
 * Run `body` as GM `gmId` of this world, with the globals the module's run authority reads. The
 * world keeps one run ledger, as a world keeps its run-authority journal entry, and the server
 * read a held-claim check proves its claim by answers with it.
 */
export async function asWorldGm(world, gmId, body) {
  const gm = { id: gmId, isGM: true };
  world.runLedger ??= authorityLedger();
  let ids = 0;
  const restore = installGlobals({
    game: {
      value: {
        user: gm,
        users: { activeGM: gm, get: (id) => (id === gmId ? gm : null) },
        journal: [world.runLedger],
        i18n: { localize: (key) => key },
      },
    },
    foundry: { value: { utils: { randomID: () => `${gmId}-${++ids}` } } },
    Hooks: { value: { callAll: () => true } },
    CONFIG: { value: { DatabaseBackend: { get: async () => [world.runLedger] } } },
    JournalEntry: { value: class JournalEntry {} },
  });
  try {
    return await body();
  } finally {
    restore();
  }
}

/** One client's run authority, as `createJournalAuthorityForFabricate` composes it. */
export function moduleAuthority(world) {
  return createJournalAuthorityForFabricate({
    gatheringRunManager: world.runManager,
    gatheringRichStateService: world.richState,
    gatheringBlindRunStore: world.blindStore,
    craftingRunManager: { reconstructVersionedExecutions: async () => ({ success: true }) },
  });
}

/** One GM's boot on a fresh client: the module's authority recovers before any command. */
export function bootRecovery(world, gmId = 'gm') {
  return asWorldGm(world, gmId, () => moduleAuthority(world).bootstrapRecovery());
}

/** Drop this world's claim page, as another GM's release or a deleted page would. */
export function dropClaim(world) {
  world.runLedger.pages.clear();
}

/** Capture console warnings while `body` runs. */
export async function warningsDuring(body) {
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => {
    warnings.push(args);
  };
  try {
    await body();
  } finally {
    console.warn = warn;
  }
  return warnings;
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
