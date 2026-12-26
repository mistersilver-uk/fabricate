/**
 * A component a gathering task consumes lists the task under "Required by", beside the recipes
 * that use it, so deleting the component shows the task among what it would break.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { get } from 'svelte/store';

import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { makeEssenceStoreHarness } from '../helpers/essenceFixtures.js';
import { makeWorldScopeStoreFake } from '../helpers/worldScopeStoreFixture.js';

test('a task consuming a component is listed under the component’s Required by', async () => {
  const harness = makeEssenceStoreHarness({ components: [] });
  const shippedGetSetting = harness.services.getSetting;
  const task = {
    id: 'task-fish',
    name: 'Fish',
    consumedRequirements: [
      { options: [{ quantity: 1, match: { type: 'component', componentId: 'bait' } }] },
    ],
  };
  harness.services.getSetting = (key) =>
    key === 'gatheringConfig'
      ? { systems: { sys1: { resolutionMode: 'd100', tasks: [task] } } }
      : shippedGetSetting(key);
  const scope = makeWorldScopeStoreFake([{ id: 'bait', name: 'Bait', originItemUuid: 'Item.b' }]);
  harness.services.getComponentScopeStore = () => scope.store;
  const store = createAdminStore(harness.services);
  await store.selectSystem('sys1');

  const entries = get(store.viewState).worldScope.component.entries;
  const bait = entries.find((entry) => entry.id === 'bait');
  assert.deepEqual(
    bait.requiredBy.map((reference) => [reference.kind, reference.id]),
    [['gathering', 'task-fish']]
  );
});
