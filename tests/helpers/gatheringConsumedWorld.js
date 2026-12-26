/**
 * A versioned gathering world whose task consumes items: `economyWorld` with Consumed
 * Requirements on its task, actors whose items live in an embedded collection that answers `get`
 * and persists writes to `_source`, and a recipe matcher reading each item's component, tags and
 * essences from its flags. `start` sends Component Sources as the start command does.
 */
import { SETTING_KEYS } from '../../src/config/settings.js';
import { createGatheringToolAvailability } from '../../src/gatheringToolRuntime.js';
import { resolveTaskTools } from '../../src/systems/gatheringTaskTools.js';

import { BLIND_ENVIRONMENT_ID, BLIND_SYSTEM_ID, blindActor } from './gathering-blind-runs.js';
import { playerViewer } from './gatheringAttemptHarness.js';
import { economyWorld, TASK_ID } from './gatheringEconomyWorld.js';

export const BAIT = Object.freeze({ type: 'component', componentId: 'comp-bait' });
export const WORM = Object.freeze({ type: 'component', componentId: 'comp-worm' });

/** Gives `actor` an embedded collection, so a consumed Item can be found gone. */
function liveItems(actor) {
  const docs = [];
  actor.items = Object.assign(docs, { get: (id) => docs.find((doc) => doc.id === id) });
  return actor;
}

/** One embedded Item of `actor`: `fabricate` flags name its component, tags and essences. */
export function holdItem(actor, { id, quantity = 1, componentId = null, tags, essences, toolId }) {
  const fabricate = {
    componentId,
    ...(tags && { tags }),
    ...(essences && { essences }),
    ...(toolId && { toolId }),
  };
  const item = {
    id,
    uuid: `${actor.uuid}.Item.${id}`,
    name: id,
    img: null,
    parent: actor,
    flags: { fabricate },
    system: { quantity },
    _source: { system: { quantity } },
    async update(payload) {
      this._source.system.quantity = payload['system.quantity'];
      this.system.quantity = payload['system.quantity'];
      return this;
    },
    async delete() {
      actor.items.splice(actor.items.indexOf(this), 1);
      return this;
    },
  };
  actor.items.push(item);
  return item;
}

/** A companion the player owns, whose items may pay. */
export function companion(id = 'companion') {
  return liveItems(blindActor({ id, uuid: `Actor.${id}` }));
}

const fabricateOf = (item) => item?.flags?.fabricate ?? {};

/** The matcher crafting's recipe manager answers, over the flags `holdItem` writes. */
const recipeManager = {
  ingredientMatchesItem(recipe, ingredient, item) {
    const { match } = ingredient;
    const held = fabricateOf(item);
    if (match?.type === 'component') return held.componentId === match.componentId;
    if (match?.type !== 'tags') return false;
    const tags = held.tags ?? [];
    return match.tagMatch === 'all'
      ? match.tags.every((tag) => tags.includes(tag))
      : match.tags.some((tag) => tags.includes(tag));
  },
  _buildEssenceOptionResolver: () => (item) => fabricateOf(item).essences ?? {},
  toolMatchesItem: (_recipe, tool, item) => fabricateOf(item).toolId === tool?.id,
  toolMatchesItemByIdentity: (_recipe, tool, item) => fabricateOf(item).toolId === tool?.id,
};

/**
 * Runs `world`'s Tools through the real resolver, availability and matcher: `library` holds the
 * Tools, and an item matches the Tool its `toolId` flag names.
 */
export function withRealTools(world, { library, toolIds = [], toolAlternatives = [] }) {
  const tools = new Map(library.map((tool) => [tool.id, tool]));
  const { engine } = world.world;
  engine._resolveTaskTools = ({ task }) =>
    resolveTaskTools({
      environment: { __libraryTools: tools },
      task: { ...task, toolIds, toolAlternatives },
    });
  engine.toolAvailability = createGatheringToolAvailability({
    craftingSystemManager: engine.systemManager,
  });
  return world;
}

/**
 * @param {object[]} options.requirements The task's `consumedRequirements`.
 * @param {object[]} [options.items] The gatherer's items, as `holdItem` takes them.
 * @param {object[]} [options.tools] Library Tools the task requires, each matched to an item.
 */
/** A Tool as the library stores it, without the held item the helper gives the actor. */
const withoutItem = (tool) =>
  Object.fromEntries(Object.entries(tool).filter(([key]) => key !== 'item'));

export function consumedWorld({ requirements, items = [], tools = [], ...options } = {}) {
  const economy = economyWorld(options);
  const { world } = economy;
  liveItems(world.actor);
  for (const spec of items) holdItem(world.actor, spec);
  const config = structuredClone(world.settings.get(SETTING_KEYS.GATHERING_CONFIG));
  const [task] = config.systems[BLIND_SYSTEM_ID].tasks;
  task.consumedRequirements = requirements;
  task.toolIds = tools.map((tool) => tool.id);
  if (tools.length > 0) config.systems[BLIND_SYSTEM_ID].tools = tools.map(withoutItem);
  world.settings.set(SETTING_KEYS.GATHERING_CONFIG, config);
  world.systems[0].components.push(
    { id: 'comp-bait', name: 'Bait' },
    { id: 'comp-worm', name: 'Worm' }
  );
  world.systems[0].essenceDefinitions = [{ id: 'water', name: 'Water' }];
  world.engine.systemManager = { recipeManager };
  // A key and its values, so a label is read without English copy.
  world.engine.localize = (key, data) => (data ? `${key}(${Object.values(data).join(',')})` : key);
  const toolItems = tools.map(({ item }) => item).filter(Boolean);
  world.engine.toolAvailability = {
    check: () => ({ available: true, missing: [], failedRequirements: [], items: toolItems }),
  };
  const start = ({ sources = null, token = 'start', actor = world.actor } = {}) =>
    world.engine.startVersionedRun({
      viewer: playerViewer,
      actor,
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: options.selectionMode === 'blind' ? null : TASK_ID,
      componentSourceActors: sources,
      executionGrant: { token },
      requestId: `request-${token}`,
    });
  const quantity = (item) => (item.parent.items.includes(item) ? item._source.system.quantity : 0);
  const history = () => world.runManager.getRunHistory(world.actor);
  return { ...economy, start, quantity, history, task: () => task };
}
