/**
 * A gathering trigger's world effects survive the Checks Studio round trip: the draft clone
 * carries `stamina`, `depletesNode` and `forceEventId`, and the real manager's save keeps every
 * effect it validates, on every gathering slot.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CraftingSystemManager } from '../src/systems/CraftingSystemManager.js';
import {
  cloneProgressiveCheck,
  cloneRoutedCheck,
  cloneSimpleCheck,
} from '../src/ui/svelte/apps/manager/checks/checkDraftClone.js';
import { createAdminStore } from '../src/ui/svelte/stores/adminStore.js';

import { createServices } from './helpers/adminStoreServices.js';

const SLOTS = [
  ['simple', cloneSimpleCheck, 'saveGatheringCheckSimple'],
  ['routed', cloneRoutedCheck, 'saveGatheringCheckRouted'],
  ['progressive', cloneProgressiveCheck, 'saveGatheringCheckProgressive'],
];

const condition = { type: 'rollTotal', operator: '>=', value: 18 };
const trigger = (id, effects) => ({
  id,
  condition,
  outcome: 'none',
  breakTools: false,
  ...effects,
});
const AUTHORED = [
  trigger('refund', { stamina: { mode: 'refundAll' }, forceEventId: 'event-rockfall' }),
  trigger('spend', { stamina: { mode: 'change', amount: -2 }, depletesNode: true }),
];

async function realStore() {
  Object.assign(globalThis, {
    foundry: { utils: { randomID: () => 'rid', deepClone: structuredClone } },
    game: {
      user: { id: 'gm', isGM: true },
      system: { id: 'generic' },
      actors: [],
      settings: { get: () => undefined, set: async () => {} },
    },
    ui: { notifications: { info() {}, warn() {}, error() {} } },
  });
  const manager = new CraftingSystemManager({ getRecipes: () => [], getRecipe: () => null });
  manager.initialized = true;
  manager.save = async () => {};
  const slot = { rollFormula: '1d20' };
  manager.systems.set(
    'sys1',
    manager._normalizeSystem({
      id: 'sys1',
      name: 'Effects',
      resolutionMode: 'simple',
      gatheringCraftingCheck: { simple: slot, routed: slot, progressive: slot },
    })
  );
  const store = createAdminStore(
    createServices(manager.getSystem('sys1'), [], [], { getCraftingSystemManager: () => manager })
  );
  await store.selectSystem('sys1');
  return { manager, store };
}

const effectsOf = (triggers) =>
  triggers.map(({ id, stamina, depletesNode, forceEventId }) => ({
    id,
    stamina,
    depletesNode,
    forceEventId,
  }));

describe('a gathering trigger keeps its world effects through clone and save', () => {
  for (const [slot, clone, save] of SLOTS) {
    it(`${slot}: the clone carries every effect and the save keeps them`, async () => {
      const { manager, store } = await realStore();
      const draft = clone(manager.getSystem('sys1').gatheringCraftingCheck[slot]);
      draft.checkBreakage = { triggers: structuredClone(AUTHORED) };
      const recloned = clone(draft);
      assert.deepEqual(
        recloned.checkBreakage.triggers.map(({ stamina, depletesNode, forceEventId }) => ({
          stamina,
          depletesNode,
          forceEventId,
        })),
        AUTHORED.map(({ stamina, depletesNode, forceEventId }) => ({
          stamina,
          depletesNode,
          forceEventId,
        })),
        'the clone carries each effect as authored'
      );
      await store[save](recloned);
      const saved = manager.getSystem('sys1').gatheringCraftingCheck[slot];
      assert.deepEqual(effectsOf(saved.checkBreakage.triggers), [
        {
          id: 'refund',
          stamina: { mode: 'refundAll' },
          depletesNode: undefined,
          forceEventId: 'event-rockfall',
        },
        {
          id: 'spend',
          stamina: { mode: 'change', amount: -2 },
          depletesNode: true,
          forceEventId: undefined,
        },
      ]);
      const reseeded = clone(saved);
      assert.deepEqual(
        effectsOf(reseeded.checkBreakage.triggers),
        effectsOf(saved.checkBreakage.triggers)
      );
    });
  }
});
