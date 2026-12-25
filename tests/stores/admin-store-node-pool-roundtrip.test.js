/**
 * A task's node pool through the real `createAdminStore`: the pool Add node pool writes, saved and
 * reloaded, then left as it was when the system's defaults change; and a stored interval of 0
 * kept byte for byte through an unrelated save.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { newPoolFromDefaults } from '../../src/systems/gatheringNodeConfig.js';
import { GATHERING_SYSTEM_MODE_VERSION } from '../../src/systems/gatheringResolutionMode.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';

const { createAdminStore } = await import('../../src/ui/svelte/stores/adminStore.js');

const DEFAULTS = Object.freeze({
  max: 6,
  depletionTiming: 'onSuccess',
  respawn: { policy: 'overTime', gainMode: 'refill', intervalUnit: 'hours', intervalAmount: 12 },
});
const TASK = Object.freeze({ id: 'task-ore', name: 'Mine ore', dropRows: [] });

describe('a task node pool through the admin store', () => {
  let gatheringConfig;

  async function loadStore() {
    const store = createAdminStore(
      createServices(makeSystem({ features: { gathering: true } }), [], [], {
        getSetting: (key) =>
          key === 'gatheringConfig' ? gatheringConfig : GATHERING_SYSTEM_MODE_VERSION,
        setSetting: async (key, value) => {
          if (key === 'gatheringConfig') gatheringConfig = structuredClone(value);
        },
        notify: { info: () => {}, warn: () => {}, error: () => {} },
      })
    );
    await store.selectSystem('sys1');
    return store;
  }
  const savedTask = () => gatheringConfig.systems.sys1.tasks[0];
  const withTask = (task) => ({
    systems: {
      sys1: {
        resolutionMode: 'd100',
        economy: { nodes: { enabled: true, defaults: structuredClone(DEFAULTS) } },
        tasks: [structuredClone(task)],
      },
    },
  });

  beforeEach(() => {
    Object.assign(globalThis, {
      foundry: { utils: { randomID: () => 'rid' } },
      game: { user: { isGM: true }, settings: { get: () => undefined, set: async () => {} } },
    });
    gatheringConfig = withTask(TASK);
  });

  it('saves the copied pool, reloads it, and keeps it when the defaults change', async () => {
    let store = await loadStore();
    const added = newPoolFromDefaults(gatheringConfig.systems.sys1.economy.nodes.defaults);
    assert.equal(await store.updateGatheringLibraryTask('sys1', TASK.id, { nodes: added }), true);
    const saved = structuredClone(savedTask().nodes);
    assert.equal(saved.max, 6);
    assert.equal(saved.respawn.gainMode, 'refill');

    gatheringConfig.systems.sys1.economy.nodes.defaults = { max: 1, respawn: { policy: 'manual' } };
    store = await loadStore();
    assert.equal(
      await store.updateGatheringLibraryTask('sys1', TASK.id, { name: 'Mine rich ore' }),
      true
    );
    assert.deepEqual(savedTask().nodes, saved, 'the task keeps its own copy');
  });

  it('keeps a stored interval of 0 byte for byte through an unrelated save', async () => {
    const nodes = {
      enabled: true,
      max: 3,
      current: 3,
      depletionTiming: 'onStart',
      respawn: {
        policy: 'overTime',
        gainMode: 'guaranteed',
        intervalUnit: 'days',
        intervalAmount: 0,
      },
    };
    gatheringConfig = withTask({ ...TASK, nodes });
    let store = await loadStore();
    assert.equal(
      await store.updateGatheringLibraryTask('sys1', TASK.id, { name: 'Mine rich ore' }),
      true
    );
    const once = JSON.stringify(savedTask().nodes);
    assert.equal(savedTask().nodes.respawn.intervalAmount, 0);
    store = await loadStore();
    assert.equal(
      await store.updateGatheringLibraryTask('sys1', TASK.id, { name: 'Mine ore' }),
      true
    );
    assert.equal(JSON.stringify(savedTask().nodes), once);
  });
});
