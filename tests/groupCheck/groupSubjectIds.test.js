/**
 * A group check's `subjectsOff` ids follow their subjects: a copy-mode import remaps them and
 * reports the ones the payload lacks (`import-export/spec.md` § Copy-mode identifier rebinding),
 * and a recipe or component delete prunes them in its system write (`data-models/spec.md`
 * § Group Check Settings).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFoundryEnv } from '../helpers/foundryEnv.js';

installFoundryEnv();

const { prepareForImport } = await import('../../src/systems/CraftingSystemExporter.js');
const { REFERENCE_KINDS } = await import('../../src/systems/importReferenceResolver.js');
const { deleteComponentSet, deleteRecipeSet } =
  await import('../../src/systems/manager/deleteCascades.js');
const { domainsForSystemFields } = await import('../../src/systems/invalidationDomains.js');
const { ESSENCE_FACTS, RECIPE_ITEM_FACTS } =
  await import('../../src/systems/manager/collaborators.js');

const ORE_SOURCE = 'Compendium.world.items.Item.ore';

function copyPayload() {
  return {
    system: {
      id: 'sys-1',
      name: 'Smithing',
      components: [
        { id: 'comp-ore', name: 'Ore', originItemUuid: ORE_SOURCE },
        { id: 'comp-coal', name: 'Coal' },
      ],
      craftingCheck: { group: { level: 'optional', subjectsOff: ['r-blade', 'r-ghost'] } },
      salvageCraftingCheck: {
        group: { level: 'optional', subjectsOff: ['comp-ore', 'comp-coal', 'comp-ghost'] },
      },
    },
    recipes: [
      { id: 'r-blade', name: 'Blade', craftingSystemId: '__SYSTEM_ID__' },
      { id: 'r-hilt', name: 'Hilt', craftingSystemId: '__SYSTEM_ID__' },
    ],
  };
}

test('a copy import remaps subjectsOff, and drops and reports an id the payload lacks', () => {
  const worldEntityIndex = {
    components: [{ id: 'world-ore', originItemUuid: ORE_SOURCE }],
    essences: [],
    tools: [],
  };
  const copy = prepareForImport(copyPayload(), 'copy', { worldEntityIndex });
  const blade = copy.recipes.find((recipe) => recipe.name === 'Blade');
  const coal = copy.system.components.find((entry) => entry.name === 'Coal');
  assert.notEqual(blade.id, 'r-blade');
  assert.notEqual(coal.id, 'comp-coal');
  assert.deepEqual(copy.system.craftingCheck.group.subjectsOff, [blade.id]);
  assert.deepEqual(copy.system.salvageCraftingCheck.group.subjectsOff, ['world-ore', coal.id]);

  const reported = copy.worldScopeReferences
    .filter((entry) => ['r-ghost', 'comp-ghost'].includes(entry.referenceValue))
    .map(({ kind, ownerType, ownerName, referenceValue, disposition }) => [
      kind,
      ownerType,
      ownerName,
      referenceValue,
      disposition,
    ]);
  assert.deepEqual(reported, [
    [REFERENCE_KINDS.RECIPE_LINK, 'unknown', copy.system.name, 'r-ghost', 'reported'],
    [REFERENCE_KINDS.COMPONENT_LINK, 'unknown', copy.system.name, 'comp-ghost', 'reported'],
  ]);
});

test('a copy import de-duplicates ids the remap lands on one id', () => {
  const payload = copyPayload();
  payload.system.components.push({ id: 'comp-ore-2', name: 'Ore 2', originItemUuid: ORE_SOURCE });
  payload.system.craftingCheck.group.subjectsOff = ['r-blade', 'r-blade'];
  payload.system.salvageCraftingCheck.group.subjectsOff = ['comp-ore', 'comp-ore-2'];
  const worldEntityIndex = {
    components: [{ id: 'world-ore', originItemUuid: ORE_SOURCE }],
    essences: [],
    tools: [],
  };
  const copy = prepareForImport(payload, 'copy', { worldEntityIndex });
  const ores = copy.system.components.filter((entry) => entry.name.startsWith('Ore'));
  const blade = copy.recipes.find((recipe) => recipe.name === 'Blade');
  assert.deepEqual(copy.system.craftingCheck.group.subjectsOff, [blade.id]);
  assert.deepEqual(copy.system.salvageCraftingCheck.group.subjectsOff, [
    ...new Set(ores.map((entry) => entry.id)),
  ]);
});

test('a copy import leaves a hand-edited group without a subjectsOff list alone', () => {
  const payload = copyPayload();
  delete payload.system.craftingCheck.group.subjectsOff;
  payload.system.salvageCraftingCheck.group.subjectsOff = 'comp-ore';
  const copy = prepareForImport(payload, 'copy', {
    worldEntityIndex: { components: [], essences: [], tools: [] },
  });
  assert.equal(Object.hasOwn(copy.system.craftingCheck.group, 'subjectsOff'), false);
  assert.equal(copy.system.salvageCraftingCheck.group.subjectsOff, 'comp-ore');
});

test('a copy import with no component list drops and reports the component ids', () => {
  const payload = copyPayload();
  delete payload.system.components;
  const copy = prepareForImport(payload, 'copy', {
    worldEntityIndex: { components: [], essences: [], tools: [] },
  });
  assert.deepEqual(copy.system.salvageCraftingCheck.group.subjectsOff, []);
  const reported = copy.worldScopeReferences
    .filter((entry) => entry.kind === REFERENCE_KINDS.COMPONENT_LINK)
    .map((entry) => entry.referenceValue);
  assert.deepEqual(reported, ['comp-ore', 'comp-coal', 'comp-ghost']);
});

test('a copy import without recipes or components drops every subjectsOff id', () => {
  const payload = copyPayload();
  payload.recipes = [];
  payload.system.components = [];
  const copy = prepareForImport(payload, 'copy', {
    worldEntityIndex: { components: [], essences: [], tools: [] },
  });
  assert.deepEqual(copy.system.craftingCheck.group.subjectsOff, []);
  assert.deepEqual(copy.system.salvageCraftingCheck.group.subjectsOff, []);
});

test('a keep import leaves subjectsOff as authored', () => {
  const kept = prepareForImport(copyPayload(), 'keep');
  assert.deepEqual(
    kept.system.craftingCheck.group.subjectsOff,
    copyPayload().system.craftingCheck.group.subjectsOff
  );
});

/** The collaborators `deleteRecipeSet` reaches, recording each system save. */
function recipeDeleteIo(recipes) {
  const saves = [];
  const notices = [];
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  return {
    saves,
    notices,
    io: {
      recipeManager: () => ({
        getRecipe: (id) => byId.get(id),
        deleteRecipes: async (ids) => ({ deleted: ids.length, recipeIds: ids }),
        cleanupOrphanedRecipeFlags: async () => {},
        notifyRecipesChanged: () => {},
      }),
      normalizeMembershipRecipeIds: (ids) => ids,
      saveSystems: async (change) => {
        saves.push({
          change,
          subjectsOff: [...change.put.craftingCheck.group.subjectsOff],
          recipeIds: change.put.recipeItemDefinitions?.map((definition) => [
            ...definition.recipeIds,
          ]),
        });
      },
      notifySystemsChanged: () => {
        notices.push('systems');
      },
    },
  };
}

function craftingSystem(subjectsOff, bookRecipeIds = null) {
  return {
    id: 'sys-1',
    membershipResolvesByRecipeIds: true,
    recipeItemDefinitions: bookRecipeIds ? [{ id: 'book', recipeIds: bookRecipeIds }] : [],
    craftingCheck: { group: { level: 'optional', subjectsOff } },
    salvageCraftingCheck: { group: { level: 'optional', subjectsOff: ['r1'] } },
  };
}

const includesAll = (domains, expected) => expected.every((domain) => domains.includes(domain));

test('a recipe delete saves the system with the id pruned when subjectsOff named it', async () => {
  const system = craftingSystem(['r1', 'r2']);
  const { io, saves, notices } = recipeDeleteIo([{ id: 'r1' }, { id: 'r3' }]);
  await deleteRecipeSet(io, system, ['r1', 'r3']);
  assert.equal(saves.length, 1);
  assert.deepEqual(saves[0].subjectsOff, ['r2']);
  assert.ok(includesAll(saves[0].change.domains, RECIPE_ITEM_FACTS));
  assert.ok(includesAll(saves[0].change.domains, domainsForSystemFields(['craftingCheck'])));
  assert.deepEqual(notices, ['systems']);
  assert.deepEqual(system.salvageCraftingCheck.group.subjectsOff, ['r1'], 'salvage is untouched');
});

test('a recipe delete that also rewrites a book saves once with both domain sets', async () => {
  const system = craftingSystem(['r1', 'r2'], ['r1', 'r4']);
  const { io, saves } = recipeDeleteIo([{ id: 'r1' }]);
  await deleteRecipeSet(io, system, ['r1']);
  assert.equal(saves.length, 1);
  assert.deepEqual(saves[0].subjectsOff, ['r2']);
  assert.deepEqual(saves[0].recipeIds, [['r4']]);
  assert.ok(includesAll(saves[0].change.domains, RECIPE_ITEM_FACTS));
  assert.ok(includesAll(saves[0].change.domains, domainsForSystemFields(['craftingCheck'])));
});

test('a recipe delete that rewrites only a book saves exactly the book domains', async () => {
  const system = craftingSystem(['r2'], ['r1', 'r4']);
  const { io, saves } = recipeDeleteIo([{ id: 'r1' }]);
  await deleteRecipeSet(io, system, ['r1']);
  assert.equal(saves.length, 1);
  assert.equal(saves[0].change.domains, RECIPE_ITEM_FACTS);
});

test('a group-only recipe delete saves without a book list and honours notifySystems', async () => {
  const system = craftingSystem(['r1']);
  delete system.recipeItemDefinitions;
  const { io, saves, notices } = recipeDeleteIo([{ id: 'r1' }]);
  await deleteRecipeSet(io, system, ['r1'], { notifySystems: false });
  assert.equal(saves.length, 1);
  assert.deepEqual(saves[0].subjectsOff, []);
  assert.deepEqual(notices, []);
});

test('a recipe delete does not save the system when subjectsOff is unchanged', async () => {
  const system = craftingSystem(['r2']);
  const { io, saves, notices } = recipeDeleteIo([{ id: 'r1' }]);
  await deleteRecipeSet(io, system, ['r1']);
  assert.deepEqual(saves, []);
  assert.deepEqual(notices, []);
  assert.deepEqual(system.craftingCheck.group.subjectsOff, ['r2']);
});

test('a failed recipe delete save restores subjectsOff', async () => {
  const system = craftingSystem(['r1', 'r2']);
  const { io } = recipeDeleteIo([{ id: 'r1' }]);
  io.saveSystems = async () => {
    throw new Error('write refused');
  };
  await assert.rejects(deleteRecipeSet(io, system, ['r1']), { message: 'write refused' });
  assert.deepEqual(system.craftingCheck.group.subjectsOff, ['r1', 'r2']);
});

test('a failed save restores both the book and subjectsOff', async () => {
  const system = craftingSystem(['r1', 'r2'], ['r1', 'r4']);
  const { io, notices } = recipeDeleteIo([{ id: 'r1' }]);
  io.saveSystems = async () => {
    throw new Error('write refused');
  };
  await assert.rejects(deleteRecipeSet(io, system, ['r1']), { message: 'write refused' });
  assert.deepEqual(system.craftingCheck.group.subjectsOff, ['r1', 'r2']);
  assert.deepEqual(system.recipeItemDefinitions[0].recipeIds, ['r1', 'r4']);
  assert.deepEqual(notices, []);
});

/** A component delete over `system`, recording each system save. */
async function deleteComponents(system, ids) {
  const saves = [];
  const io = {
    getSystem: () => system,
    stripComponentsFromRecipes: async () => ({ recipesUpdated: 0, recipesDisabled: 0 }),
    cleanupSalvageRunsForComponent: async () => {},
    saveSystems: async (change) => {
      saves.push({ change, put: structuredClone(change.put) });
    },
    persistedSystems: () => null,
  };
  await deleteComponentSet(io, 'sys-1', ids);
  return saves;
}

const componentSystem = (salvageCraftingCheck) => ({
  id: 'sys-1',
  components: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }],
  essenceDefinitions: [],
  craftingCheck: { group: { level: 'optional', subjectsOff: ['c1'] } },
  ...(salvageCraftingCheck && { salvageCraftingCheck }),
});

test('a component delete prunes subjectsOff in the system write it already makes', async () => {
  const system = componentSystem({ group: { level: 'optional', subjectsOff: ['c1', 'c3'] } });
  const saves = await deleteComponents(system, ['c1', 'c2']);
  assert.equal(saves.length, 1, 'one system write carries the prune');
  assert.deepEqual(saves[0].put.salvageCraftingCheck.group.subjectsOff, ['c3']);
  assert.ok(includesAll(saves[0].change.domains, ESSENCE_FACTS));
  assert.ok(includesAll(saves[0].change.domains, domainsForSystemFields(['salvageCraftingCheck'])));
  assert.deepEqual(saves[0].put.craftingCheck.group.subjectsOff, ['c1'], 'crafting is untouched');
});

test('a component delete that prunes nothing saves exactly the component domains', async () => {
  const shapes = [
    { group: { level: 'optional', subjectsOff: ['c3'] } },
    { group: { level: 'optional', subjectsOff: 'c1' } },
    { enabled: false },
    null,
  ];
  for (const salvageCraftingCheck of shapes) {
    const system = componentSystem(salvageCraftingCheck);
    const saves = await deleteComponents(system, ['c1']);
    assert.equal(saves[0].change.domains, ESSENCE_FACTS, JSON.stringify(salvageCraftingCheck));
    assert.deepEqual(saves[0].put.salvageCraftingCheck, salvageCraftingCheck ?? undefined);
  }
});
