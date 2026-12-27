/**
 * A world whose one Simple task awards a currency through the real engine, its Items recorded
 * rather than written and its currency credited for real to a purse on the actor's `_source`.
 */
import { SETTING_KEYS } from '../../src/config/settings.js';
import { createGatheringResultCreator } from '../../src/gatheringResultCreation.js';
import { ActorPropertyCoinSpender } from '../../src/systems/CoinSpenders.js';

import { applyDocumentUpdate } from './companionRewardWorld.js';
import { BLIND_SYSTEM_ID } from './gathering-blind-runs.js';
import { economyWorld, mergingActor } from './gatheringEconomyWorld.js';
import { installTriggerGlobals } from './gatheringTriggerWorld.js';

export const LADDER = [
  { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [] },
];
export const GOLD = { id: 'r-gold', kind: 'currency', unit: 'gp', quantity: 25 };
export const ORE = { id: 'r', componentId: 'comp-ore', quantity: 1 };

let restoreGlobals = null;

/** Puts back the globals the last currency world installed; each test's `afterEach` calls it. */
export function restoreCurrencyWorld() {
  restoreGlobals?.();
  restoreGlobals = null;
}

/** An actor whose currency lives on `_source`, as the world's credit writer reads and writes it. */
export function purseActor(id, gp) {
  const actor = mergingActor({ id, uuid: `Actor.${id}` });
  actor._source = { system: { currency: { gp } }, flags: {} };
  // An embedded collection, so the actor can hold and spend Items.
  actor.items = Object.assign([], {
    get: (itemId) => actor.items.find((item) => item.id === itemId),
  });
  Object.defineProperty(actor, 'system', { get: () => actor._source.system });
  actor.update = async (payload) => {
    applyDocumentUpdate(actor._source, payload);
    return actor;
  };
  return actor;
}

export const goldOf = (actor) => actor._source.system.currency.gp;

/**
 * A world whose Simple task's set holds `results`, its Items recorded rather than written and its
 * currency credited for real, under a system whose currency is on unless `currency` is false.
 */
export function currencyWorld({
  results = [ORE, GOLD],
  currency = true,
  build = economyWorld,
  ...options
} = {}) {
  restoreCurrencyWorld();
  restoreGlobals = installTriggerGlobals().restore;
  const economy = build({ passes: true, ...options });
  const { world } = economy;
  world.actor = purseActor('actor-blind', 5);
  const [system] = world.systems;
  system.requirements = { currency: { enabled: currency } };
  const { tasks } = world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[BLIND_SYSTEM_ID];
  tasks[0].resultGroups = [{ id: 'win', name: 'Yield', results: structuredClone(results) }];
  const currencySeams = {
    getCurrencyConfig: () => ({ spendStrategy: 'actorProperty', units: LADDER, macros: {} }),
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
  };
  const creator = createGatheringResultCreator(null, { currencySeams });
  world.engine.resultCreator = {
    ...creator,
    create: async (payload) => {
      world.created.push(payload);
      return [];
    },
  };
  return { ...economy, system, task: tasks[0] };
}

/** One attempt from start to its terminal commit, with the run it left. */
export async function attempt(economy, { sources = undefined } = {}) {
  const started = await economy.start(sources && { actor: economy.world.actor });
  if (!started?.runId) return { started, run: null };
  const response = await economy.execute(started);
  return { started, response, run: economy.run(started.runId) };
}

/** The actor's next credit lands, then its acknowledgement is lost. */
export function interruptCredit(actor) {
  const update = actor.update;
  actor.update = async (payload) => {
    actor.update = update;
    await update(payload);
    throw new Error('the credit acknowledgement was lost');
  };
}

/** The error `promise` rejects with, else null. */
export const settled = (promise) =>
  promise.then(
    () => null,
    (error) => error
  );

export const rewardsEffect = (run) =>
  run?.executionJournal?.effects.find((effect) => effect.effectId === 'rewards') ?? null;
