/**
 * One crafting world for group checks, driven through the real Journal command service: the
 * composed crafting operations over a real `CraftingEngine` and `CraftingRunManager`, a starter and
 * three other characters with stacks of ore, one Gathering Party, and users who own them. Every
 * command is handled on the GM's client as sent by the named user; a checked command is prepared
 * and then settled on its defaults, as a non-interactive caller settles it. A roll totals the middle
 * face of its d20 plus the roller's `skill`.
 */
import { after } from 'node:test';

import { createJournalCommandsForFabricate } from '../../src/bootstrap/journalOperations.js';
import { Recipe } from '../../src/models/Recipe.js';
import { CraftingEngine } from '../../src/systems/CraftingEngine.js';
import { CraftingRunManager } from '../../src/systems/CraftingRunManager.js';
import { normalizeGroupSettings } from '../../src/systems/groupCheck/groupSettings.js';
import { setJournalWriteProgressSink } from '../../src/systems/journalEffectSequence.js';
import { createJournalExecutionReconstructor } from '../../src/systems/journalExecutionReconstructor.js';
import { ResolutionModeService } from '../../src/systems/ResolutionModeService.js';
import { installCountDice } from '../helpers/countEngineDice.js';
import { installFlagUpdate } from '../helpers/iterativeCommandWorld.js';
import { replicatedAuthorityFixture } from '../helpers/replicatedJournalAuthority.js';
import { FakeActor } from '../helpers/run-manager-fakes.js';
import { installTermBearingRoll } from '../helpers/termBearingRoll.js';

export const USERS = Object.freeze({
  gm: Object.freeze({ id: 'gm', isGM: true }),
  p1: Object.freeze({ id: 'p1', isGM: false }),
  p2: Object.freeze({ id: 'p2', isGM: false }),
  p3: Object.freeze({ id: 'p3', isGM: false }),
});

/** The Tool a `station` world's recipe needs; only a station supplies it. */
const ANVIL = Object.freeze({ id: 'anvil', name: 'Anvil' });

/** The `presentTools` of the anvil station. */
export const ANVIL_STATION = Object.freeze({ systemId: 'forge', toolIds: ['anvil'] });

/** One stack of a component on `actor`; its writes land as Foundry's do. */
class Stack {
  constructor(actor, id, componentId, quantity) {
    this.id = id;
    this.uuid = `${actor.uuid}.Item.${id}`;
    this.name = componentId;
    this.img = 'icons/svg/item-bag.svg';
    this.componentId = componentId;
    this.parent = actor;
    this.documentName = 'Item';
    this.system = { quantity };
    this.flags = {};
  }

  getFlag(namespace, key) {
    return this.flags?.[namespace]?.[key];
  }

  async setFlag(namespace, key, value) {
    this.flags[namespace] ??= {};
    this.flags[namespace][key] = structuredClone(value);
    return this;
  }

  async delete() {
    this.parent.items = this.parent.items.filter((entry) => entry !== this);
    return this;
  }

  async update(patch) {
    this.parent.itemWrites.push([this.id, patch]);
    if ('system.quantity' in patch) this.system.quantity = patch['system.quantity'];
    return this;
  }

  toObject() {
    return { name: this.name, img: this.img, type: 'loot', system: { ...this.system } };
  }
}

/** A world character owned by `owner`, holding `ore` ore in one stack and rolling `skill`. */
function character(name, owner, { ore = 0, skill = 0 } = {}) {
  const actor = new FakeActor(name, { ownerIds: [owner] });
  Object.assign(actor, { documentName: 'Actor', hasPlayerOwner: true, skill, itemWrites: [] });
  actor.items = ore > 0 ? [new Stack(actor, `${actor.id}-ore`, 'ore', ore)] : [];
  actor.created = [];
  actor.createEmbeddedDocuments = async (_type, data) => {
    const made = data.map((entry, index) => {
      const id = `${actor.id}-made-${actor.created.length}-${index}`;
      const componentId = entry.flags?.fabricate?.componentId ?? entry.name;
      const item = new Stack(actor, id, componentId, entry.system?.quantity ?? 1);
      item.flags = structuredClone(entry.flags ?? {});
      return item;
    });
    actor.created.push(...structuredClone(data));
    actor.items.push(...made);
    return made;
  };
  actor.getRollData = () => ({ skill: actor.skill });
  installFlagUpdate(actor);
  return actor;
}

/** The crafting check of `mode`: a d20 plus skill against 14 unless `check` says otherwise. */
function craftingCheck(mode, check, consumeOnFail, group) {
  const slot = { simple: 'simple', progressive: 'progressive' }[mode] ?? 'routed';
  const base = { rollFormula: '1d20 + @skill', dc: 14, thresholdMode: 'meet', ...check };
  return {
    enabled: true,
    [slot]: base,
    consumption: { consumeIngredientsOnFail: consumeOnFail },
    group: normalizeGroupSettings({ level: 'optional', ...group }),
  };
}

/** The forge recipe: two ore for one blade in each of `groups`, waiting `time` when it is given. */
function forgeRecipe(time, groups) {
  return new Recipe({
    id: 'blade',
    name: 'Blade',
    craftingSystemId: 'forge',
    enabled: true,
    ingredientSets: [
      {
        id: 'set',
        name: 'Ore',
        ingredientGroups: [
          {
            id: 'ore',
            options: [{ quantity: 2, match: { type: 'component', componentId: 'ore' } }],
          },
        ],
      },
    ],
    resultGroups: groups.map((name, index) => ({
      id: `made-${index}`,
      name,
      results: [{ id: `r-${index}`, componentId: 'blade', quantity: 1 }],
    })),
    ...(time && { timeRequirement: time }),
  });
}

function installGlobals(world) {
  const users = new Map(Object.values(USERS).map((user) => [user.id, user]));
  let ids = 0;
  const byUuid = (uuid) => world.actors.find((actor) => actor.uuid === uuid) ?? null;
  const sources = {
    'Item.source-blade': {
      uuid: 'Item.source-blade',
      toObject: () => ({ name: 'blade', type: 'loot', system: {} }),
    },
    'Item.source-ore': {
      uuid: 'Item.source-ore',
      toObject: () => ({ name: 'ore', type: 'loot', system: {} }),
    },
  };
  Object.assign(globalThis, {
    game: {
      user: USERS.gm,
      users: { activeGM: USERS.gm, get: (id) => users.get(id) ?? null },
      socket: { emit: () => {} },
      settings: { get: () => undefined },
      i18n: { localize: (key) => key, format: (key) => key },
      time: world.clock,
      actors: world.actors,
      fabricate: {
        getCraftingSystemManager: () => world.systems,
        getRecipeVisibilityService: () => world.visibility,
        getCraftingRunManager: () => world.manager,
      },
    },
    foundry: {
      utils: {
        randomID: () => `rid${String(++ids).padStart(4, '0')}`,
        getProperty: (object, path) =>
          String(path)
            .split('.')
            .reduce((value, key) => value?.[key], object),
        setProperty: (object, path, value) => {
          const keys = String(path).split('.');
          let cursor = object;
          for (const key of keys.slice(0, -1)) cursor = cursor[key] ??= {};
          cursor[keys.at(-1)] = value;
          return true;
        },
        deepClone: (value) => structuredClone(value),
      },
    },
    Hooks: { callAll: () => true, call: () => true },
    ui: { notifications: { info() {}, warn() {}, error() {} } },
    fromUuid: async (uuid) => byUuid(uuid) ?? sources[uuid] ?? null,
    fromUuidSync: (uuid) => byUuid(uuid),
    ChatMessage: { create: async (data) => data, getSpeaker: () => ({ alias: 'Smith' }) },
  });
}

/**
 * The world. `mode` is the resolution mode, `check` the check slot's fields, `group` the stored
 * group settings and `time` the recipe's wait. The starter holds `ore` ore; Ana and Ben belong to
 * the starter's party, and Cal is a world character outside it. `groups` names the result groups,
 * which a routed check routes to by name, and `countFaces` installs count dice rolling those faces.
 * `station` makes the recipe need an anvil that only a Tool station's `presentTools` supplies.
 */
export function groupCraftWorld({
  mode = 'simple',
  check = {},
  group = {},
  time = null,
  ore = 5,
  consumeOnFail = true,
  refundOnPlayerCancel = true,
  skills = {},
  groups = ['Blade'],
  countFaces = null,
  station = false,
} = {}) {
  const dice = countFaces ? installCountDice({ faces: countFaces }) : installTermBearingRoll();
  const world = {
    clock: { worldTime: 1000 },
    requests: 0,
    replies: [],
    starter: character('Smith', USERS.p1.id, { ore, skill: skills.starter ?? 0 }),
    ana: character('Ana', USERS.p2.id, { skill: skills.ana ?? 0 }),
    ben: character('Ben', USERS.p2.id, { skill: skills.ben ?? 0 }),
    cal: character('Cal', USERS.p3.id, { skill: skills.cal ?? 0 }),
  };
  world.actors = [world.starter, world.ana, world.ben, world.cal];
  world.party = {
    id: 'party',
    enabled: true,
    memberActorUuids: [world.starter.uuid, world.ana.uuid, world.ben.uuid],
  };
  world.system = {
    id: 'forge',
    name: 'Forge',
    resolutionMode: mode === 'relative' || mode === 'fixed' ? 'routedByCheck' : mode,
    features: { craftingChecks: true, refundOnPlayerCancel },
    requirements: { time: { enabled: true } },
    craftingCheck: craftingCheck(mode, check, consumeOnFail, group),
    components: ['ore', 'blade'].map((id) => ({
      id,
      name: id,
      registeredItemUuid: `Item.source-${id}`,
    })),
  };
  world.systems = { getSystem: (id) => (id === 'forge' ? world.system : null) };
  world.recipeManager = {
    getRecipe: (id) => (id === world.recipe.id ? world.recipe : null),
    canCraft: () => ({ canCraft: true, missing: { ingredients: [], essences: [], tools: [] } }),
    getToolsForSet: () => (station ? [ANVIL] : []),
    resolveToolStates: (_recipe, tools, _actors, options = {}) =>
      tools.map(() => ({
        available: options.presentTools?.toolIds?.includes(ANVIL.id) === true,
        virtual: true,
      })),
    ingredientMatchesItem: (_recipe, ingredient, item) =>
      item?.componentId === ingredient?.match?.componentId,
  };
  world.visibility = {
    guardCraftStart: () => ({ craftable: true }),
    evaluateRecipeAccess: () => ({ visible: true }),
    getVisibleRecipes: () => [{ recipe: world.recipe }],
    applyRecipeItemUseOnCraft: async () => {},
    learnRecipeOnCraft: async () => {},
  };
  world.manager = new CraftingRunManager();
  installGlobals(world);
  world.recipe = forgeRecipe(time, groups);
  world.modes = new ResolutionModeService(world.systems);
  world.engine = new CraftingEngine(
    world.recipeManager,
    world.manager,
    world.modes,
    null,
    null,
    null,
    {
      getCraftingSystem: (id) => world.systems.getSystem(id),
      resolveItemUuid: (uuid) => globalThis.fromUuid(uuid),
    }
  );
  world.fabricate = {
    craftingEngine: world.engine,
    craftingRunManager: world.manager,
    recipeManager: world.recipeManager,
    craftingSystemManager: world.systems,
    recipeVisibilityService: world.visibility,
    getRecipeVisibilityService: () => world.visibility,
    gatheringPartyStore: { list: () => [world.party] },
  };
  world.ledger = replicatedAuthorityFixture({
    reconstructExecutions: createJournalExecutionReconstructor({
      getCraftingRunManager: () => world.manager,
      getGatheringRunManager: () => ({
        reconstructVersionedExecutions: async () => ({ success: true }),
      }),
    }),
  });
  world.authority = world.ledger.authority;
  world.service = createJournalCommandsForFabricate(world.fabricate, world.authority);
  after(() => {
    setJournalWriteProgressSink(null);
    dice.restore();
  });
  return Object.assign(world, worldCommands(world));
}

function worldCommands(world) {
  const hostRun = (runId = world.runId) => {
    world.manager.invalidateCache(world.starter.id);
    return world.manager.getRun(world.starter, runId);
  };

  /** One request handled on the GM's client as sent by `user`, its check settled on defaults. */
  async function send(user, request) {
    const base = { sessionId: 'session', runType: 'crafting', ...request };
    const first = await world.service.handleRequest(
      { ...base, requestId: `req-${++world.requests}` },
      user.id
    );
    world.replies.push(first);
    if (!first?.checkRequired) return first;
    const payload = { ...base.payload, prepareToken: first.prepareToken, rollDecision: {} };
    const settled = await world.service.handleRequest(
      { ...base, payload, requestId: `req-${++world.requests}` },
      user.id
    );
    world.replies.push(settled);
    return settled;
  }

  /** A command on the host run, sent by `user`. */
  const onHost = (user, action, payload = {}) =>
    send(user, {
      actorUuid: world.starter.uuid,
      runId: world.runId,
      expectedRevision: hostRun()?.runRevision ?? 0,
      action,
      payload: { host: { actorUuid: world.starter.uuid }, ...payload },
    });

  return {
    send,
    hostRun,
    record: () => hostRun()?.groupCheck ?? null,
    /** A group `start` by the starter's owner; `payload` joins the start payload. */
    async start(groupRequest = {}, { user = USERS.p1, payload = {} } = {}) {
      const reply = await send(user, {
        actorUuid: world.starter.uuid,
        runId: '',
        expectedRevision: 0,
        action: 'start',
        payload: {
          recipeId: world.recipe.id,
          sourceActorUuids: [world.starter.uuid],
          selectionPlan: { selectedIngredientSetId: 'set' },
          ...(groupRequest !== null && { group: groupRequest }),
          ...payload,
        },
      });
      if (reply?.runId) world.runId = reply.runId;
      return reply;
    },
    /** A `contribute` by `actor` under `key`, sent by `user`. */
    contribute: (actor, key, user) =>
      send(user, {
        actorUuid: actor.uuid,
        runId: world.runId,
        expectedRevision: 0,
        action: 'contribute',
        payload: { host: { actorUuid: world.starter.uuid }, contributionKey: key },
      }),
    decline: (actor, user) =>
      send(user, {
        actorUuid: actor.uuid,
        runId: world.runId,
        expectedRevision: 0,
        action: 'decline',
        payload: { host: { actorUuid: world.starter.uuid } },
      }),
    onHost,
    finish: (user = USERS.p1) => onHost(user, 'finish'),
    cancel: (user = USERS.p1) => onHost(user, 'cancel', { sourceActorUuids: [world.starter.uuid] }),
    /** The quantity of ore each stack on `actor` holds, by item id. */
    ore: (actor = world.starter) =>
      Object.fromEntries(
        actor.items
          .filter((item) => item.componentId === 'ore')
          .map((item) => [item.id, item.system.quantity])
      ),
    blades: (actor = world.starter) =>
      actor.items.filter((item) => item.componentId === 'blade' || item.name === 'blade').length,
    /** A GM reconciles the claim a cut-off command left, as the recovery screen does. */
    async reconcile() {
      const held = Object.values(world.ledger.state().requests ?? {}).find(
        (entry) => entry.claimId
      );
      return world.service.reconcileJournalRunAuthority({
        claimId: held?.claimId,
        disposition: 'reconciled',
      });
    },
    historyRun() {
      world.manager.invalidateCache(world.starter.id);
      return world.manager.getRunHistory(world.starter).find((run) => run.id === world.runId);
    },
  };
}
