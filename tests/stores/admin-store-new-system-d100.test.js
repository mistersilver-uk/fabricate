/**
 * A system made in the manager starts with its d100 attempt failing on a natural 1, and a failed
 * attempt spending its full stamina and no node: the real
 * manager stores the seed, a fresh manager reads it back, the manager's selected system shows it,
 * a refused write leaves nothing behind, and a system made any other way keeps no failure rule.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { get } from 'svelte/store';

import { FABRICATE_SETTINGS_NAMESPACE, SETTING_KEYS } from '../../src/config/settings.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';
import { hydrateSystems } from '../helpers/hydrateSystem.js';
import { makeSettingsSeam } from '../helpers/settings.js';

/** `game` and `foundry` over one settings seam; `refuse` names a key whose write throws. */
function installGlobals(seam, refuse = null) {
  let ids = 0;
  Object.assign(globalThis, {
    foundry: {
      utils: {
        randomID: () => `rid-${(ids += 1)}`,
        getProperty: () => undefined,
        deepClone: (value) => structuredClone(value),
      },
    },
    ui: { notifications: { info: () => {}, warn: () => {}, error: () => {} } },
    game: {
      user: { id: 'gm', isGM: true },
      system: { id: 'generic' },
      actors: [],
      settings: {
        get: (namespace, key) =>
          namespace === FABRICATE_SETTINGS_NAMESPACE ? seam.getSetting(key) : undefined,
        set: async (namespace, key, value) => {
          if (key === refuse) throw new Error('refused');
          return seam.setSetting(key, JSON.parse(JSON.stringify(value)));
        },
      },
    },
  });
}

const stored = (seam) => seam.getSetting(SETTING_KEYS.CRAFTING_SYSTEMS) ?? [];

/** A store over a real manager that holds `systems`, its settings in `seam`. */
async function openWorld(seam, systems = []) {
  const manager = await hydrateSystems(systems);
  const settings = { gatheringConfig: { systems: {} } };
  const store = createAdminStore(
    createServices(makeSystem(), [], [], {
      getCraftingSystemManager: () => manager,
      settings,
    })
  );
  return { manager, store, settings };
}

describe('a system made in the manager', () => {
  it('fails a d100 attempt on a natural 1, and reads so after a reload and when selected', async () => {
    const seam = makeSettingsSeam();
    installGlobals(seam);
    const { store, settings } = await openWorld(seam);
    const created = await store.createSystem();
    assert.ok(created?.id, 'the system was made');
    assert.equal(settings.gatheringConfig.systems[created.id]?.resolutionMode, 'd100');

    const reloaded = await hydrateSystems(stored(seam));
    assert.deepEqual(reloaded.getSystem(created.id).gatheringCraftingCheck.d100, {
      failureRule: 'natural1',
      failureBelow: 5,
    });
    await store.selectSystem(created.id);
    assert.deepEqual(get(store.viewState).selectedSystem.gatheringCraftingCheck.d100, {
      failureRule: 'natural1',
      failureBelow: 5,
    });
  });

  it('spends the full stamina and no node on a failed attempt, after a reload and when selected', async () => {
    const seam = makeSettingsSeam();
    installGlobals(seam);
    const { store, manager } = await openWorld(seam);
    const created = await store.createSystem();
    const imported = await manager.createSystem({ name: 'Imported' });
    const reloaded = await hydrateSystems(stored(seam));
    const { failureStamina, failureDepletesNode } = reloaded.getSystem(
      created.id
    ).gatheringCraftingCheck;
    assert.deepEqual([failureStamina, failureDepletesNode], ['full', false]);
    const other = reloaded.getSystem(imported.id).gatheringCraftingCheck;
    assert.ok(!('failureStamina' in other) && !('failureDepletesNode' in other), 'absent');
    await store.selectSystem(created.id);
    const selected = get(store.viewState).selectedSystem.gatheringCraftingCheck;
    assert.deepEqual([selected.failureStamina, selected.failureDepletesNode], ['full', false]);
  });

  it('leaves no system, mode or rule behind when its write is refused', async () => {
    const seam = makeSettingsSeam();
    installGlobals(seam, SETTING_KEYS.CRAFTING_SYSTEMS);
    const { manager, store, settings } = await openWorld(seam);
    await assert.rejects(store.createSystem(), /refused/);
    assert.deepEqual(manager.getSystems(), []);
    assert.deepEqual(stored(seam), []);
    assert.deepEqual(settings.gatheringConfig.systems, {});
  });

  it('is the only way a system starts with a rule: any other payload reads none', async () => {
    const seam = makeSettingsSeam();
    installGlobals(seam);
    const { manager } = await openWorld(seam);
    const made = await manager.createSystem({ name: 'Imported' });
    const reloaded = await hydrateSystems(stored(seam));
    assert.equal(reloaded.getSystem(made.id).gatheringCraftingCheck.d100.failureRule, 'none');
  });
});
