/**
 * A world whose one Simple task's result set can hold choice groups, through the real engine and
 * the real result creator: its Items are created on the actor, stacked where they match, and its
 * currency credited for real to the purse the currency world keeps.
 */
import { createGatheringResultCreator } from '../../src/gatheringResultCreation.js';
import { ActorPropertyCoinSpender } from '../../src/systems/CoinSpenders.js';
import { gatheringAwardChoiceSettler } from '../../src/systems/gatheringAwardChoiceSettle.js';

import { currencyWorld, LADDER } from './gatheringCurrencyWorld.js';

export { goldOf, restoreCurrencyWorld, settled } from './gatheringCurrencyWorld.js';

export const ORE = Object.freeze({ id: 'r-ore', componentId: 'comp-ore', quantity: 1 });
export const GEM = Object.freeze({ id: 'm-gem', componentId: 'comp-gem', quantity: 2 });
export const SALT = Object.freeze({ id: 'm-salt', componentId: 'comp-salt', quantity: 3 });
export const COIN = Object.freeze({ id: 'm-coin', kind: 'currency', unit: 'gp', quantity: 4 });

/** A choice group over `members`, the player's by default, any one of them. */
export const choice = (members, fields = {}) => ({
  id: 'choice',
  alternatives: members.map((member) => ({ ...member })),
  ...fields,
});

/** A rolled group whose `selectionFormula` reads each member's range in turn: 1, 2, 3 and on. */
export const rolled = (members, fields = {}) =>
  choice(
    members.map((member, index) => ({
      ...member,
      selectionRange: { from: index + 1, to: index + 1 },
    })),
    { chooser: 'rolled', selectionFormula: '1d3', ...fields }
  );

/** An actor whose embedded Items are created and updated in memory, as the stack guard reads them. */
function holdItems(actor) {
  let next = 0;
  const flagOf = (item) => (scope, key) => item.flags?.[scope]?.[key];
  actor.createEmbeddedDocuments = async (_type, rows) =>
    rows.map((data) => {
      next += 1;
      const item = { ...structuredClone(data), id: data._id, uuid: `${actor.uuid}.Item.i${next}` };
      Object.assign(item, { parent: actor, getFlag: flagOf(item) });
      item.update = async (patch) => {
        globalThis.foundry.utils.mergeObject?.(item, patch) ?? Object.assign(item, patch);
        return item;
      };
      item._source = item;
      actor.items.push(item);
      return item;
    });
  actor.updateEmbeddedDocuments = async (_type, updates) =>
    Promise.all(
      updates.map(({ _id, ...patch }) => {
        const item = actor.items.find((entry) => entry.id === _id);
        for (const [path, value] of Object.entries(patch)) {
          globalThis.foundry.utils.setProperty(item, path, value);
        }
        return item;
      })
    );
  return actor;
}

/** The actor's held Items, as `[componentId-ish name, quantity]` pairs. */
export const heldItems = (actor) =>
  actor.items.map((item) => [item.name, Number(item.system?.quantity ?? 1)]);

/**
 * A currency world whose task's one set holds `results`, with the components `comp-gem` and
 * `comp-salt` beside `comp-ore`, and every Item really created on the actor.
 */
export function choiceWorld({ results = [ORE, choice([GEM, SALT])], ...options } = {}) {
  const economy = currencyWorld({ results, ...options });
  const { world, system } = economy;
  system.components = [
    { id: 'comp-ore', name: 'Ore', difficulty: 1 },
    { id: 'comp-gem', name: 'Gem', difficulty: 1 },
    { id: 'comp-salt', name: 'Salt', difficulty: 1 },
  ];
  holdItems(world.actor);
  const currencySeams = {
    getCurrencyConfig: () => ({ spendStrategy: 'actorProperty', units: LADDER, macros: {} }),
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
  };
  const creator = createGatheringResultCreator(null, { currencySeams });
  const created = [];
  world.engine.resultCreator = {
    ...creator,
    create: async (payload) => {
      const receipts = await creator.create(payload);
      created.push(...receipts);
      return receipts;
    },
  };
  /** Settle `choiceId` on `runId` with `picks`, as the Journal's `chooseAward` does. */
  const choose = (runId, picks, { choiceId = 'choice', requestId = 'request-pick' } = {}) => {
    const run = economy.run(runId);
    return gatheringAwardChoiceSettler(world.engine, run).settle({
      actor: world.actor,
      runId,
      expectedRevision: run.runRevision,
      requestId,
      executionGrant: { token: requestId },
      choiceId,
      picks,
    });
  };
  return { ...economy, created, choose };
}

/** One attempt from start to its terminal commit, with the run it left. */
export async function gather(economy) {
  const started = await economy.start();
  if (!started?.runId) return { started, run: null };
  const response = await economy.execute(started);
  return { started, response, run: economy.run(started.runId) };
}
