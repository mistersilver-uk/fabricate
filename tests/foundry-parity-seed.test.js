/**
 * The parity capture's seeded Ritual Circle, run through the real crafting managers with Foundry's
 * documents stubbed: G22 records its Crafting › Validation report as clean (issue 3205), which
 * holds only while `evaluateSystemValidation` finds no issue of any severity there. Forgecraft's
 * relative check and its G16 variants draw a difficulty and name only tiers they have (issue 3210).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

/** Install the managers and the Item, Actor and uuid globals `seedOtherSystems` reaches. */
async function seedWorld() {
  installFoundryEnv();
  const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
  const { RecipeManager } = await import('../src/systems/RecipeManager.js');
  const pair = {};
  pair.recipeManager = new RecipeManager({ getCraftingSystemManager: () => pair.systemManager });
  pair.systemManager = new CraftingSystemManager(pair.recipeManager);
  const items = new Map();
  const item = (data) => {
    const uuid = `Item.parity${items.size + 1}`;
    const made = { ...data, id: uuid.slice(5), uuid, toObject: () => structuredClone(data) };
    items.set(uuid, made);
    return made;
  };
  Object.assign(globalThis, {
    Item: { createDocuments: async (list) => list.map(item) },
    fromUuid: async (uuid) => items.get(uuid) ?? null,
    fromUuidSync: (uuid) => items.get(uuid) ?? null,
  });
  Object.assign(globalThis.game, {
    documentTypes: { Item: ['base', 'loot'] },
    actors: Object.assign([], { get: () => ({ createEmbeddedDocuments: async () => [] }) }),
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
  const { seedOtherSystems } = await import('../scripts/foundry-smoke/parity/world.mjs');
  const { evaluateSystemValidation } = await import('../src/systems/systemValidation.js');
  const { ritualId, wardRecipeId } = await seedOtherSystems({ actorId: 'akra' });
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

/** Forgecraft as `buildForgecraft` seeds it, with the folder, prerequisite store and actor stubbed. */
async function seedForgecraft() {
  const { systemManager, recipeManager } = await seedWorld();
  Object.assign(globalThis, { Folder: { create: async () => ({ id: 'folder' }) } });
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
  const { buildForgecraft } = await import('../scripts/foundry-smoke/parity/seed.mjs');
  const { systemId, componentIds } = await buildForgecraft({ actorId: 'akra', kit: [] });
  const system = systemManager.getSystem(systemId);
  const recipes = recipeManager.getRecipes({ craftingSystemId: systemId });
  return { system, recipes, componentIds, recipeManager };
}

test('each broken Parity recipe is two steps, with its fault where step 1 puts it (issue 3211)', async () => {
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
    ['bounds', null, 'iterativeStartOutOfBounds'],
    ['missing', 0, 'iterativeUnknownCounter'],
    ['nothing', 1, 'iterativeFinalStepProducesNothing'],
  ]);
});

test('every broken-recipe parity row names a seeded broken recipe (issue 3211)', async () => {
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

test('the seeded Forgecraft check and every G16 variant are relative, at their tier counts (issue 3210)', async () => {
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
  assert.equal(smelt.check, 'roll', 'G12 opens an action that rolls the check');
});

test('G16e/f read Akra’s Strength score as their character value (issue 3210)', async () => {
  installFoundryEnv();
  const created = [];
  Object.assign(globalThis, {
    CONST: { USER_ROLES: { PLAYER: 1 }, DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } },
    User: { createDocuments: async () => [{ id: 'player', update: async () => {} }] },
    Actor: {
      create: async (data) => {
        created.push(data);
        return { id: 'akra' };
      },
    },
  });
  const { seedCrafter } = await import('../scripts/foundry-smoke/parity/world.mjs');
  await seedCrafter({ actorName: 'Akra', userName: 'Player' });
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

test('Forgecraft holds Shape and Fit per recipe from 0, unbounded above, on every step (issue 3209)', async () => {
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

/**
 * `User` and `Actor` stubs that record each documents call and answer ids, `short` fewer. They
 * answer in input order, or `shuffled` as Foundry may, the ids still those of the input index.
 */
function rosterDocuments({ shortUsers = 0, shortActors = 0, shuffled = false } = {}) {
  const calls = { users: [], actors: [], links: [] };
  const recorded =
    (into, prefix, short = 0) =>
    async (list) => {
      into.push(list);
      const made = list.map((data, index) => ({ ...data, id: `${prefix}${index}` }));
      return (shuffled ? made.toReversed() : made).slice(0, made.length - short);
    };
  Object.assign(globalThis, {
    CONST: { USER_ROLES: { PLAYER: 1 }, DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } },
    User: {
      createDocuments: recorded(calls.users, 'user', shortUsers),
      updateDocuments: recorded(calls.links, 'link'),
    },
    Actor: { createDocuments: recorded(calls.actors, 'actor', shortActors) },
  });
  return calls;
}

/** `seedRoster` as `page.evaluate` ships it: rebuilt from its source text, no module scope. */
async function shippedSeedRoster() {
  const { PARITY_ROSTER, seedRoster } = await import('../scripts/foundry-smoke/parity/world.mjs');
  const shipped = new Function(`return (${String(seedRoster)});`)();
  return { PARITY_ROSTER, seed: () => shipped({ roster: PARITY_ROSTER }) };
}

test('the parity roster seeds 35 owned characters for 35 players in one call each (issue 3209)', async () => {
  installFoundryEnv();
  const calls = rosterDocuments();
  const { PARITY_ROSTER, seed } = await shippedSeedRoster();
  const { userIds, actorIds } = await seed();
  assert.deepEqual([calls.users.length, calls.actors.length, calls.links.length], [1, 1, 1]);
  const [users] = calls.users;
  const [actors] = calls.actors;
  assert.equal(users.length, 35);
  assert.equal(actors.length, 35);
  assert.deepEqual([userIds.length, actorIds.length], [35, 35]);
  for (const [index, user] of users.entries()) {
    assert.deepEqual(user, { name: PARITY_ROSTER[index].player, role: 1, password: '' });
    const actor = actors[index];
    assert.equal(actor.name, PARITY_ROSTER[index].name);
    assert.equal(actor.type, 'character');
    assert.equal(actor.img, 'icons/svg/mystery-man.svg');
    assert.deepEqual(actor.system.tools.smith, { value: 1, ability: 'dex' }, actor.name);
    assert.deepEqual(actor.ownership, { default: 0, [`user${index}`]: 3 }, actor.name);
  }
  assert.deepEqual(
    calls.links[0],
    users.map((_, index) => ({ _id: `user${index}`, character: `actor${index}` }))
  );
});

test('the parity roster links each player to their own character when Foundry answers out of order (issue 3211)', async () => {
  installFoundryEnv();
  const calls = rosterDocuments({ shuffled: true });
  const { PARITY_ROSTER, seed } = await shippedSeedRoster();
  await seed();
  const [actors] = calls.actors;
  for (const [index, actor] of actors.entries()) {
    assert.deepEqual(actor.ownership, { default: 0, [`user${index}`]: 3 }, actor.name);
  }
  assert.deepEqual(
    calls.links[0].toSorted((left, right) => left._id.localeCompare(right._id)),
    PARITY_ROSTER.map((_, index) => ({ _id: `user${index}`, character: `actor${index}` })).toSorted(
      (left, right) => left._id.localeCompare(right._id)
    ),
    'each user holds the actor created from their own roster row'
  );
});

test('the parity roster fails loudly when Foundry creates fewer documents (issue 3209)', async () => {
  installFoundryEnv();
  const { seed } = await shippedSeedRoster();
  rosterDocuments({ shortUsers: 1 });
  await assert.rejects(seed(), /seeded 34 users of 35/);
  const calls = rosterDocuments({ shortActors: 1 });
  await assert.rejects(seed(), /seeded 34 actors of 35/);
  assert.equal(calls.links.length, 0, 'no character is linked');
});

test('the parity roster names the prototype’s characters beside Akra, no player a join match (issue 3209)', async () => {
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
