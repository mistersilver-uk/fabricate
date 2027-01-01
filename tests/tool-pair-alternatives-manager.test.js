/** The manager's world Tool usage counts a recipe that names a Tool only in an all-of alternative. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { get } from 'svelte/store';

import { SETTING_KEYS } from '../src/config/settings.js';
import { createToolScopeStore } from '../src/systems/worldScopeStores.js';
import { createAdminStore } from '../src/ui/svelte/stores/adminStore.js';

import { createServices, makeSystem } from './helpers/adminStoreServices.js';

test('a world Tool named only in a recipe’s pair counts that recipe as using it', async () => {
  Object.assign(globalThis, {
    game: { user: { isGM: true }, system: { id: 'dnd5e' }, actors: [], fabricate: null },
    ui: { notifications: { warn() {}, error() {} } },
  });
  const tools = [{ id: 'forge' }, { id: 'anvil' }, { id: 'bellows' }];
  const system = makeSystem({ tools });
  const recipe = {
    id: 'r-blade',
    name: 'Blade',
    craftingSystemId: 'sys1',
    toolIds: [],
    toolAlternatives: [
      { id: 'heat', toolIds: ['forge'], allOf: [{ id: 'p', toolIds: ['anvil', 'bellows'] }] },
    ],
  };
  const settings = new Map([
    [SETTING_KEYS.TOOL_SCOPE, { entities: tools, defaults: {}, membership: {} }],
  ]);
  const toolScope = createToolScopeStore({
    getSetting: (key) => settings.get(key),
    setSetting: async (key, value) => settings.set(key, value),
  });
  toolScope.load();
  const store = createAdminStore(
    createServices(system, [recipe], [], {
      settings: { lastManagedCraftingSystem: 'sys1' },
      getToolScopeStore: () => toolScope,
    })
  );

  await store.refresh();

  const { worldScope } = get(store.viewState);
  const requiredBy = Object.fromEntries(
    worldScope.tool.entries.map((entry) => [entry.id, entry.requiredBy.map(({ id }) => id)])
  );
  assert.deepEqual(requiredBy, { forge: ['r-blade'], anvil: ['r-blade'], bellows: ['r-blade'] });
});
