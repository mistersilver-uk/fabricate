/**
 * A Progressive gathering task's "Allow player result re-ordering" through the real
 * `createAdminStore`: the switch's off is stored as `false`, and its on, a `true` or the key
 * cleared as the Award steps tab clears it, stores no key, the default.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { GATHERING_SYSTEM_MODE_VERSION } from '../../src/systems/gatheringResolutionMode.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';

const { createAdminStore } = await import('../../src/ui/svelte/stores/adminStore.js');

const TASK = Object.freeze({
  id: 'task-hunt',
  name: 'Hunt',
  dropRows: [],
  resultGroups: [
    { id: 'steps', name: 'Steps', results: [{ id: 's1', componentId: 'ore', quantity: 1 }] },
  ],
});

describe('a Progressive task’s re-ordering switch through the admin store', () => {
  let gatheringConfig;
  let errors;

  async function loadStore() {
    const system = makeSystem({
      features: { gathering: true },
      components: [{ id: 'ore', name: 'Ore', difficulty: 3 }],
      gatheringCraftingCheck: {
        enabled: true,
        progressive: { rollFormula: '1d20', awardMode: 'equal' },
      },
    });
    const store = createAdminStore(
      createServices(system, [], [], {
        getSetting: (key) =>
          key === 'gatheringConfig' ? gatheringConfig : GATHERING_SYSTEM_MODE_VERSION,
        setSetting: async (key, value) => {
          if (key === 'gatheringConfig') gatheringConfig = structuredClone(value);
        },
        notify: {
          info: () => {},
          warn: () => {},
          error: (message) => {
            errors.push(message);
          },
        },
      })
    );
    await store.selectSystem('sys1');
    return store;
  }

  const saved = () => gatheringConfig.systems.sys1.tasks[0];
  const save = async (patch) => {
    const store = await loadStore();
    return store.updateGatheringLibraryTask('sys1', TASK.id, patch);
  };

  beforeEach(() => {
    Object.assign(globalThis, {
      foundry: { utils: { randomID: () => 'rid' } },
      game: { user: { isGM: true }, settings: { get: () => undefined, set: async () => {} } },
    });
    gatheringConfig = {
      systems: { sys1: { resolutionMode: 'progressive', tasks: [structuredClone(TASK)] } },
    };
    errors = [];
  });

  it('stores off as false, and on, written true or cleared, as no key', async () => {
    assert.equal(await save({ allowPlayerResultReorder: false }), true, errors.join('; '));
    assert.equal(saved().allowPlayerResultReorder, false);
    assert.equal(await save({ allowPlayerResultReorder: true }), true, errors.join('; '));
    assert.ok(!Object.hasOwn(saved(), 'allowPlayerResultReorder'), 'true is the default');
    assert.equal(await save({ allowPlayerResultReorder: false }), true);
    assert.equal(await save({ allowPlayerResultReorder: undefined }), true, errors.join('; '));
    assert.ok(!Object.hasOwn(saved(), 'allowPlayerResultReorder'), 'a cleared key stores none');
  });
});
