/**
 * The admin store's gathering-mode readers: task validation and the world-scope production leg
 * both resolve a stored task in its system's mode, and in a world past the gathering-mode version.
 * Below the version a system with no stored mode has none: it produces nothing and validates
 * neither half, whatever mode its task authored.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { get } from 'svelte/store';

import { GATHERING_SYSTEM_MODE_VERSION as AT } from '../../src/systems/gatheringResolutionMode.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { makeEssenceStoreHarness } from '../helpers/essenceFixtures.js';
import { makeWorldScopeStoreFake } from '../helpers/worldScopeStoreFixture.js';

const COMPONENTS = [
  { id: 'ingot', name: 'Iron Ingot', originItemUuid: 'Item.ingot' },
  { id: 'coal', name: 'Coal', originItemUuid: 'Item.coal' },
];
// A straight task authoring drops and a result group: the mode decides which one it produces.
const TASK = {
  id: 'task-forage',
  name: 'Forage',
  resolutionMode: 'straight',
  dropRows: [{ id: 'drop-1', componentId: 'ingot', quantity: 1, dropRate: 50 }],
  resultGroups: [
    { id: 'rg', name: 'Coal', results: [{ id: 'r', componentId: 'coal', quantity: 1 }] },
  ],
};

async function openStore({ slice = {}, version = null } = {}) {
  const harness = makeEssenceStoreHarness({ components: COMPONENTS });
  const shipped = harness.services.getSetting;
  const config = { systems: { sys1: { tasks: [structuredClone(TASK)], ...slice } } };
  harness.services.getSetting = (key) => {
    if (key === 'gatheringConfig') return structuredClone(config);
    if (key === 'migrationVersion') return version;
    return shipped(key);
  };
  harness.services.getComponentScopeStore = () => makeWorldScopeStoreFake(COMPONENTS).store;
  const store = createAdminStore(harness.services);
  await store.selectSystem('sys1');
  return store;
}

// Which authored half the validator demands under each branch: drop rows, a result group, neither.
const DEMANDS = {
  straight: [false, true],
  d100: [true, false],
  routed: [false, false],
  none: [false, false],
};
const PRODUCES = { straight: ['coal'], d100: ['ingot'], routed: ['coal'], none: [] };

// Each case: the store options and the branch the task then resolves and validates in.
const CASES = [
  ['no stored mode, no world version', {}, 'none'],
  ['a stored d100 system', { slice: { resolutionMode: 'd100' } }, 'd100'],
  ['a stored routed system', { slice: { resolutionMode: 'routed' } }, 'routed'],
  ['no stored mode, world below the version', { version: '1.37.0' }, 'none'],
  ['no stored mode, world at the version', { version: AT }, 'd100'],
  [
    'an invalid stored mode, world above the version',
    { version: '3.0.0', slice: { resolutionMode: 'bogus' } },
    'd100',
  ],
];

for (const [label, options, branch] of CASES) {
  test(`the store reads the task in its resolved mode: ${label}`, async () => {
    const store = await openStore(options);
    const entries = get(store.viewState).worldScope.component.entries;
    const producers = entries
      .filter((entry) => entry.producedBy.some((reference) => reference.id === TASK.id))
      .map((entry) => entry.id);
    assert.deepEqual(producers, PRODUCES[branch], 'production leg');
    const task = get(store.viewState).gatheringConfig.systems.sys1.tasks[0];
    const fails = (draft) => store.validateGatheringLibraryTask(draft).errors.length > 0;
    assert.deepEqual(
      [fails({ ...task, dropRows: [] }), fails({ ...task, resultGroups: [] })],
      DEMANDS[branch],
      'validation'
    );
  });
}
