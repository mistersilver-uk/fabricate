/**
 * A gathering trigger's world effects survive the Checks Studio round trip: the draft clone
 * carries `stamina`, `depletesNode` and `forceEventId`, and the real manager's save keeps every
 * effect it validates, on every gathering slot. d100's rule block keeps its triggers and shifts.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CraftingSystemManager } from '../src/systems/CraftingSystemManager.js';
import {
  cloneD100Rule,
  cloneProgressiveCheck,
  cloneRoutedCheck,
  cloneSimpleCheck,
} from '../src/ui/svelte/apps/manager/checks/checkDraftClone.js';
import { GATHERING_DRAFT_SLOTS } from '../src/ui/svelte/apps/manager/checks/gathering/gatheringDraftSlots.js';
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

  it('d100: the clone carries its triggers and shift, and the save keeps them', async () => {
    const { manager, store } = await realStore();
    const face = { type: 'd100Face', operator: '>=', value: 95 };
    const authored = [
      { ...AUTHORED[0], condition: face, dropChanceShift: 20 },
      { ...AUTHORED[1], condition: face, outcome: 'failure' },
    ];
    const draft = cloneD100Rule({ failureRule: 'natural1', checkBreakage: { triggers: authored } });
    assert.equal(draft.failureRule, 'natural1');
    await store.saveGatheringCheckD100(cloneD100Rule(draft));
    const saved = manager.getSystem('sys1').gatheringCraftingCheck.d100;
    const kept = saved.checkBreakage.triggers;
    assert.deepEqual(
      kept.map(({ id, outcome, dropChanceShift }) => [id, outcome, dropChanceShift]),
      [
        ['refund', 'none', 20],
        ['spend', 'failure', undefined],
      ]
    );
    assert.deepEqual(effectsOf(kept), effectsOf(authored));
    // The staged d100 draft is the one the failure rule's save writes whole, triggers included.
    const staged = GATHERING_DRAFT_SLOTS.find((entry) => entry.key === 'gatheringD100');
    assert.deepEqual(staged.clone(saved).checkBreakage, cloneD100Rule(draft).checkBreakage);
    const emptied = cloneD100Rule({ checkBreakage: { triggers: [] } });
    assert.equal(emptied.checkBreakage, undefined, 'an emptied list leaves no block');
  });
});
