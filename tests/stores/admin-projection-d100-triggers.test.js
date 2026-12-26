/**
 * The manager's selected system carries d100's stored triggers beside its failure rule: the
 * Checks Studio builds its d100 draft from this view, so a view without them would list none and
 * a save of the failure rule would write them away.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { get } from 'svelte/store';

import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';
import { hydrateSystems } from '../helpers/hydrateSystem.js';

const TRIGGER = Object.freeze({
  id: 'hundred',
  condition: { type: 'd100Face', operator: '==', value: 100 },
  outcome: 'none',
  breakTools: false,
  tierStep: { mode: 'none', steps: 1, tierId: null },
  dropChanceShift: 20,
});

async function selected(d100) {
  Object.assign(globalThis, {
    game: { user: { id: 'gm', isGM: true }, system: { id: 'generic' }, actors: [] },
    ui: { notifications: { info: () => {}, warn: () => {}, error: () => {} } },
  });
  const manager = await hydrateSystems([
    { id: 'sys', name: 'Herbs', gatheringCraftingCheck: { d100 } },
  ]);
  const store = createAdminStore(
    createServices(makeSystem(), [], [], {
      getCraftingSystemManager: () => manager,
      settings: { gatheringConfig: { systems: {} } },
    })
  );
  await store.selectSystem('sys');
  return get(store.viewState).selectedSystem.gatheringCraftingCheck.d100;
}

describe('the selected system’s d100 rule', () => {
  it('keeps its stored triggers beside the failure rule', async () => {
    const d100 = await selected({
      failureRule: 'natural1',
      checkBreakage: { triggers: [TRIGGER] },
    });
    assert.equal(d100.failureRule, 'natural1');
    assert.deepEqual(d100.checkBreakage?.triggers, [TRIGGER]);
  });

  it('writes no trigger block for a rule that stores none', async () => {
    const d100 = await selected({ failureRule: 'none' });
    assert.equal('checkBreakage' in d100, false);
  });
});
