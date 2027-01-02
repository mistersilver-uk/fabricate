/**
 * A group check's `subjectsOff` ids follow their subjects: a copy-mode import remaps them and
 * reports the ones the payload lacks, and a recipe or component delete prunes them in its system
 * write (`import-export/spec.md` § Copy-mode identifier rebinding, § Group Subject Ids on Delete).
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
    .map(({ kind, referenceValue, disposition }) => [kind, referenceValue, disposition]);
  assert.deepEqual(reported, [
    [REFERENCE_KINDS.RECIPE_LINK, 'r-ghost', 'reported'],
    [REFERENCE_KINDS.COMPONENT_LINK, 'comp-ghost', 'reported'],
  ]);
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
        saves.push({ change, subjectsOff: [...change.put.craftingCheck.group.subjectsOff] });
      },
      notifySystemsChanged: () => {
        notices.push('systems');
      },
    },
  };
}

function craftingSystem(subjectsOff) {
  return {
    id: 'sys-1',
    recipeItemDefinitions: [],
    craftingCheck: { group: { level: 'optional', subjectsOff } },
  };
}

test('a recipe delete saves the system with the id pruned when subjectsOff named it', async () => {
  const system = craftingSystem(['r1', 'r2']);
  const { io, saves, notices } = recipeDeleteIo([{ id: 'r1' }, { id: 'r3' }]);
  await deleteRecipeSet(io, system, ['r1', 'r3']);
  assert.equal(saves.length, 1);
  assert.deepEqual(saves[0].subjectsOff, ['r2']);
  for (const domain of domainsForSystemFields(['craftingCheck'])) {
    assert.ok(saves[0].change.domains.includes(domain), domain);
  }
  assert.deepEqual(notices, ['systems']);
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
  await assert.rejects(deleteRecipeSet(io, system, ['r1']));
  assert.deepEqual(system.craftingCheck.group.subjectsOff, ['r1', 'r2']);
});

test('a component delete prunes subjectsOff in the system write it already makes', async () => {
  const system = {
    id: 'sys-1',
    components: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }],
    essenceDefinitions: [],
    salvageCraftingCheck: { group: { level: 'optional', subjectsOff: ['c1', 'c3'] } },
  };
  const saves = [];
  const io = {
    getSystem: () => system,
    stripComponentsFromRecipes: async () => ({ recipesUpdated: 0, recipesDisabled: 0 }),
    cleanupSalvageRunsForComponent: async () => {},
    saveSystems: async (change) => {
      saves.push({ change, subjectsOff: [...change.put.salvageCraftingCheck.group.subjectsOff] });
    },
    persistedSystems: () => null,
  };
  await deleteComponentSet(io, 'sys-1', ['c1', 'c2']);
  assert.equal(saves.length, 1, 'one system write carries the prune');
  assert.deepEqual(saves[0].subjectsOff, ['c3']);
  for (const domain of domainsForSystemFields(['salvageCraftingCheck'])) {
    assert.ok(saves[0].change.domains.includes(domain), domain);
  }
});
