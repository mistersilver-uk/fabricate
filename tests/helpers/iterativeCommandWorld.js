/**
 * One iterative crafting world driven through the real Journal command service: the composed
 * crafting operations over a real `CraftingEngine` with a scripted `rollDie`, a real
 * `CraftingRunManager`, and a `FakeActor` holding ore. `take()` sends one `takeAction` command.
 * `stocks`, `purse`, `currencyUnits`, `vetoWrites` and `beforePlan` seat Action Material tests;
 * `supply`, `setSupply`, `beforePersist`, `secondRun` and `adjust` seat Session Supply tests, and
 * `rest`, `setWorldTime`, `settle` and `sendAs` seat Post-goal Rest tests; `described`,
 * `afterDescribe` and `editTerms` seat Action Difficulty and check-off tests; `port` and
 * `overridePort` seat a spy or stand-in on one engine-port method.
 */
import assert from 'node:assert/strict';
import { after } from 'node:test';
import { isDeepStrictEqual } from 'node:util';

import { createJournalCommandsForFabricate } from '../../src/bootstrap/journalOperations.js';
import { Recipe } from '../../src/models/Recipe.js';
import { Tool } from '../../src/models/Tool.js';
import { ActorPropertyCoinSpender } from '../../src/systems/CoinSpenders.js';
import { CraftingEngine } from '../../src/systems/CraftingEngine.js';
import { CraftingRunManager } from '../../src/systems/CraftingRunManager.js';
import { describeIterativeAttemptCheck } from '../../src/systems/iterative/iterativeAttemptCheck.js';
import { readSupplyPolicy } from '../../src/systems/iterative/sessionSupply.js';
import { iterativeEnginePort } from '../../src/systems/iterativeEnginePort.js';
import { setJournalWriteProgressSink } from '../../src/systems/journalEffectSequence.js';
import { ITERATIVE_LIBRARY_VERSION } from '../../src/systems/normalize/iterativeLibrary.js';
import { ResolutionModeService } from '../../src/systems/ResolutionModeService.js';
import {
  applySessionAdjustments,
  createSessionAdjustAuthority,
} from '../../src/systems/sessionAdjustAuthority.js';

import { rewardableCrafter } from './companionRewardWorld.js';
import { makeWorldCurrencyConfig } from './currency-spend-fixtures.js';
import { mergeHistoryFlag } from './journal-fixtures.js';
import { replicatedAuthorityFixture } from './replicatedJournalAuthority.js';
import { FakeActor } from './run-manager-fakes.js';
import { scriptedRollDie } from './scriptedRollDie.js';

/**
 * `port` with each `overrides[facet][method](real)` answer replacing that method; the stand-in may
 * delegate to `real`. A facet or method the port lacks fails the test, so an override cannot miss.
 */
export function portWith(port, overrides = {}) {
  const named = Object.entries(overrides);
  if (named.length === 0) return port;
  const facets = { ...port };
  for (const [facet, methods] of named) {
    const real = port[facet];
    assert.ok(real, `the port has no ${facet} facet`);
    facets[facet] = Object.freeze({
      ...real,
      ...Object.fromEntries(
        Object.entries(methods).map(([method, stand]) => {
          assert.ok(Object.hasOwn(real, method), `the ${facet} facet has no ${method}`);
          return [method, stand(real[method])];
        })
      ),
    });
  }
  return Object.freeze(facets);
}

const gte = (counterId, value) => ({ source: 'counter', counterId, op: '>=', value });

const plainAction = (id, extra = {}) => ({
  id,
  label: id,
  categories: [],
  usesSession: false,
  availability: { combine: 'all', rules: [] },
  costs: [],
  check: 'none',
  effects: [],
  ...extra,
});

/**
 * `heat` ends a step at 4 and an empty `fuel` fails it. `stoke` burns 1 fuel for 1 heat, `hammer`
 * rolls the routed check for 1 heat on a hit, `idle` changes nothing, `blast` adds 3 heat and
 * `heave` costs 5 fuel.
 */
export function forgeLibrary() {
  return {
    version: ITERATIVE_LIBRARY_VERSION,
    counters: [
      { id: 'heat', label: 'Heat', limit: 'none' },
      { id: 'fuel', label: 'Fuel', limit: 'global', min: 0, max: 10 },
    ],
    actions: [
      {
        id: 'stoke',
        label: 'Stoke',
        categories: [],
        usesSession: true,
        availability: { combine: 'all', rules: [] },
        costs: [{ id: 'burn', counterId: 'fuel', amount: '1', needsEnough: true }],
        check: 'none',
        effects: [
          {
            id: 'warm',
            when: { combine: 'all' },
            target: { kind: 'counter', counterId: 'heat' },
            op: 'add',
            amount: '1',
          },
        ],
      },
      {
        id: 'hammer',
        label: 'Hammer',
        categories: [],
        usesSession: true,
        availability: { combine: 'all', rules: [] },
        costs: [],
        check: 'roll',
        effects: [
          {
            id: 'strike',
            when: { combine: 'all', success: true },
            target: { kind: 'counter', counterId: 'heat' },
            op: 'add',
            amount: '1',
          },
        ],
      },
      plainAction('idle'),
      plainAction('blast', {
        effects: [
          {
            id: 'flare',
            when: { combine: 'all' },
            target: { kind: 'counter', counterId: 'heat' },
            op: 'add',
            amount: '3',
          },
        ],
      }),
      plainAction('heave', {
        costs: [{ id: 'lift', counterId: 'fuel', amount: '5', needsEnough: true }],
      }),
    ],
  };
}

/** An eight-hour Post-goal Rest: begun at the world's time of 1000, it is ready at 29800. */
export const COOLING = Object.freeze({
  time: { years: 0, months: 0, days: 0, hours: 8, minutes: 0 },
  label: 'Cooling',
  description: 'Let the blade cool.',
});
export const COOLING_READY_AT = 1000 + 8 * 3600;

const stepConfig = (extra = {}) => ({
  actions: { mode: 'all', actionIds: [] },
  hiddenCounterIds: [],
  lockedCounterIds: [],
  success: [gte('heat', 4)],
  failure: [{ source: 'counter', counterId: 'fuel', op: '<=', value: 0 }],
  ...extra,
});

const oreSet = (id) => ({
  id,
  name: 'Ore',
  ingredientGroups: [
    {
      id: `${id}-ore`,
      options: [{ quantity: 1, match: { type: 'component', componentId: 'ore' } }],
    },
  ],
});

/**
 * A two-step forge recipe, or a one-step one, each step consuming one ore; `rewards` join Plain and
 * every step rests for `rest`, when given.
 */
export function forgeRecipe({
  steps = 2,
  timeRequirement = null,
  toolIds = [],
  fuel = 6,
  rewards = [],
  rest = null,
} = {}) {
  const stepIterative = () => stepConfig(rest ? { rest: structuredClone(rest) } : {});
  const groups = (prefix) => [
    {
      id: `${prefix}-fine`,
      name: 'Fine',
      producedWhen: [{ end: 'success', rules: [gte('heat', 6)] }],
      results: [{ id: `${prefix}-fine-r`, componentId: 'blade', quantity: 2 }],
    },
    {
      id: `${prefix}-plain`,
      name: 'Plain',
      producedWhen: [{ end: 'success', rules: [] }],
      results: [{ id: `${prefix}-plain-r`, componentId: 'blade', quantity: 1 }, ...rewards],
    },
    {
      id: `${prefix}-slag`,
      name: 'Slag',
      role: 'failure',
      producedWhen: [{ end: 'failure', rules: [] }],
      results: [{ id: `${prefix}-slag-r`, componentId: 'slag', quantity: 1 }],
    },
  ];
  const counters = [
    { counterId: 'heat', start: 0, visible: true },
    { counterId: 'fuel', start: fuel, visible: true },
  ];
  const step = (index) => ({
    id: `forge-${index}`,
    name: `Forge ${index + 1}`,
    ingredientSets: [oreSet(`set-${index}`)],
    resultGroups: index === steps - 1 ? groups(`s${index}`) : groups(`s${index}`).slice(0, 2),
    toolIds,
    timeRequirement,
    iterative: stepIterative(),
  });
  if (steps === 1) {
    const only = step(0);
    return new Recipe({
      id: 'forge-recipe',
      name: 'Forged Blade',
      craftingSystemId: 'forge',
      metadata: { version: '1.0.0' },
      ingredientSets: only.ingredientSets,
      resultGroups: only.resultGroups,
      toolIds,
      timeRequirement,
      iterative: { counters, step: stepIterative() },
    });
  }
  return new Recipe({
    id: 'forge-recipe',
    name: 'Forged Blade',
    craftingSystemId: 'forge',
    metadata: { version: '1.0.0' },
    iterative: { counters },
    steps: Array.from({ length: steps }, (_, index) => step(index)),
  });
}

/** A routed check rolling a fixed `1d20` whose 10 and up is the `hit` tier. */
export const ROUTED_CHECK = Object.freeze({
  rollFormula: '1d20',
  type: 'fixed',
  fixedOutcomes: [
    { id: 'miss', name: 'Miss', success: false, start: 1, end: 9 },
    { id: 'hit', name: 'Hit', success: true, start: 10, end: 20 },
  ],
  checkBreakage: { triggers: [] },
});

/** A relative routed check rolling `1d20` against a default DC of 10, with two difficulty tiers. */
export const RELATIVE_ROUTED_CHECK = Object.freeze({
  rollFormula: '1d20',
  type: 'relative',
  dc: 10,
  thresholdMode: 'meet',
  relativeOutcomes: [
    { id: 'miss', name: 'Miss', success: false, dc: -20 },
    { id: 'hit', name: 'Hit', success: true, dc: 0 },
    { id: 'great', name: 'Great', success: true, dc: 5 },
  ],
  tiers: [
    { id: 'tier-easy', name: 'Easy', dc: 8 },
    { id: 'tier-hard', name: 'Hard', dc: 18 },
  ],
  checkBreakage: { triggers: [] },
});

class OreItem {
  constructor(actor, index, componentId = 'ore', quantity = 1) {
    this.id = `${componentId}-${index}`;
    this.uuid = `${actor.uuid}.Item.${this.id}`;
    this.name = componentId;
    this.img = 'icons/commodities/metal/ingot-iron.webp';
    this.componentId = componentId;
    this.parent = actor;
    this.documentName = 'Item';
    this.system = { quantity };
    this._source = { system: { quantity } };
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
    if ('system.quantity' in patch) {
      this.system.quantity = patch['system.quantity'];
      this._source.system.quantity = patch['system.quantity'];
    }
    return this;
  }

  toObject() {
    return { name: this.name, img: this.img, type: 'loot', system: { ...this.system } };
  }
}

/** A `FakeActor` whose items the engine consumes and awards to; each `stocks` entry is one stack. */
export function forgeActor({ ore = 3, tools = [], stocks = {} } = {}) {
  const actor = new FakeActor('Smith', { ownerIds: ['player'] });
  actor.items = [];
  for (let index = 0; index < ore; index += 1) actor.items.push(new OreItem(actor, index));
  for (const componentId of tools) actor.items.push(new OreItem(actor, 0, componentId));
  for (const [componentId, quantity] of Object.entries(stocks)) {
    if (quantity > 0) actor.items.push(new OreItem(actor, 0, componentId, quantity));
  }
  actor.created = [];
  actor.createEmbeddedDocuments = async (_type, data) => {
    actor.created.push(structuredClone(data));
    const made = data.map((entry, index) => {
      const item = new OreItem(actor, `made-${actor.created.length}-${index}`, 'made');
      Object.assign(item, { name: entry.name, flags: structuredClone(entry.flags ?? {}) });
      item.system = { ...item.system, ...structuredClone(entry.system ?? {}) };
      item._source = { system: structuredClone(item.system) };
      return item;
    });
    actor.items.push(...made);
    return made;
  };
  actor.getRollData = () => ({ skill: 3 });
  return actor;
}

function forgeSystem({ library, routed, toolBreakage, timeEnabled, tools, currency, stocks }) {
  const registered = (id) => ({ id, name: id, registeredItemUuid: `Item.source-${id}` });
  return {
    id: 'forge',
    name: 'Forge',
    resolutionMode: 'iterative',
    features: { chatOutput: true, multiStepRecipes: true, craftingChecks: true },
    requirements: { time: { enabled: timeEnabled }, currency: { enabled: currency } },
    craftingCheck: { routed: structuredClone(routed), consumption: {} },
    components: [
      registered('ore'),
      registered('blade'),
      registered('slag'),
      ...tools.map(registered),
      ...Object.keys(stocks).map(registered),
    ],
    tools: tools.map((componentId) => ({
      id: `tool-${componentId}`,
      componentId,
      name: componentId,
    })),
    ...(toolBreakage && { toolBreakage }),
    iterative: library,
  };
}

function recipeManagerFor(world) {
  const tools = () => world.system.tools.map((tool) => Tool.fromJSON({ ...tool }));
  return {
    getRecipe: (id) =>
      [world.recipe, world.otherRecipe].find((recipe) => recipe?.id === id) ?? null,
    canCraft: () => ({ canCraft: true, missing: { ingredients: [], essences: [], tools: [] } }),
    getToolsForSet: (recipe) => tools().filter((tool) => recipe?.toolIds?.includes(tool.id)),
    toolMatchesItem: (_recipe, tool, item) => item?.componentId === tool?.componentId,
    ingredientMatchesItem: (_recipe, ingredient, item) =>
      item?.componentId === ingredient?.match?.componentId,
  };
}

/** Installs the Foundry edge the engine and command service read, with a counter `randomID`. */
function installGlobals(world, i18n) {
  const gm = { id: 'gm', isGM: true };
  const users = new Map([
    ['gm', gm],
    ['player', { id: 'player', isGM: false }],
    ['observer', { id: 'observer', isGM: false }],
  ]);
  let ids = 0;
  const sources = new Map(
    world.system.components.map((component) => [
      component.registeredItemUuid,
      {
        uuid: component.registeredItemUuid,
        documentName: 'Item',
        name: component.id,
        img: 'icons/svg/item-bag.svg',
        toObject: () => ({ name: component.id, type: 'loot', system: { quantity: 1 } }),
      },
    ])
  );
  const game = {
    user: gm,
    users: { activeGM: gm, get: (id) => users.get(id) ?? null },
    socket: { emit: () => {} },
    settings: { get: () => undefined },
    i18n: i18n ?? { localize: (key) => key, format: (key) => key },
    time: { worldTime: 1000 },
    actors: [world.actor],
    fabricate: {
      getCraftingSystemManager: () => world.systems,
      getResolutionModeService: () => world.modes,
      getRecipeVisibilityService: () => world.visibility,
      getCraftingRunManager: () => world.manager,
      getCurrencyConfigStore: () => world.currencyConfigStore,
    },
  };
  const utils = {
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
  };
  Object.assign(globalThis, {
    game,
    foundry: { utils },
    Hooks: { callAll: () => true, call: () => true },
    ui: { notifications: { info() {}, warn() {}, error() {} } },
    fromUuid: async (uuid) =>
      uuid === world.actor.uuid ? world.actor : (sources.get(uuid) ?? null),
    fromUuidSync: (uuid) =>
      uuid === world.actor.uuid ? world.actor : (world.resolvable.get(uuid) ?? null),
    ChatMessage: {
      create: async (data) => {
        world.messages.push(data);
        return data;
      },
      getSpeaker: () => ({ alias: 'Smith' }),
    },
  });
}

/** The roll a routed check evaluates, totalling `world.nextTotal` each time it is rolled. */
function installRoll(world) {
  class Roll {
    total = null;
    dice = [];
    terms = [];

    constructor(formula, data) {
      this.formula = formula;
      this.data = data;
    }

    async evaluate() {
      const total = world.nextTotal;
      this.total = total;
      this.dice = [{ faces: 20, number: 1, total, results: [{ result: total, active: true }] }];
      this.terms = this.dice;
      return this;
    }

    toJSON() {
      return { class: 'Roll', formula: this.formula, total: this.total, terms: [] };
    }

    static fromData(data) {
      return Object.assign(new Roll(data.formula), { total: data.total, dice: [] });
    }

    async toMessage(data, options) {
      world.messages.push({ ...data, rolls: [this], rollOptions: options });
      return data;
    }
  }
  Object.assign(globalThis, { Roll });
}

/**
 * Builds the world. `rolls` scripts the edge die every start formula and effect draws; a checked
 * action's routed check totals `world.nextTotal`. `currency` enables currency, credited and spent
 * through the real `actorProperty` writer on the actor's `system.currency` (`purse`, else 1 gp).
 * `i18n` replaces the identity `game.i18n`.
 */
export function iterativeCommandWorld({
  steps = 2,
  timeRequirement = null,
  timeEnabled = true,
  library = forgeLibrary(),
  routed = ROUTED_CHECK,
  recipe = null,
  ore = 3,
  tools = [],
  toolBreakage = null,
  fuel = 6,
  rolls = [],
  currency = false,
  stocks = {},
  purse = null,
  currencyUnits = null,
  rest = null,
  i18n,
} = {}) {
  const toolIds = tools.map((componentId) => `tool-${componentId}`);
  const system = forgeSystem({
    library,
    routed,
    toolBreakage,
    timeEnabled,
    tools,
    currency,
    stocks,
  });
  let units = currencyUnits;
  const world = {
    system,
    systems: { getSystem: (id) => (id === system.id ? system : null) },
    actor: forgeActor({ ore, tools, stocks }),
    resolvable: new Map(),
    recipe: recipe ?? forgeRecipe({ steps, timeRequirement, toolIds, fuel, rest }),
    messages: [],
    nextTotal: 15,
    die: scriptedRollDie(rolls, { fill: 1 }),
    recipeUses: 0,
    currencyConfigStore: { get: () => makeWorldCurrencyConfig(units ? { units } : {}) },
    setCurrencyUnits: (next) => {
      units = next;
    },
  };
  if (currency) rewardableCrafter(world.actor);
  if (currency && purse) world.actor._source.system.currency = { ...purse };
  installFlagUpdate(world.actor);
  world.modes = new ResolutionModeService(world.systems);
  world.visibility = {
    guardCraftStart: () => ({ craftable: true }),
    evaluateRecipeAccess: () => ({ visible: true }),
    getVisibleRecipes: () => [{ recipe: world.recipe }],
    applyRecipeItemUseOnCraft: async () => {
      world.recipeUses += 1;
    },
    learnRecipeOnCraft: async () => {},
  };
  world.manager = new CraftingRunManager();
  installGlobals(world, i18n);
  installRoll(world);
  world.recipeManager = recipeManagerFor(world);
  world.engine = new CraftingEngine(
    world.recipeManager,
    world.manager,
    world.modes,
    null,
    null,
    new ActorPropertyCoinSpender(),
    {
      getCraftingSystem: (id) => world.systems.getSystem(id),
      resolveItemUuid: (uuid) => globalThis.fromUuid(uuid),
      currencyConfigStore: world.currencyConfigStore,
      rollDie: world.die.rollDie,
    }
  );
  world.fabricate = {
    craftingEngine: world.engine,
    craftingRunManager: world.manager,
    recipeManager: world.recipeManager,
    craftingSystemManager: world.systems,
    recipeVisibilityService: world.visibility,
    getRecipeVisibilityService: () => world.visibility,
  };
  world.authority = replicatedAuthorityFixture().authority;
  world.portOverrides = {};
  world.port = (engine) => portWith(iterativeEnginePort(engine), world.portOverrides);
  world.overridePort = (overrides) => {
    for (const [facet, methods] of Object.entries(overrides)) {
      world.portOverrides[facet] = { ...world.portOverrides[facet], ...methods };
    }
  };
  world.service = createJournalCommandsForFabricate(world.fabricate, world.authority, {
    iterativeEnginePort: (engine) => world.port(engine),
  });
  // Called inside a test, the hook is that test's, so the sink never outlives the world.
  after(() => setJournalWriteProgressSink(null));
  Object.assign(world, worldCommands(world));
  installDescribeSeams(world);
  return world;
}

/**
 * `world.described` collects a copy of every Iterative Attempt check descriptor, and
 * `afterDescribe(fn)` runs `fn` once, after the next describe and before its take evaluates. With
 * no `portOverrides` the engine's own describe runs, so its body and import stay covered; with
 * overrides it runs the iterative describe over `world.port(this)`.
 */
function installDescribeSeams(world) {
  const describe = world.engine.describeIterativeAttemptCheck;
  let next = null;
  world.described = [];
  world.afterDescribe = (fn) => {
    next = fn;
  };
  // `this` is the receiver the command service calls on, so a station view's describe stays one.
  world.engine.describeIterativeAttemptCheck = async function describeAndRecord(args) {
    const overridden = Object.keys(world.portOverrides).length > 0;
    const descriptor = overridden
      ? await describeIterativeAttemptCheck(world.port(this), args)
      : await describe.call(this, args);
    world.described.push(structuredClone(descriptor));
    const hook = next;
    next = null;
    await hook?.();
    return descriptor;
  };
}

const RUN_AND_SUPPLY_FLAGS =
  /^flags\.fabricate\.(fabricate\.(?:craftingRuns|sessionSupply))(?:\.(.+))?$/;

/** Writes one dotted flag path as Foundry merges it, a `-=` key or forced deletion deleting. */
function writeFlagPath(actor, [, key, inner], value) {
  const flags = (actor._flags.fabricate ??= {});
  if (!inner) {
    flags[key] = mergeHistoryFlag(flags[key], value);
    return;
  }
  const segments = inner.split('.');
  const leaf = segments.pop();
  const node = segments.reduce((target, segment) => (target[segment] ??= {}), (flags[key] ??= {}));
  if (leaf.startsWith('-=')) delete node[leaf.slice(2)];
  else if (value instanceof (globalThis.foundry?.data?.operators?.ForcedDeletion ?? class {})) {
    delete node[leaf];
  } else node[leaf] = structuredClone(value);
}

/**
 * `actor.update` writing the run and supply flag paths as Foundry does and handing every other
 * path to the actor's own `update`, which an actor without one fails on; `actor.updates` records
 * each call's paths. Like Foundry's `Document#update`, it resolves `undefined` for an empty diff.
 */
export function installFlagUpdate(actor) {
  const own = actor.update?.bind(actor);
  actor.updates = [];
  actor.update = async (changes) => {
    actor.updates.push(Object.keys(changes));
    const before = structuredClone(actor._flags);
    const rest = {};
    for (const [path, value] of Object.entries(changes)) {
      const flag = RUN_AND_SUPPLY_FLAGS.exec(path);
      if (flag) writeFlagPath(actor, flag, value);
      else rest[path] = value;
    }
    const unhandled = Object.keys(rest);
    if (unhandled.length > 0) {
      if (!own) throw new Error(`unexpected actor.update: ${unhandled}`);
      await own(rest);
      return actor;
    }
    return isDeepStrictEqual(before, actor._flags) ? undefined : actor;
  };
}

/** The GM adjustment service on the world's own authority, as the elected GM's browser runs it. */
function worldSessionAdjustments(world) {
  const runManager = world.manager;
  let ids = 0;
  return createSessionAdjustAuthority({
    authority: world.authority,
    currentUser: () => game.user,
    activeGM: () => game.users.activeGM,
    getUser: (id) => game.users.get(id),
    emit: () => {},
    randomId: () => `adjust-${++ids}`,
    adjust: (request) =>
      applySessionAdjustments(request, {
        getActor: (actorId) => (actorId === world.actor.id ? world.actor : null),
        readPolicy: (systemId) =>
          readSupplyPolicy(world.systems.getSystem(systemId)?.iterative, (time) =>
            runManager.durationToSeconds(time)
          ),
        now: () => runManager.nowWorldTime(),
      }),
  });
}

/** `fn` runs before the next run-container write, after the attempt was inspected. */
function installBeforePersist(world, fn) {
  const persist = world.manager._persist.bind(world.manager);
  world.manager._persist = async (...args) => {
    world.manager._persist = persist;
    await fn();
    return persist(...args);
  };
}

/**
 * `beforePlan(fn)` runs `fn` as the next execution plan is written, then writes it asserted at
 * the run's fresh revision, so only the plan's own base revision stands between them.
 */
function installBeforePlan(world, fn) {
  const journal = world.manager.updateExecutionJournal.bind(world.manager);
  world.manager.updateExecutionJournal = async (actor, runId, transition, options) => {
    if (transition?.type !== 'plan') return journal(actor, runId, transition, options);
    world.manager.updateExecutionJournal = journal;
    await fn();
    return journal(actor, runId, transition, { ...options, expectedRevision: world.revision() });
  };
}

function worldCommands(world) {
  const run = (runId = world.runId) => {
    world.manager.invalidateCache(world.actor.id);
    return world.manager.getRun(world.actor, runId);
  };
  let sessions = null;
  return {
    run,
    beforePlan: (fn) => installBeforePlan(world, fn),
    beforePersist: (fn) => installBeforePersist(world, fn),
    /** The actor's stored Session Supply entry for the forge, `undefined` when it holds none. */
    supply: () =>
      structuredClone(world.actor.getFlag('fabricate', 'fabricate.sessionSupply')?.forge),
    setSupply(entry) {
      world.actor._flags.fabricate ??= {};
      world.actor._flags.fabricate['fabricate.sessionSupply'] = { forge: structuredClone(entry) };
    },
    /** `Fabricate#adjustCraftingSessions` on the forge, submitted by the elected GM. */
    adjust: (adjustments, { requestId } = {}) => {
      sessions ??= worldSessionAdjustments(world);
      return sessions.submit({ systemId: 'forge', requestId, adjustments });
    },
    /** Starts a second run of the forge recipe under another id, answering its run id. */
    async secondRun() {
      const first = world.runId;
      world.otherRecipe = new Recipe({ ...world.recipe.toJSON(), id: 'forge-recipe-2' });
      const reply = await world.start({ recipeId: world.otherRecipe.id });
      const second = world.runId;
      world.runId = first;
      return reply?.success ? second : null;
    },
    /** Another manager moves the run on by one revision, as a concurrent write would. */
    async bumpRevision() {
      const other = new CraftingRunManager();
      const current = other.getActiveRun(world.actor, world.runId);
      await other.updateRun(world.actor, current, { expectedRevision: current.runRevision });
    },
    /** `item` resolves by uuid and every write leaves it unchanged, as a module veto does. */
    vetoWrites(item) {
      world.resolvable.set(item.uuid, item);
      item.update = async () => undefined;
      item.delete = async () => undefined;
    },
    /** Every Item's quantity and the actor's purse, which a refusal never changes. */
    holdings: () => ({
      items: world.actor.items.map((item) => [item.id, item.system.quantity]),
      currency: structuredClone(world.actor.system?.currency ?? null),
    }),
    historyRun() {
      world.manager.invalidateCache(world.actor.id);
      return world.manager.getRunHistory(world.actor)[0];
    },
    cancel: () =>
      world.service.executeJournalRunCommand(
        {
          actorUuid: world.actor.uuid,
          runType: 'crafting',
          runId: world.runId,
          expectedRevision: run().runRevision,
          action: 'cancel',
          payload: { sourceActorUuids: [world.actor.uuid] },
        },
        { interactive: false }
      ),
    revision: () => run()?.runRevision ?? 0,
    setWorldTime: (worldTime) => {
      globalThis.game.time.worldTime = worldTime;
    },
    /** `settleRest` on the run, sent by the elected GM. */
    settle: ({ runId = world.runId, expectedRevision } = {}) =>
      world.service.executeJournalRunCommand({
        actorUuid: world.actor.uuid,
        runType: 'crafting',
        runId,
        expectedRevision: expectedRevision ?? run(runId)?.runRevision ?? 0,
        action: 'settleRest',
        payload: {},
      }),
    /** `action` on the run as the elected GM's authority receives it from `senderId`. */
    sendAs: (senderId, action, payload = {}) =>
      world.service.handleRequest(
        {
          requestId: `sent-${++world.attempts}`,
          sessionId: 'session',
          actorUuid: world.actor.uuid,
          runType: 'crafting',
          runId: world.runId,
          expectedRevision: run()?.runRevision ?? 0,
          action,
          payload,
        },
        senderId
      ),
    stepState: (index = run()?.currentStepIndex ?? 0) => run()?.steps?.[index]?.iterative,
    /** `edit(termsSnapshot)` on the stored active run, in place, leaving its revision alone. */
    editTerms(edit) {
      edit(
        world.actor._flags.fabricate['fabricate.craftingRuns'].active[world.runId].termsSnapshot
      );
      world.manager.invalidateCache(world.actor.id);
    },
    flag: () => structuredClone(world.actor.getFlag('fabricate', 'fabricate.craftingRuns')),
    async start(payload = {}) {
      const reply = await world.service.executeJournalRunCommand(
        {
          actorUuid: world.actor.uuid,
          runType: 'crafting',
          runId: '',
          expectedRevision: 0,
          action: 'start',
          payload: {
            recipeId: world.recipe.id,
            selectionPlan: {
              selectedIngredientSetId: world.recipe.getExecutionSteps()[0].ingredientSets[0].id,
            },
            sourceActorUuids: [world.actor.uuid],
            ...payload,
          },
        },
        { interactive: false }
      );
      if (reply?.runId) world.runId = reply.runId;
      return reply;
    },
    begin: () =>
      world.service.executeJournalRunCommand(
        {
          actorUuid: world.actor.uuid,
          runType: 'crafting',
          runId: world.runId,
          expectedRevision: run().runRevision,
          action: 'beginStep',
          payload: { sourceActorUuids: [world.actor.uuid] },
        },
        { interactive: false }
      ),
    take: (actionId, options = {}) => {
      const { attemptId, expectedRevision, payload = {}, interactive = false } = options;
      const runId = options.runId ?? world.runId;
      return world.service.executeJournalRunCommand(
        {
          actorUuid: world.actor.uuid,
          runType: 'crafting',
          runId,
          expectedRevision: expectedRevision ?? run(runId).runRevision,
          action: 'takeAction',
          payload: { actionId, attemptId: attemptId ?? `attempt-${++world.attempts}`, ...payload },
        },
        { interactive }
      );
    },
    attempts: 0,
  };
}
