/**
 * A gathering task's `toolAlternatives` through the store, library and runtime projections, and
 * every reader that lists or counts a task's Tools: each reads the groups beside `toolIds`.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { get } from 'svelte/store';

import { buildEnvironmentCompositionViewModel } from '../src/ui/model/environmentComposition.js';
import { InventoryListingBuilder } from '../src/ui/presenters/InventoryListingBuilder.js';
import { createAdminStore } from '../src/ui/svelte/stores/adminStore.js';

import { createServices, makeSystem } from './helpers/adminStoreServices.js';
import { projectGatheringTask } from './helpers/gatheringTaskProjections.js';

const GROUPS = Object.freeze([{ id: 'dig', toolIds: ['pick', 'shovel'] }]);
const task = (overrides = {}) => ({ id: 'task-dig', name: 'Dig', toolIds: [], ...overrides });

test('every projection keeps a task’s groups, trimmed and deduped, dropping an empty one', async () => {
  const raw = task({
    toolAlternatives: [
      { id: 'dig', toolIds: [' pick ', 'shovel', 'pick'] },
      { id: 'empty', toolIds: [] },
    ],
  });

  const projected = await projectGatheringTask(raw);

  for (const [name, projection] of Object.entries(projected)) {
    assert.deepEqual(projection.toolAlternatives, GROUPS, name);
  }
});

test('a task with no groups, absent or empty, carries no field in any projection', async () => {
  const absent = await projectGatheringTask(task());
  const empty = await projectGatheringTask(task({ toolAlternatives: [] }));

  for (const [name, projection] of Object.entries(absent)) {
    assert.equal('toolAlternatives' in projection, false, name);
    assert.deepEqual(empty[name], projection, name);
  }
});

test('a Tool’s "Required for" lists a task that names it only in a group', () => {
  const system = {
    id: 'sys-1',
    name: 'Mining',
    components: [{ id: 'c-shovel', name: 'Shovel', img: null, tags: [], essences: {} }],
    tools: [{ id: 'shovel', componentId: 'c-shovel' }],
  };
  const builder = new InventoryListingBuilder({
    recipeManager: { getRecipes: () => [] },
    craftingSystemManager: { getSystems: () => [system] },
    localize: (key) => key,
    nowWorldTime: () => 1,
    getGatheringTasksForSystem: () => [task({ img: 'icons/dig.webp', toolAlternatives: GROUPS })],
  });

  const listing = builder.buildListing({
    craftingActor: { id: 'a1', name: 'Akra', items: [{ name: 'Shovel', system: { quantity: 1 } }] },
  });

  const row = listing.rows.find(
    (entry) => entry.componentId === 'c-shovel' && !entry.isEssenceSource
  );
  assert.deepEqual(
    row.requiredFor.map((entry) => entry.name),
    ['Dig']
  );
});

test('the environment’s required-Tool count includes each group member once', () => {
  const config = {
    systems: { 'sys-1': { tasks: [task({ toolIds: ['pick'], toolAlternatives: GROUPS })] } },
  };

  const model = buildEnvironmentCompositionViewModel(
    {
      id: 'env',
      craftingSystemId: 'sys-1',
      compositionMode: 'manual',
      enabledTaskIds: ['task-dig'],
    },
    { gatheringConfig: () => config }
  );

  assert.equal(model.tasks[0].runtimeState, 'available');
  assert.equal(model.counts.requiredTools, 2);
});

test('the rules editor rail lists a task under each Tool its group names', async () => {
  Object.assign(globalThis, {
    game: { user: { isGM: true }, system: { id: 'dnd5e' }, actors: [], fabricate: null },
    ui: { notifications: { warn() {}, error() {} } },
  });
  const system = makeSystem({
    features: { gathering: true },
    tools: [{ id: 'pick' }, { id: 'shovel' }],
  });
  const gatheringConfig = { systems: { sys1: { tasks: [task({ toolAlternatives: GROUPS })] } } };
  const store = createAdminStore(
    createServices(system, [], [], {
      settings: { lastManagedCraftingSystem: 'sys1', gatheringConfig },
    })
  );

  await store.refresh();

  const { toolRequiredFor } = get(store.viewState);
  for (const toolId of ['pick', 'shovel']) {
    assert.deepEqual(
      toolRequiredFor[toolId].map((entry) => entry.id),
      ['task-dig'],
      toolId
    );
  }
});
