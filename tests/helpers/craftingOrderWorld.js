/**
 * A two-client crafting world for the run's stage order (#3906): a player's client and the active
 * GM's client, each with its own command service, engine and stored stage orders, joined by a
 * socket that carries each request to the GM's client and each reply back. The actor's flags are
 * the replication both clients read. Every award resolves on the GM's client, as in Foundry.
 */
import { Fabricate } from '../../src/bootstrap/Fabricate.js';
import { createJournalCommandsForFabricate } from '../../src/bootstrap/journalOperations.js';
import { Recipe } from '../../src/models/Recipe.js';
import { CraftingEngine } from '../../src/systems/CraftingEngine.js';
import { CraftingRunManager } from '../../src/systems/CraftingRunManager.js';
import { JOURNAL_RUN_SOCKET_KIND } from '../../src/systems/journalRunCommands.js';
import { ResolutionModeService } from '../../src/systems/ResolutionModeService.js';

import { replicatedAuthorityFixture } from './replicatedJournalAuthority.js';
import { FakeActor } from './run-manager-fakes.js';

export const GM = { id: 'gm', isGM: true };
export const PLAYER = { id: 'player', isGM: false };
export const OTHER = { id: 'other', isGM: false };
export const STAGES = ['r-a', 'r-b', 'r-c'];
export const SAVED_GLOBALS = ['game', 'foundry', 'fromUuid', 'fromUuidSync', 'Roll'];

/** One stage of the recipe, bare of inputs, its results `ids`, waiting a day when `timed`. */
function stage(id, ids, timed) {
  return {
    id,
    name: id,
    ingredientSets: [{ id: 'set', name: 'Bare', ingredientGroups: [] }],
    resultGroups: [
      {
        id: `rg-${id}`,
        results: ids.map((result) => ({ id: result, componentId: `c-${result}` })),
      },
    ],
    toolIds: [],
    timeRequirement: timed ? { days: 1 } : null,
  };
}

/** A d20 that always rolls `total`. */
function fixedRoll(total) {
  return class Roll {
    total = null;
    dice = [];
    terms = [];

    constructor(formula) {
      this.formula = formula;
    }

    async evaluate() {
      this.total = total;
      this.dice = [{ faces: 20, number: 1, total, results: [{ result: total, active: true }] }];
      this.terms = this.dice;
      return this;
    }

    toJSON() {
      return { formula: this.formula, total: this.total };
    }

    async toMessage() {}

    static fromData(data) {
      return Object.assign(new Roll(data.formula), { total: data.total });
    }
  };
}

/**
 * The world. `orders` is each user's stored stage order for the recipe (`null` for none, `[]` after
 * "Use GM's order"); `roll` is the check total, and a budget of two stages awards the first two of
 * three. `timed` gives the stage a one-day wait, so it is begun and then matured by the clock;
 * `lead` puts a timed one-result stage before it, so the ordered stage waits to be begun.
 */
export function orderWorld({
  orders = {},
  roll = 2,
  timed = false,
  reorder = true,
  lead = false,
} = {}) {
  let seq = 0;
  const actor = new FakeActor('Crafter', { ownerIds: [PLAYER.id, OTHER.id] });
  const actors = Object.assign([actor], { get: (id) => (id === actor.id ? actor : null) });
  const users = new Map([GM, PLAYER, OTHER].map((entry) => [entry.id, entry]));
  const system = {
    id: 'system',
    name: 'Smithing',
    resolutionMode: 'progressive',
    features: { multiStepRecipes: true, craftingChecks: true },
    requirements: {},
    components: [...STAGES, 'r-lead'].map((id) => ({ id: `c-${id}`, name: id, difficulty: 1 })),
    craftingCheck: { progressive: { rollFormula: '1d20', awardMode: 'equal' } },
  };
  const systems = { getSystem: (id) => (id === system.id ? system : null) };
  const visibility = {
    applyRecipeItemUseOnCraft: async () => {},
    learnRecipeOnCraft: async () => {},
    guardCraftStart: () => ({ craftable: true }),
    evaluateRecipeAccess: () => ({ visible: true }),
  };
  const stored = structuredClone(orders);
  const readOrder = (userId) => (Array.isArray(stored[userId]) ? stored[userId] : null);
  Object.assign(globalThis, {
    foundry: { utils: { randomID: () => `rid-${(seq += 1)}` } },
    game: {
      user: GM,
      users: { activeGM: GM, get: (id) => users.get(id) ?? null },
      socket: {
        emit: (_event, message) => {
          if (message.kind === JOURNAL_RUN_SOCKET_KIND.REQUEST) queue.sender = game.user;
          setImmediate(() => deliver(message));
        },
      },
      time: { worldTime: 1000 },
      actors,
      fabricate: {
        getCraftingSystemManager: () => systems,
        getRecipeVisibilityService: () => visibility,
      },
    },
    fromUuid: async (uuid) => (uuid === actor.uuid ? actor : null),
    fromUuidSync: (uuid) => (uuid === actor.uuid ? actor : null),
    Roll: fixedRoll(roll),
  });
  const recipe = Recipe.fromJSON({
    id: 'recipe',
    name: 'Blade',
    craftingSystemId: system.id,
    allowPlayerResultReorder: reorder,
    steps: [
      ...(lead ? [stage('stage-lead', ['r-lead'], true)] : []),
      stage('stage-0', STAGES, timed),
    ],
  });
  const recipeManager = {
    getRecipe: (id) => (id === recipe.id ? recipe : null),
    canCraft: () => ({ canCraft: true }),
    getToolsForSet: () => [],
  };
  const queue = [];
  const deliveries = { requests: [], awards: [], received: [] };
  const clients = {};

  /** One client: its own engine, run reader, command service and stored orders. */
  function client(user) {
    const manager = new CraftingRunManager();
    // The resolving client's stored order, as `composeServices` wires `getPlayerResultOrder`.
    const resolution = new ResolutionModeService(systems, {
      getPlayerResultOrder: () => readOrder(user.id),
    });
    const resolve = resolution.resolveResultGroups.bind(resolution);
    resolution.resolveResultGroups = (request) => {
      const resolved = resolve(request);
      if (resolved?.meta?.awardedResultIds) {
        deliveries.awards.push({ by: user.id, ids: [...resolved.meta.awardedResultIds] });
      }
      return resolved;
    };
    const engine = new CraftingEngine(recipeManager, manager, resolution);
    for (const method of ['startVersionedRun', 'executeVersionedStage', 'beginVersionedStage']) {
      const original = engine[method].bind(engine);
      engine[method] = (args) => {
        deliveries.received.push([method, args.resultOrder]);
        return original(args);
      };
    }
    engine._createResultItems = async () => ({ items: [], resolutionMeta: {} });
    const fabricate = Object.assign(Object.create(Fabricate.prototype), {
      ready: true,
      craftingEngine: engine,
      craftingRunManager: manager,
      craftingSystemManager: systems,
      recipeManager,
      resolutionModeService: resolution,
      _readPlayerResultOrder: () => readOrder(game.user.id),
    });
    const authority =
      user === GM
        ? replicatedAuthorityFixture({ electedGM: () => GM }).authority
        : { availability: () => ({ available: true, reason: null }) };
    fabricate.journalRunCommands = createJournalCommandsForFabricate(fabricate, authority);
    return fabricate;
  }

  /** Deliver one socket message on its recipient's client, as that client's user. */
  async function deliver(message) {
    if (message.kind === JOURNAL_RUN_SOCKET_KIND.REQUEST) {
      deliveries.requests.push(structuredClone(message));
      const sender = queue.sender;
      game.user = GM;
      await clients.gm.journalRunCommands.handleSocketMessage(message, sender.id);
      return;
    }
    if (message.kind !== JOURNAL_RUN_SOCKET_KIND.REPLY) return;
    game.user = users.get(message.recipientId);
    clients[message.recipientId].journalRunCommands.handleSocketMessage(message, GM.id);
  }

  clients.gm = client(GM);
  clients.player = client(PLAYER);
  clients.other = client(OTHER);

  /** Run `act(fabricate)` on `user`'s client, as that user. */
  const as = async (user, act) => {
    game.user = user;
    try {
      return await act(clients[user.id]);
    } finally {
      game.user = GM;
    }
  };
  const read = () => {
    const manager = new CraftingRunManager();
    return manager.getActiveRuns(actor)[0] ?? manager.getRunHistory(actor)[0] ?? null;
  };
  /** A Journal-shaped command on `user`'s client, as the Journal store sends it. */
  const command = (user, action, payload = {}) =>
    as(user, (fabricate) => {
      const run = read();
      return fabricate.executeJournalRunCommand(
        {
          actorUuid: actor.uuid,
          runType: 'crafting',
          runId: run.id,
          expectedRevision: run.runRevision,
          action,
          payload: { sourceActorUuids: [actor.uuid], ...payload },
        },
        { interactive: false }
      );
    });
  return {
    actor,
    recipe,
    system,
    clients,
    deliveries,
    stored,
    read,
    as,
    command,
    /** The ids the last award on the GM's client gave. */
    lastAward: () => deliveries.awards.at(-1)?.ids ?? null,
    /** The craft button's one call on `user`'s client: start, then the stage. */
    craft: (user = PLAYER) =>
      as(user, (fabricate) =>
        fabricate.craft(actor, recipe.id, {
          componentSourceActors: [actor],
          ingredientSetId: 'set',
        })
      ),
  };
}
