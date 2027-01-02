/**
 * Faults for the group check suites: a one-shot replacement, a reload that drops everything
 * written after a chosen write, and a world whose stages also cost coin.
 */
import { groupCraftWorld } from './groupCraftWorld.js';

/** `fn(real, ...args)` once in place of `object[method]`, then the method as it was. */
export function once(object, method, fn) {
  const real = object[method];
  object[method] = async (...args) => {
    object[method] = real;
    return fn(real, ...args);
  };
}

/** `fn`'s answer with `console.error` silenced: the faults here are logged by design. */
export async function quiet(fn) {
  const error = console.error;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = error;
  }
}

/** The kinds and phases of the host run's execution journal, as `kind:phase`. */
export const journalPhases = (journal) =>
  (journal?.effects ?? []).map((effect) => `${effect.kind}:${effect.phase}`);

/**
 * Remembers the starter's flags, stock and the world's coin right after the first run write whose
 * execution journal `matches`, so `reload()` can put them back: as if the GM's client stopped
 * there and lost every later write.
 */
export function reloadPoint(world, matches) {
  const actor = world.starter;
  const persist = world.manager._persist;
  let saved = null;
  world.manager._persist = async function (...args) {
    const answer = await persist.apply(this, args);
    const journal = args[1]?.active?.[world.runId]?.executionJournal;
    if (!saved && journal && matches(journal)) {
      saved = {
        flags: structuredClone(actor._flags),
        items: actor.items.map((item) => [item, structuredClone(item.system)]),
        wallet: world.wallet,
      };
    }
    return answer;
  };
  return {
    reached: () => saved !== null,
    reload() {
      world.manager._persist = persist;
      actor._flags = saved.flags;
      actor.items = saved.items.map(([item, system]) => Object.assign(item, { system }));
      world.wallet = saved.wallet;
      world.manager.invalidateCache(actor.id);
    },
  };
}

/**
 * A group craft world whose every stage also costs 5 gp, paid from `world.wallet` (20 to start)
 * when the stage's inputs are taken and refunded to it. `refundFails` makes a refund fail.
 */
export function coinWorld(options, { refundFails = false } = {}) {
  const world = groupCraftWorld(options);
  world.wallet = 20;
  const engine = world.engine;
  const prepare = engine._prepareFreshVersionedStage;
  engine._prepareFreshVersionedStage = async function (...args) {
    const prepared = await prepare.apply(this, args);
    if (prepared?.valid) prepared.currencySpends = [{ unit: 'gp', amount: 5 }];
    return prepared;
  };
  engine._spendCraftCurrencyVersioned = async (_actor, _recipe, spends) => {
    world.wallet -= 5;
    return { valid: true, message: null, groups: [], settledSpends: structuredClone(spends) };
  };
  engine._refundCraftCurrency = async (_actor, _recipe, spends) => {
    if (refundFails) return { valid: false, groups: [] };
    world.wallet += 5 * (spends?.length ?? 0);
    return { valid: true, groups: [] };
  };
  return world;
}
