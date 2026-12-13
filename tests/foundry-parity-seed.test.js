/**
 * The parity capture's seeded Ritual Circle, run through the real crafting managers with Foundry's
 * documents stubbed: the validation-report row records its Crafting › Validation report as clean, which
 * holds only while `evaluateSystemValidation` finds no issue of any severity there. Forgecraft's
 * relative check and its check variants draw a difficulty and name only tiers they have.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

/**
 * Install the managers and the Item, Actor and uuid globals `seedOtherSystems` reaches. Every create
 * is recorded on `calls` as `{ type, list, options }`; an item keeps its `_id`, and with `reversed`
 * each create answers in reverse order, as Foundry may.
 */
async function seedWorld({ reversed = false } = {}) {
  installFoundryEnv();
  const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
  const { RecipeManager } = await import('../src/systems/RecipeManager.js');
  const pair = { calls: [] };
  pair.recipeManager = new RecipeManager({ getCraftingSystemManager: () => pair.systemManager });
  pair.systemManager = new CraftingSystemManager(pair.recipeManager);
  const items = new Map();
  const item = (data) => {
    const uuid = `Item.${data._id ?? `parity${items.size + 1}`}`;
    const made = {
      ...data,
      id: uuid.slice(5),
      uuid,
      documentName: 'Item',
      toObject: () => structuredClone(data),
    };
    items.set(uuid, made);
    return made;
  };
  pair.recorded =
    (type, make = (data) => ({ ...data, id: data._id })) =>
    async (list, options = {}) => {
      pair.calls.push({ type, list, options });
      const made = list.map(make);
      return reversed ? made.toReversed() : made;
    };
  Object.assign(globalThis, {
    Item: { createDocuments: pair.recorded('Item', item) },
    fromUuid: async (uuid) => items.get(uuid) ?? null,
    fromUuidSync: (uuid) => items.get(uuid) ?? null,
  });
  Object.assign(globalThis.game, {
    documentTypes: { Item: ['base', 'loot'] },
    actors: Object.assign([], {
      get: (id) => ({
        createEmbeddedDocuments: (_, ...rest) => pair.recorded(`Item@${id}`)(...rest),
      }),
    }),
    items: { get: (id) => items.get(`Item.${id}`) },
  });
  Object.assign(globalThis.game.fabricate, {
    getCraftingSystemManager: () => pair.systemManager,
    getRecipeManager: () => pair.recipeManager,
  });
  return pair;
}

test('the seeded Ritual Circle validates with no issue of any severity', async () => {
  const { systemManager, recipeManager } = await seedWorld();
  const { otherSystemIds, seedOtherSystems } =
    await import('../scripts/foundry-smoke/parity/world.mjs');
  const { evaluateSystemValidation } = await import('../src/systems/systemValidation.js');
  const { ritualId, wardRecipeId } = await seedOtherSystems({
    actorId: 'akra',
    ids: otherSystemIds(),
  });
  const system = systemManager.getSystem(ritualId);
  const recipes = recipeManager.getRecipes({ craftingSystemId: ritualId });
  assert.equal(system.resolutionMode, 'iterative');
  assert.deepEqual(
    recipes.map((recipe) => [recipe.id, recipe.enabled]),
    [[wardRecipeId, true]]
  );
  assert.equal(system.components.length, 3);
  const validate = (seeded) =>
    evaluateSystemValidation(seeded, { recipes, components: seeded.components, environments: [] });
  const report = validate(system);
  assert.deepEqual(report.issues, []);
  assert.deepEqual(report.counts, { critical: 0, warning: 0, info: 0, blockers: 0 });
  // The same evaluation does read the ward: without a check formula its rolling Chant is blocked, on
  // the action and on the recipe that allows it.
  const routed = { ...system.craftingCheck.routed, rollFormula: '' };
  const broken = validate({ ...system, craftingCheck: { ...system.craftingCheck, routed } });
  assert.deepEqual(
    broken.issues.map((issue) => [issue.code, issue.entityKind, issue.entityId]),
    [
      ['iterativeActionCheckUnavailable', 'action', 'chant'],
      ['iterativeCheckUnavailable', 'recipe', wardRecipeId],
    ]
  );
});

/** The folder, prerequisite store and dnd5e system `buildForgecraft` reaches, over `seedWorld`. */
async function forgecraftWorld(options = {}) {
  const pair = await seedWorld(options);
  const folder = pair.recorded('Folder');
  Object.assign(globalThis, {
    Folder: { create: async (data, opts) => (await folder([data], opts))[0] },
  });
  Object.assign(globalThis.game, { system: { id: 'dnd5e' } });
  let prerequisites = [];
  const store = {
    isSeeded: () => true,
    listModifiers: () => [],
    listCharacterPrerequisites: () => prerequisites,
    saveCharacterPrerequisites: async (list) => {
      prerequisites = list;
    },
  };
  Object.assign(globalThis.game.fabricate, { getCharacterLibrariesStore: () => store });
  return pair;
}

/** Forgecraft as `buildForgecraft` seeds it, over `forgecraftWorld`. */
async function seedForgecraft() {
  const { systemManager, recipeManager } = await forgecraftWorld();
  const { buildForgecraft, forgecraftIds } =
    await import('../scripts/foundry-smoke/parity/seed.mjs');
  const { systemId, componentIds } = await buildForgecraft({
    actorId: 'akra',
    kit: [],
    ids: forgecraftIds([]),
  });
  const system = systemManager.getSystem(systemId);
  const recipes = recipeManager.getRecipes({ craftingSystemId: systemId });
  return { system, recipes, componentIds, recipeManager };
}

test('each broken Parity recipe is two steps, with its fault where step 1 puts it', async () => {
  const { system, componentIds, recipeManager } = await seedForgecraft();
  const { brokenRecipeSpecs, seedBrokenRecipes } =
    await import('../scripts/foundry-smoke/parity/brokenRecipes.mjs');
  const { evaluateIterativeReadiness } =
    await import('../src/systems/iterative/iterativeReadiness.js');
  const specs = brokenRecipeSpecs(componentIds);
  for (const [key, spec] of Object.entries(specs)) {
    assert.equal(spec.steps?.length, 2, `${key} has two steps`);
    const [first, second] = spec.steps;
    assert.deepEqual(
      second.ingredientSets,
      first.ingredientSets,
      `${key} step 2 copies the inputs`
    );
    assert.deepEqual(second.resultGroups, first.resultGroups, `${key} step 2 copies the results`);
    assert.ok(second.iterative.success.length > 0, `${key} step 2 has its own success rule`);
  }
  const names = await seedBrokenRecipes({ systemId: system.id, specs });
  const recipes = recipeManager.getRecipes({ craftingSystemId: system.id });
  const broken = new Map(Object.entries(names).map(([key, name]) => [name, key]));
  const faults = evaluateIterativeReadiness(system, recipes)
    .filter((issue) => broken.has(issue.entityName))
    .map((issue) => [broken.get(issue.entityName), issue.stepIndex, issue.code]);
  // Counters are recipe-wide, and only the final step's results are judged, so those carry no step 1.
  assert.deepEqual(faults, [
    ['empty', null, 'iterativeNoCounters'],
    ['empty', 0, 'iterativeNoSuccessRule'],
    ['empty', 0, 'iterativeNoAllowedActions'],
    ['empty', 1, 'iterativeUnknownCounter'],
    ['bounds', null, 'iterativeStartOutOfBounds'],
    ['missing', 0, 'iterativeUnknownCounter'],
    ['nothing', 1, 'iterativeFinalStepProducesNothing'],
  ]);
});

test('every broken-recipe parity row names a seeded broken recipe', async () => {
  const { brokenRecipeSpecs, seedBrokenRecipes } =
    await import('../scripts/foundry-smoke/parity/brokenRecipes.mjs');
  const { readFile } = await import('node:fs/promises');
  const rows = await readFile(
    new URL('../scripts/foundry-smoke/parity/rows.mjs', import.meta.url),
    'utf8'
  );
  const keys = [...rows.matchAll(/brokenRecipeRow\('[^']+', '([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(keys.length > 0, 'rows.mjs declares broken-recipe rows');
  const specs = brokenRecipeSpecs({ iron: 'iron', horseshoe: 'horseshoe' });
  for (const key of keys) assert.ok(key in specs, `row key ${key} is a broken recipe spec`);
  for (const spec of Object.values(specs)) {
    const names = spec.steps.map((step) => step.name);
    assert.deepEqual(names, ['Forge the blade', 'Hilt and fit'], 'the prototype’s step names');
  }
  // The page receives the body as source text, so it must not name a module-scope binding.
  assert.doesNotMatch(String(seedBrokenRecipes), /\b(SHAPE_RULE|brokenRecipeSpecs|steps|config)\b/);
});

test('Forgecraft registers its Tools from their Items, as the UI does, not as hand-linked Components', async () => {
  const { system, recipes } = await seedForgecraft();
  const tools = new Map(system.tools.map((entry) => [entry.id, entry]));
  assert.deepEqual(
    [...tools.keys()].toSorted((a, b) => a.localeCompare(b)),
    ['anvil', 'smithsHammer']
  );
  for (const entry of tools.values()) {
    assert.equal(entry.componentId, null, `${entry.id} is sourced from its Item`);
    assert.match(entry.registeredItemUuid, /^Item\./u, `${entry.id} keeps its source link`);
  }
  assert.equal(tools.get('smithsHammer').label, 'Smith’s hammer');
  // Each Tool is bound to its OWN Item, never its neighbour's: the hammer to the hammer.
  assert.equal(tools.get('smithsHammer').name, 'Smith’s hammer');
  assert.equal(tools.get('anvil').name, 'Anvil');
  assert.equal(tools.get('smithsHammer').breakage.mode, 'limitedUses');
  const used = new Set(recipes.flatMap((recipe) => recipe.steps.flatMap((step) => step.toolIds)));
  assert.ok(used.has('smithsHammer'), 'a recipe step still requires the hammer');
  for (const id of used) assert.ok(tools.has(id), `${id} resolves to a registered Tool`);
});

test('the seeded Forgecraft check and every check variant are relative, at their tier counts', async () => {
  const { system, recipes } = await seedForgecraft();
  const rows = await import('../scripts/foundry-smoke/parity/rows.mjs');
  const { normalizeRoutedCraftingCheck } =
    await import('../src/systems/normalize/craftingCheck.js');
  const { evaluateIterativeReadiness } =
    await import('../src/systems/iterative/iterativeReadiness.js');
  const { difficultyAnchor } =
    await import('../src/ui/svelte/apps/manager/iterative/iterativeDifficultyModel.js');
  const seeded = system.craftingCheck.routed;
  assert.equal(seeded.type, 'relative');
  assert.equal(seeded.dc, 10);
  assert.deepEqual(
    seeded.relativeOutcomes.map((outcome) => [outcome.id, outcome.dc]),
    [
      ['failure', -100],
      ['success', 0],
      ['great', 10],
    ]
  );
  assert.deepEqual(seeded.fixedOutcomes, []);
  assert.equal(seeded.name, 'Smithing check');
  assert.deepEqual(
    normalizeRoutedCraftingCheck(rows.CHECK_VARIANTS.G16a.routed, { keepName: true }),
    seeded
  );
  const names = {
    G16e: 'Smithing skill test',
    G16f: 'Smithing skill test',
    G16g: 'Smithing dice pool',
    G16h: 'Smithing dice pool',
    G16i: 'Forge-sense pool',
    G16j: 'Forge-sense pool',
  };
  for (const [id, variant] of Object.entries(rows.CHECK_VARIANTS))
    assert.equal(variant.routed.name, names[id] ?? 'Smithing check', `${id} names its check`);
  const passFail = new Set(['G16d', 'G16f', 'G16h', 'G16j']);
  for (const [id, variant] of Object.entries(rows.CHECK_VARIANTS)) {
    const routed = normalizeRoutedCraftingCheck(variant.routed);
    assert.equal(routed.type, 'relative', id);
    if (!variant.off)
      assert.equal(difficultyAnchor(routed), 'relative', `${id} draws a difficulty`);
    assert.equal(routed.relativeOutcomes.length, passFail.has(id) ? 2 : 3, id);
    assert.deepEqual(routed.fixedOutcomes, [], id);
    const variantSystem = {
      ...system,
      craftingCheck: { ...system.craftingCheck, routed },
      iterative: rows.variantLibrary(variant, system.iterative),
    };
    const unknown = evaluateIterativeReadiness(variantSystem, recipes).filter(
      (issue) => issue.code === 'iterativeUnknownCheckOutcome'
    );
    assert.deepEqual(unknown, [], `${id} names no outcome its check lacks`);
  }
  const smelt = rows.FAULTY_ACTIONS.find((action) => action.id === 'smelt');
  assert.equal(
    smelt.check,
    'roll',
    'the faulty-actions follow-up row opens an action that rolls the check'
  );
});

test('the strength-roll check rows read Akra’s Strength score as their character value', async () => {
  installFoundryEnv();
  const created = [];
  Object.assign(globalThis, {
    CONST: { USER_ROLES: { PLAYER: 1 }, DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } },
    User: { createDocuments: async ([data]) => [{ id: data._id, update: async () => {} }] },
    Actor: {
      create: async (data) => {
        created.push(data);
        return { id: data._id };
      },
    },
  });
  const { crafterIds, seedCrafter } = await import('../scripts/foundry-smoke/parity/world.mjs');
  const names = { actorName: 'Akra', userName: 'Player' };
  await seedCrafter({ ...names, ids: crafterIds(names) });
  const akra = created[0].system;
  assert.equal(akra.abilities.str.value, 10, 'Akra’s Strength score is seeded');
  const { CHECK_VARIANTS } = await import('../scripts/foundry-smoke/parity/rows.mjs');
  const { normalizeRoutedCraftingCheck } =
    await import('../src/systems/normalize/craftingCheck.js');
  const { activeCheckEvaluation, resolveCheckTarget } =
    await import('../src/systems/checkTarget.js');
  for (const id of ['G16e', 'G16f']) {
    const routed = normalizeRoutedCraftingCheck(CHECK_VARIANTS[id].routed);
    assert.equal(routed.rollFormula, '1d100', id);
    const evaluation = activeCheckEvaluation(routed);
    assert.equal(evaluation.direction, 'under', id);
    assert.deepEqual(resolveCheckTarget({ evaluation, rollData: akra }), {
      ok: true,
      target: 10,
      source: 'attribute',
    });
    assert.equal(resolveCheckTarget({ evaluation, rollData: {} }).ok, false, 'the path is read');
  }
});

test('Forgecraft holds Shape and Fit per recipe from 0, unbounded above, on every step', async () => {
  const { system, recipes } = await seedForgecraft();
  const { buildStepTerms, counterBounds } = await import('../src/systems/iterative/stepTerms.js');
  const { evaluateIterativeReadiness } =
    await import('../src/systems/iterative/iterativeReadiness.js');
  const limits = Object.fromEntries(
    system.iterative.counters.map((counter) => [counter.id, [counter.limit, counter.min]])
  );
  assert.deepEqual(limits.shape, ['perRecipe', 0]);
  assert.deepEqual(limits.fit, ['perRecipe', 0]);
  assert.deepEqual(limits.heat, ['global', 0], 'Heat stays global');
  let read = 0;
  for (const recipe of recipes) {
    const steps = recipe.steps?.length || 1;
    for (let stepIndex = 0; stepIndex < steps; stepIndex += 1) {
      const terms = buildStepTerms(system.iterative, recipe, stepIndex);
      for (const id of ['shape', 'fit']) {
        const instance = terms.instances.find((entry) => entry.counterId === id);
        if (!instance) continue;
        read += 1;
        assert.equal(instance.start, 0, `${recipe.name} step ${stepIndex} ${id} starts at 0`);
        assert.deepEqual(counterBounds(id, terms), { min: 0, max: null }, `${recipe.name} ${id}`);
      }
    }
  }
  assert.equal(read, 6, 'the longsword’s two steps, the spearhead and the horseshoes');
  assert.deepEqual(evaluateIterativeReadiness(system, recipes), []);
});

test('every Forgecraft starting rule that reads an ability floors its amount at 0', async () => {
  const { system } = await seedForgecraft();
  const { evaluateIterativeExpression } = await import('../src/systems/iterative/expression.js');
  const abilities = Object.fromEntries(
    ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((id) => [id, { mod: -5, value: 1 }])
  );
  let read = 0;
  for (const { rules } of system.iterative.componentRules) {
    for (const rule of rules) {
      const outcome = evaluateIterativeExpression(rule.amount, {
        profile: 'start',
        roots: new Map(),
        rollData: { abilities },
      });
      read += 1;
      assert.ok(outcome.ok, `${rule.id} evaluates (${outcome.reason})`);
      assert.ok(
        outcome.value >= 0 || rule.floorAtZero === true,
        `${rule.id} floors a negative amount rather than flipping its sign`
      );
    }
  }
  assert.ok(read >= 4, 'every component rule was read');
});

/**
 * `User` and `Actor` stubs that record each documents call and answer each document under its
 * `_id`, `short` fewer, in input order.
 */
function rosterDocuments({ shortUsers = 0, shortActors = 0 } = {}) {
  const calls = { users: [], actors: [], links: [], options: [] };
  const recorded =
    (into, short = 0) =>
    async (list, options) => {
      into.push(list);
      calls.options.push(options);
      const made = list.map((data) => ({ ...data, id: data._id }));
      return made.slice(0, made.length - short);
    };
  Object.assign(globalThis, {
    CONST: { USER_ROLES: { PLAYER: 1 }, DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } },
    User: {
      createDocuments: recorded(calls.users, shortUsers),
      updateDocuments: recorded(calls.links),
    },
    Actor: { createDocuments: recorded(calls.actors, shortActors) },
  });
  return calls;
}

/** `seedRoster` as `page.evaluate` ships it: rebuilt from its source text, no module scope. */
async function shippedSeedRoster() {
  const { PARITY_ROSTER, pinRoster, seedRoster } =
    await import('../scripts/foundry-smoke/parity/world.mjs');
  const shipped = new Function(`return (${String(seedRoster)});`)();
  const roster = pinRoster(PARITY_ROSTER);
  return { PARITY_ROSTER, roster, seed: () => shipped({ roster }) };
}

test('the parity roster seeds 35 owned characters for 35 players in one call each, under pinned ids', async () => {
  installFoundryEnv();
  const calls = rosterDocuments();
  const { PARITY_ROSTER, roster, seed } = await shippedSeedRoster();
  const { userIds, actorIds } = await seed();
  assert.deepEqual([calls.users.length, calls.actors.length, calls.links.length], [1, 1, 1]);
  const [users] = calls.users;
  const [actors] = calls.actors;
  assert.equal(users.length, 35);
  assert.equal(actors.length, 35);
  assert.deepEqual(
    userIds,
    roster.map((entry) => entry.userId)
  );
  assert.deepEqual(
    actorIds,
    roster.map((entry) => entry.actorId)
  );
  assert.deepEqual(calls.options.slice(0, 2), [{ keepId: true }, { keepId: true }]);
  for (const [index, user] of users.entries()) {
    const { userId, actorId } = roster[index];
    assert.deepEqual(user, {
      _id: userId,
      name: PARITY_ROSTER[index].player,
      role: 1,
      password: '',
    });
    const actor = actors[index];
    assert.equal(actor._id, actorId);
    assert.equal(actor.name, PARITY_ROSTER[index].name);
    assert.equal(actor.type, 'character');
    assert.equal(actor.img, 'icons/svg/mystery-man.svg');
    assert.deepEqual(actor.system.tools.smith, { value: 1, ability: 'dex' }, actor.name);
    assert.deepEqual(actor.ownership, { default: 0, [userId]: 3 }, actor.name);
  }
  assert.deepEqual(
    calls.links[0],
    roster.map(({ userId, actorId }) => ({ _id: userId, character: actorId }))
  );
});

test('the parity roster fails loudly when Foundry creates fewer documents', async () => {
  installFoundryEnv();
  const { seed } = await shippedSeedRoster();
  rosterDocuments({ shortUsers: 1 });
  await assert.rejects(seed(), /seeded 34 users of 35/);
  const calls = rosterDocuments({ shortActors: 1 });
  await assert.rejects(seed(), /seeded 34 actors of 35/);
  assert.equal(calls.links.length, 0, 'no character is linked');
});

test('the parity roster names the prototype’s characters beside Akra, no player a join match', async () => {
  const { PARITY_ROSTER } = await import('../scripts/foundry-smoke/parity/world.mjs');
  const names = PARITY_ROSTER.map((entry) => entry.name);
  assert.deepEqual(names, [
    'Brannoc Ironhand',
    'Tamsin Reed',
    'Wren Ashby',
    'Ildri Vasker',
    'Corvin Hale',
    'Marta Quill',
    'Oswin Pell',
    'Sela Duskwater',
    'Torin Blackbriar',
    'Nessa Thorn',
    'Bram Holloway',
    'Yara Coldbrook',
    'Fenn Marlow',
    'Dagny Ironsong',
    'Lio Sandral',
    'Petra Vane',
    'Rook Ellery',
    'Sunniva Gale',
    'Tobias Wick',
    'Ulla Brandt',
    'Vesna Kell',
    'Wilmer Oakes',
    'Xan Merrow',
    'Ysolde Fairweather',
    'Zeke Harrow',
    'Agna Rill',
    'Bastian Crowe',
    'Cerys Penhallow',
    'Dorian Slate',
    'Elin Morrow',
    'Gideon Ashcombe',
    'Hesper Lowe',
    'Ivo Brightwater',
    'Jorunn Skarde',
    'Kasimir Dane',
  ]);
  const sorted = [...names, 'Akra'].toSorted((a, b) => a.localeCompare(b));
  assert.equal(new Set(sorted).size, 36, 'with Akra, 36 distinct characters');
  assert.deepEqual(
    sorted.slice(0, 6).map((name) => name.split(' ', 1)[0]),
    ['Agna', 'Akra', 'Bastian', 'Bram', 'Brannoc', 'Cerys']
  );
  const players = PARITY_ROSTER.map((entry) => entry.player);
  assert.equal(new Set(players).size, 35, 'each player is a distinct user');
  // The join form matches a user label by substring either way, as `matchTarget` does.
  for (const player of players) {
    const name = player.trim().toLowerCase();
    assert.ok(name.length > 0, 'every character has a player');
    for (const user of ['gamemaster', 'akra’s player']) {
      assert.ok(!user.includes(name) && !name.includes(user), `${player} matches ${user}`);
    }
  }
});

/** The values of `list` that appear more than once. */
const repeated = (list) => list.filter((value, index) => list.indexOf(value) !== index);

/** `fn` as `page.evaluate` ships it: rebuilt from its source text, no module scope. */
const shipped = (fn) => new Function(`return (${String(fn)});`)();

const PARITY_KIT = [
  ['steel', 2],
  ['charcoal', 3],
  ['hammer', 1],
];

/**
 * Every seed the capture runs, shipped as source text, against `forgecraftWorld` with `User` and
 * `Actor` recording into the same `calls`; answers the seeds' returns, pinned ids and `calls`.
 */
async function seedEverything(options = {}) {
  const world = await forgecraftWorld(options);
  const user = world.recorded('User', (data) => ({
    ...data,
    id: data._id,
    update: async () => {},
  }));
  const actor = world.recorded('Actor');
  Object.assign(globalThis, {
    CONST: { USER_ROLES: { PLAYER: 1 }, DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } },
    User: { createDocuments: user, updateDocuments: world.recorded('UserUpdate') },
    Actor: {
      create: async (data, opts) => (await actor([data], opts))[0],
      createDocuments: actor,
    },
  });
  const worldSeeds = await import('../scripts/foundry-smoke/parity/world.mjs');
  const forge = await import('../scripts/foundry-smoke/parity/seed.mjs');
  const names = { actorName: 'Akra', userName: 'Akra’s player' };
  const ids = {
    crafter: worldSeeds.crafterIds(names),
    forge: forge.forgecraftIds(PARITY_KIT),
    other: worldSeeds.otherSystemIds(),
    roster: worldSeeds.pinRoster(worldSeeds.PARITY_ROSTER),
  };
  const crafter = await shipped(worldSeeds.seedCrafter)({ ...names, ids: ids.crafter });
  const built = await shipped(forge.buildForgecraft)({
    actorId: crafter.actorId,
    kit: PARITY_KIT,
    ids: ids.forge,
  });
  await shipped(worldSeeds.seedOtherSystems)({ actorId: crafter.actorId, ids: ids.other });
  await shipped(worldSeeds.seedRoster)({ roster: ids.roster });
  const creates = world.calls.filter((call) => call.type !== 'UserUpdate');
  return { world, ids, crafter, built, creates };
}

/** Each created payload as `{ type, _id, name }`, in call order. */
const createdPayloads = (creates) =>
  creates.flatMap(({ type, list }) => list.map(({ _id, name }) => ({ type, _id, name })));

test('every seeded document carries a unique pinned id, the same on every run, and a unique name per type', async () => {
  const first = await seedEverything();
  const payloads = createdPayloads(first.creates);
  const ids = payloads.map((payload) => payload._id);
  assert.ok(ids.length > 0, 'the seeds create documents');
  for (const id of ids) assert.match(id, /^[A-Za-z0-9]{16}$/);
  assert.deepEqual(repeated(ids), [], 'no id repeats');
  for (const call of first.creates)
    assert.equal(call.options.keepId, true, `${call.type} keeps ids`);
  const types = new Set(payloads.map((payload) => payload.type));
  assert.ok(types.size >= 5, 'folders, items, users, actors and embedded items are all seeded');
  for (const type of types) {
    const names = payloads.filter((payload) => payload.type === type).map((p) => p.name);
    assert.deepEqual(repeated(names), [], `${type} names are unique`);
  }
  const duplicated = [...payloads, payloads.at(-1)];
  assert.notDeepEqual(repeated(duplicated.map((payload) => payload._id)), [], 'a repeat is seen');
  const second = await seedEverything();
  assert.deepEqual(
    createdPayloads(second.creates).map((payload) => payload._id),
    ids
  );
});

test('the seeds link documents by their pinned ids whichever order Foundry answers in', async () => {
  for (const reversed of [false, true]) {
    const { world, ids, crafter, built, creates } = await seedEverything({ reversed });
    const payloads = createdPayloads(creates);
    const named = (id) => payloads.find((payload) => payload._id === id).name;
    const components = new Map();
    for (const system of world.systemManager.getSystems()) {
      for (const component of system.components) components.set(component.id, component.name);
    }
    for (const [key, componentId] of Object.entries(built.componentIds)) {
      assert.equal(components.get(componentId), named(ids.forge.items[key]), `${key}, ${reversed}`);
    }
    const embedded = creates.filter((call) => call.type === `Item@${crafter.actorId}`);
    const given = embedded.flatMap((call) => call.list);
    const source = (id) => given.find((data) => data._id === id).flags.core.sourceId;
    for (const [index, [key]] of PARITY_KIT.entries()) {
      assert.equal(source(ids.forge.kit[index][0]), `Item.${ids.forge.items[key]}`, key);
    }
    for (const key of ['chalk', 'candle']) {
      assert.equal(source(ids.other.stacks[key]), `Item.${ids.other.items[key]}`, key);
    }
    const ward = world.recipeManager.getRecipes().find((recipe) => recipe.name === 'Bind a Ward');
    const wardInputs = ward.ingredientSets[0].ingredientGroups.map(
      (group) => group.options[0].match.componentId
    );
    assert.deepEqual(
      wardInputs.map((id) => components.get(id)),
      [named(ids.other.items.chalk), named(ids.other.items.candle)]
    );
    const actors = creates.flatMap((call) => (call.type === 'Actor' ? call.list : []));
    const owner = (actorId) => actors.find((data) => data._id === actorId).ownership;
    assert.equal(owner(ids.crafter.actor)[ids.crafter.user], 3, 'Akra is her player’s');
    for (const { userId, actorId } of ids.roster) assert.equal(owner(actorId)[userId], 3);
    const links = world.calls.find((call) => call.type === 'UserUpdate').list;
    assert.deepEqual(
      links,
      ids.roster.map(({ userId, actorId }) => ({ _id: userId, character: actorId }))
    );
  }
});
