/** World component usage reaches a component named only by an All-of Alternative part or row. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { get } from 'svelte/store';

import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { makeEssenceStoreHarness } from '../helpers/essenceFixtures.js';
import { makeWorldScopeStoreFake } from '../helpers/worldScopeStoreFixture.js';

const part = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });

test('a component named only by an All-of part reaches requiredBy', async () => {
  const harness = makeEssenceStoreHarness({
    components: [],
    recipes: [
      {
        id: 'r-haft',
        name: 'Haft',
        craftingSystemId: 'sys1',
        ingredientSets: [
          {
            id: 's1',
            ingredientGroups: [
              { id: 'g1', options: [{ allOf: [part('ingot'), part('leather')] }] },
            ],
          },
        ],
        resultGroups: [],
      },
    ],
  });
  const scope = makeWorldScopeStoreFake([
    { id: 'ingot', name: 'Ingot' },
    { id: 'leather', name: 'Leather' },
  ]);
  harness.services.getComponentScopeStore = () => scope.store;
  const store = createAdminStore(harness.services);
  await store.selectSystem('sys1');

  const entries = get(store.viewState).worldScope.component.entries;
  const requiredBy = (id) => entries.find((entry) => entry.id === id)?.requiredBy ?? [];
  assert.deepEqual(
    requiredBy('leather').map((reference) => reference.id),
    ['r-haft']
  );
  assert.deepEqual(
    requiredBy('ingot').map((reference) => reference.id),
    ['r-haft']
  );
});

test('a component produced only by a result All-of row reaches producedBy', async () => {
  const row = (id, componentId) => ({ id, componentId, quantity: 1 });
  const harness = makeEssenceStoreHarness({
    components: [],
    recipes: [
      {
        id: 'r-hoard',
        name: 'Hoard',
        craftingSystemId: 'sys1',
        ingredientSets: [],
        resultGroups: [
          {
            id: 'rg1',
            results: [
              {
                id: 'pick',
                alternatives: [
                  { id: 'b', allOf: [row('b1', 'ingot'), row('b2', 'leather')] },
                  row('g', 'ingot'),
                ],
              },
            ],
          },
        ],
      },
    ],
  });
  const scope = makeWorldScopeStoreFake([
    { id: 'ingot', name: 'Ingot' },
    { id: 'leather', name: 'Leather' },
  ]);
  harness.services.getComponentScopeStore = () => scope.store;
  const store = createAdminStore(harness.services);
  await store.selectSystem('sys1');

  const entries = get(store.viewState).worldScope.component.entries;
  const producedBy = (id) => entries.find((entry) => entry.id === id)?.producedBy ?? [];
  assert.deepEqual(
    producedBy('leather').map((reference) => reference.id),
    ['r-hoard']
  );
});
