/**
 * A fake Foundry world for the smoke seeds and a stub `page` over it that keeps Playwright's
 * boundary: each callback is rebuilt from its source, its argument and result are cloned, and a
 * string runs as page script. Every world call lands in `world.ops` with cloned arguments and
 * result; `failAt(op, nth, { afterLanding })` makes the nth call of `op` throw.
 */

import vm from 'node:vm';

import { cleanupRegister } from '../../scripts/foundry-smoke/pageOps/iterativeForge.mjs';

const META_OPS = new Set(['evaluate:start', 'evaluate:end', 'register', 'onPrior']);

class FakeCollection extends Map {
  find(test) {
    return [...this.values()].find((value) => test(value));
  }

  filter(test) {
    return [...this.values()].filter((value) => test(value));
  }

  get contents() {
    return [...this.values()];
  }
}

function getProperty(object, path) {
  return path.split('.').reduce((value, key) => value?.[key], object);
}

/** V14's `foundry.data.operators.ForcedDeletion`: a value that deletes the key it is written to. */
class ForcedDeletion {}

/** Foundry's dotted write; a `-=` last segment, or a `ForcedDeletion` value, deletes that key. */
function setProperty(object, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const parent = keys.reduce((node, key) => (node[key] ??= {}), object);
  if (last.startsWith('-=')) delete parent[last.slice(2)];
  else if (value instanceof ForcedDeletion) delete parent[last];
  else parent[last] = value;
}

function defaultSystem(id, { name, description }) {
  return {
    id,
    name,
    description,
    resolutionMode: 'simple',
    visibilityMode: 'restricted',
    features: { chatOutput: false, multiStepRecipes: true, propertyMacros: false },
    craftingCheck: { enabled: true, simple: { dc: 10 } },
    requirements: { currency: { enabled: false } },
    iterative: { actions: [] },
    components: [],
  };
}

/** Throws unless every id names a document in `collection`: Foundry's strict batch delete. */
function deleteStrict(collection, ids, what) {
  const missing = ids.filter((id) => !collection.has(id));
  if (missing.length > 0) throw new Error(`no ${what} ${missing.join(', ')}`);
  for (const id of ids) collection.delete(id);
  return ids.map((id) => ({ id }));
}

/**
 * The world; `reorder(created)` answers each world-item batch, in request order by default.
 * `learned` is the crafter's learned-recipes flag (`null` leaves it unset), and
 * `forcedDeletion` offers V14's deletion operator.
 */
export function createSmokeWorld({
  reorder = (created) => created,
  learned = ['known'],
  forcedDeletion = false,
} = {}) {
  const ops = [];
  const faults = [];
  const counts = new Map();
  const ids = new Map();
  const nextId = (prefix) => {
    const n = (ids.get(prefix) ?? 0) + 1;
    ids.set(prefix, n);
    return `${prefix}-${n}`;
  };
  const items = new FakeCollection();
  const systems = new Map();
  const recipes = new Map();
  const macros = new FakeCollection();
  const settings = new Map([
    ['fabricate.currencyConfig', { units: [{ id: 'sp', label: 'Silver' }] }],
  ]);

  const record = (op, args, perform) => {
    const nth = (counts.get(op) ?? 0) + 1;
    counts.set(op, nth);
    const fault = faults.find((entry) => entry.op === op && entry.nth === nth);
    if (fault && !fault.afterLanding) {
      ops.push({ op, args: structuredClone(args), threw: true });
      throw new Error(`${op} #${nth} failed`);
    }
    const result = perform();
    const entry = { op, args: structuredClone(args), result: structuredClone(result ?? null) };
    ops.push(entry);
    if (fault) {
      entry.threw = 'after landing';
      throw new Error(`${op} #${nth} failed after landing`);
    }
    return result;
  };
  const method =
    (op, perform) =>
    async (...args) =>
      record(op, args, () => perform(...args));

  const crafter = {
    id: 'crafter',
    type: 'character',
    system: { currency: { gp: 7 } },
    flags: { fabricate: { fabricate: learned === null ? {} : { learnedRecipes: learned } } },
    items: new FakeCollection(),
    getFlag(scope, key) {
      const value = getProperty(this.flags?.[scope], key);
      ops.push({ op: 'read.actor.getFlag', args: [scope, key] });
      return value;
    },
    setFlag: method('actor.setFlag', (scope, key, value) => {
      setProperty(crafter.flags, `${scope}.${key}`, structuredClone(value));
      return { id: crafter.id };
    }),
    update: method('actor.update', (changes) => {
      for (const [path, value] of Object.entries(changes)) setProperty(crafter, path, value);
      return { id: crafter.id };
    }),
    testUserPermission: () => true,
    createEmbeddedDocuments: method('actor.createEmbeddedDocuments', (_type, data) =>
      data.map((entry) => {
        const held = { ...structuredClone(entry), id: nextId('held') };
        crafter.items.set(held.id, held);
        return held;
      })
    ),
    deleteEmbeddedDocuments: method('actor.deleteEmbeddedDocuments', (_type, list) =>
      deleteStrict(crafter.items, list, 'held item')
    ),
  };

  const systemOf = (systemId) => {
    const system = systems.get(systemId);
    if (!system) throw new Error(`Crafting system not found: ${systemId}`);
    return system;
  };
  const csm = {
    createSystem: method('csm.createSystem', (data) => {
      const system = defaultSystem(nextId('system'), data);
      systems.set(system.id, system);
      return system;
    }),
    getSystem: (systemId) =>
      record('csm.getSystem', [systemId], () => systems.get(systemId) ?? null),
    updateSystem: method('csm.updateSystem', (systemId, update) => {
      const system = systemOf(systemId);
      const features = { ...system.features, ...update.features };
      Object.assign(system, structuredClone(update), { features: structuredClone(features) });
      return system;
    }),
    addItemFromUuid: method('csm.addItemFromUuid', (systemId, uuid) => {
      const system = systemOf(systemId);
      const source = items.find((item) => item.uuid === uuid);
      const component = { id: nextId('component'), name: source?.name ?? null, uuid };
      system.components.push(component);
      return { item: component };
    }),
    deleteComponents: method('csm.deleteComponents', (systemId, componentIds) => {
      const system = systemOf(systemId);
      system.components = system.components.filter((entry) => !componentIds.includes(entry.id));
      return { deleted: componentIds.length };
    }),
    deleteSystem: method('csm.deleteSystem', (systemId) => {
      systemOf(systemId);
      systems.delete(systemId);
      for (const [id, recipe] of recipes) {
        if (recipe.craftingSystemId === systemId) recipes.delete(id);
      }
      return true;
    }),
  };
  const rm = {
    createRecipe: method('rm.createRecipe', (data) => {
      const recipe = { ...structuredClone(data), id: nextId('recipe') };
      recipes.set(recipe.id, recipe);
      return recipe;
    }),
    getRecipe: (id) => recipes.get(id) ?? null,
    deleteRecipe: method('rm.deleteRecipe', (id) => {
      if (!recipes.delete(id)) throw new Error(`no recipe ${id}`);
      return true;
    }),
  };

  const game = {
    documentTypes: { Item: ['loot', 'weapon'] },
    system: { id: 'dnd5e' },
    users: [{ isGM: true }, { isGM: false }],
    items,
    macros,
    actors: { get: (id) => (id === crafter.id ? crafter : undefined) },
    settings: {
      get: (namespace, key) =>
        record('settings.get', [namespace, key], () => settings.get(`${namespace}.${key}`)),
      set: method('settings.set', (namespace, key, value) => {
        settings.set(`${namespace}.${key}`, structuredClone(value));
        return value;
      }),
    },
    fabricate: {
      getCraftingSystemManager: () => csm,
      getRecipeManager: () => rm,
      getCurrencyConfigStore: () => ({ load: method('currencyStore.load', () => true) }),
      grantRecipeKnowledge: method('fabricate.grantRecipeKnowledge', (request) => {
        const learned = getProperty(crafter.flags, 'fabricate.fabricate.learnedRecipes');
        const next = { ...learned, [request.recipeId]: { granted: true } };
        setProperty(crafter.flags, 'fabricate.fabricate.learnedRecipes', next);
        return { granted: request.recipeId };
      }),
    },
  };
  const Item = {
    createDocuments: method('Item.createDocuments', (data) =>
      reorder(
        data.map((entry) => {
          const id = nextId('item');
          const item = { ...structuredClone(entry), id, uuid: `Item.${id}` };
          items.set(id, item);
          return item;
        })
      )
    ),
    deleteDocuments: method('Item.deleteDocuments', (list) => deleteStrict(items, list, 'item')),
  };
  const Macro = {
    create: method('Macro.create', (data) => {
      const id = nextId('macro');
      const macro = { ...structuredClone(data), id, uuid: `Macro.${id}` };
      macros.set(id, macro);
      return macro;
    }),
    deleteDocuments: method('Macro.deleteDocuments', (list) => deleteStrict(macros, list, 'macro')),
  };
  const foundry = {
    utils: { deepClone: structuredClone, getProperty },
    ...(forcedDeletion && { data: { operators: { ForcedDeletion } } }),
  };

  return {
    ops,
    globals: { game, Item, Macro, foundry },
    crafter,
    items,
    systems,
    recipes,
    macros,
    settings,
    failAt(op, nth = 1, { afterLanding = false } = {}) {
      faults.push({ op, nth, afterLanding });
    },
    /** The world calls alone, without the evaluate spans, registrations, `onPrior` marks and flag reads. */
    worldOps: () => ops.filter((entry) => !META_OPS.has(entry.op) && !entry.op.startsWith('read.')),
    /** Every document the world still holds, by kind. */
    holdings: () => ({
      items: [...items.keys()],
      held: [...crafter.items.keys()],
      systems: [...systems.keys()],
      recipes: [...recipes.keys()],
      components: [...systems.values()].flatMap((system) => system.components.map((c) => c.id)),
    }),
  };
}

async function withGlobals(globals, body) {
  const saved = Object.keys(globals).map((key) => [
    key,
    Object.hasOwn(globalThis, key),
    globalThis[key],
  ]);
  for (const [key, value] of Object.entries(globals)) Reflect.set(globalThis, key, value);
  try {
    return await body();
  } finally {
    for (const [key, had, value] of saved) {
      if (had) Reflect.set(globalThis, key, value);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

/** Runs a string as page script, keeping any global it defines for the page's later evaluates. */
function runScript(source, pageGlobals) {
  const before = new Set(Object.keys(globalThis));
  vm.runInThisContext(source); // NOSONAR S1523: runs repo-owned pageOps source, as Playwright does
  for (const [key, value] of Object.entries(globalThis)) {
    if (before.has(key)) continue;
    pageGlobals[key] = value;
    Reflect.deleteProperty(globalThis, key);
  }
}

/** A stub Playwright page over `world` and `extraGlobals`; each evaluate is logged as a start/end span. */
export function createStubPage(world, extraGlobals = {}) {
  const pageGlobals = { ...world.globals, ...extraGlobals };
  return {
    evaluate: async (fn, arg) => {
      world.ops.push({ op: 'evaluate:start' });
      try {
        return await withGlobals(pageGlobals, async () => {
          if (typeof fn === 'string') return runScript(fn, pageGlobals);
          const rebuilt = vm.runInThisContext(`(${fn})`); // NOSONAR S1523: runs repo-owned pageOps source, as Playwright does
          return structuredClone(await rebuilt(structuredClone(arg))); // NOSONAR S1523: runs repo-owned pageOps source, as Playwright does
        });
      } finally {
        world.ops.push({ op: 'evaluate:end' });
      }
    },
  };
}

/** A `register(kind, ids)` that logs each call into `world.ops` before `inner` sees it. */
export function loggingRegister(world, inner = () => {}) {
  return (kind, list) => {
    world.ops.push({ op: 'register', kind, ids: [...list] });
    inner(kind, list);
  };
}

export const EMPTY = Object.freeze({
  items: [],
  held: [],
  systems: [],
  recipes: [],
  components: [],
});

/**
 * Runs `seed(page, register)` on `world`, `register` logging into `world.ops` and appending to a
 * fresh cleanup; answers that cleanup and the seed's value or error.
 */
export async function seedIn(world, seed) {
  const cleanup = {};
  const register = loggingRegister(world, cleanupRegister(cleanup));
  const page = createStubPage(world);
  const outcome = await seed(page, register).then(
    (value) => ({ value }),
    (error) => ({ error })
  );
  return { cleanup, ...outcome };
}

/** The ids every create the world answered without throwing made, by cleanup list. */
export function createdIds(world) {
  const lists = { executionItemIds: [], executionSystemIds: [], recipeIds: [] };
  for (const entry of world.worldOps()) {
    if (entry.threw) continue;
    if (entry.op === 'Item.createDocuments') {
      lists.executionItemIds.push(...entry.result.map(({ id }) => id));
    }
    if (entry.op === 'csm.createSystem') lists.executionSystemIds.push(entry.result.id);
    if (entry.op === 'rm.createRecipe') lists.recipeIds.push(entry.result.id);
  }
  return lists;
}

export const registered = (cleanup) => ({
  executionItemIds: cleanup.executionItemIds ?? [],
  executionSystemIds: cleanup.executionSystemIds ?? [],
  recipeIds: cleanup.recipeIds ?? [],
});

/** A world whose item batches lose their last document, which Foundry then never made. */
export function createShortReplyWorld() {
  const world = createSmokeWorld({
    reorder: (created) => {
      world.items.delete(created.at(-1).id);
      return created.slice(0, -1);
    },
  });
  return world;
}

/** `seed` on a fresh world whose call `nth` of `op` throws; answers the world and `seedIn`'s outcome. */
export async function seedFailingAt(seed, op, nth = 1) {
  const world = createSmokeWorld();
  world.failAt(op, nth);
  return { world, ...(await seedIn(world, seed)) };
}

/** The 1-based evaluate span the first `op` call fell in, counted over `world.ops`. */
export function spanOf(world, op) {
  let span = 0;
  for (const entry of world.ops) {
    if (entry.op === 'evaluate:start') span += 1;
    if (entry.op === op) return span;
  }
  return null;
}

/**
 * Rollback cases for state a seed writes outside its documents: for each `[op, nth, options]`
 * failure, `seed` rethrows the original error, `read(world)` answers what it did before the seed,
 * and the prior was read (`readOp`) in an evaluate before the first write (`writeOp`).
 */
function stateRollbackCases(seed, { failures, read, readOp, writeOp, check = () => {} }) {
  return failures.map(([op, nth, options = {}]) => ({
    name: `a failure at ${op} #${nth}${options.afterLanding ? ' after landing' : ''}`,
    async run(assert) {
      const world = createSmokeWorld();
      const prior = structuredClone(read(world));
      world.failAt(op, nth, options);
      const { error } = await seedIn(world, seed);
      assert.match(error.message, new RegExp(`^${op} #${nth} failed`));
      assert.deepEqual(read(world), prior);
      const reads = spanOf(world, readOp);
      assert.ok(reads !== null && reads < spanOf(world, writeOp), 'read before the write');
      check(assert, world);
    },
  }));
}

/** The gp-ladder seeds' currency config, restored after a later failure or a landed write. */
export function currencyRollbackCases(seed) {
  return stateRollbackCases(seed, {
    failures: [
      ['csm.createSystem', 1],
      ['actor.createEmbeddedDocuments', 1],
      ['settings.set', 1, { afterLanding: true }],
    ],
    read: (world) => world.settings.get('fabricate.currencyConfig'),
    readOp: 'settings.get',
    writeOp: 'settings.set',
    check: (assert, world) => {
      const ops = world.worldOps().map((entry) => entry.op);
      assert.equal(ops.at(-1), 'currencyStore.load', 'the store reloads the restored config');
    },
  });
}

/** The crafter's learned recipes, restored after a failure that follows a knowledge grant. */
export function learnedRollbackCases(seed, failures) {
  return stateRollbackCases(seed, {
    failures,
    read: (world) => world.crafter.flags.fabricate.fabricate.learnedRecipes,
    readOp: 'read.actor.getFlag',
    writeOp: 'fabricate.grantRecipeKnowledge',
  });
}
