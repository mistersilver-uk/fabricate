import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { writable } from 'svelte/store';

import { createGatheringCheckActions } from '../../src/ui/svelte/stores/adminGatheringCheckActions.js';

const EXISTING = { enabled: true, failureResultPolicy: 'produce', routed: { dc: 12 } };

function makeActions({
  systemId = 'sys',
  system = { id: 'sys', gatheringCraftingCheck: EXISTING },
} = {}) {
  const updates = [];
  const refreshes = [];
  const services = {
    getCraftingSystemManager: () => ({
      getSystem: (id) => (id === 'sys' ? system : null),
      updateSystem: async (id, patch) => {
        updates.push([id, patch]);
      },
    }),
  };
  const refresh = async () => {
    const entry = { settled: false };
    refreshes.push(entry);
    await new Promise((resolve) => setTimeout(resolve, 5));
    entry.settled = true;
  };
  const actions = createGatheringCheckActions({
    services,
    selectedSystemId: writable(systemId),
    refresh,
  });
  return { actions, updates, refreshes };
}

describe('gathering check savers', () => {
  it('merge each patch over the stored check and write it to the selected system', async () => {
    const { actions, updates } = makeActions();
    await actions.saveGatheringCheckRouted({ dc: 18 });
    await actions.saveGatheringCheckProgressive({ steps: [] });
    await actions.saveGatheringCheckActive(true);
    await actions.saveGatheringCheckSimple({ rollFormula: '1d20' });
    assert.deepEqual(updates, [
      ['sys', { gatheringCraftingCheck: { ...EXISTING, routed: { dc: 18 } } }],
      ['sys', { gatheringCraftingCheck: { ...EXISTING, progressive: { steps: [] } } }],
      ['sys', { gatheringCraftingCheck: { ...EXISTING, enabled: true } }],
      ['sys', { gatheringCraftingCheck: { ...EXISTING, simple: { rollFormula: '1d20' } } }],
    ]);
  });

  it('write a system with no stored check as the patch alone', async () => {
    const { actions, updates } = makeActions({ system: { id: 'sys' } });
    await actions.saveGatheringCheckRouted({ dc: 9 });
    assert.deepEqual(updates, [['sys', { gatheringCraftingCheck: { routed: { dc: 9 } } }]]);
  });

  it('switch the check on only for a literal true', async () => {
    const { actions, updates } = makeActions();
    for (const value of [undefined, 1, 'yes', false, true]) {
      await actions.saveGatheringCheckActive(value);
    }
    const written = updates.map(([, patch]) => patch.gatheringCraftingCheck.enabled);
    assert.deepEqual(written, [false, false, false, false, true]);
  });

  it('write nothing and refresh nothing with no selection or no such system', async () => {
    for (const systemId of [null, 'gone']) {
      const { actions, updates, refreshes } = makeActions({ systemId });
      await actions.saveGatheringCheckActive(true);
      await actions.saveGatheringCheckRouted({ dc: 1 });
      await actions.saveGatheringCheckProgressive({});
      assert.deepEqual([updates.length, refreshes.length], [0, 0], String(systemId));
    }
  });

  it('write only the valid failure cost fields over the stored check', async () => {
    const { actions, updates } = makeActions();
    const costs = { failureStamina: 'half', failureDepletesNode: false };
    await actions.saveGatheringCheckFailureCosts({ ...costs, enabled: false });
    await actions.saveGatheringCheckFailureCosts({
      failureStamina: 'HALF',
      failureDepletesNode: 0,
    });
    assert.deepEqual(updates, [
      ['sys', { gatheringCraftingCheck: { ...EXISTING, ...costs } }],
      ['sys', { gatheringCraftingCheck: EXISTING }],
    ]);
  });

  it('await one refresh after each write', async () => {
    const { actions, refreshes } = makeActions();
    await actions.saveGatheringCheckRouted({ dc: 18 });
    assert.equal(refreshes.length, 1);
    assert.equal(refreshes[0].settled, true);
  });
});
