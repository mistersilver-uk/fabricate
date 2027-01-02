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

describe('saving the routed check removes its deleted tiers from every set', () => {
  const listing = (id, ids) => ({ id, name: id, checkOutcomeIds: ids, results: [] });
  const routed = {
    type: 'relative',
    relativeOutcomes: [{ id: 'rich', name: 'Rich', success: true }],
    fixedOutcomes: [{ id: 'band', name: 'Band', success: true }],
  };

  it('keeps each set, unmapped, and the ids of both tier lists', async () => {
    const tasks = [
      {
        id: 't',
        resultGroups: [
          listing('a', ['rich', 'gone']),
          listing('b', ['gone']),
          listing('c', ['band']),
        ],
      },
      { id: 'u', resultGroups: [listing('d', ['rich'])] },
    ];
    const { saved, config } = await saveWith(tasks, routed);
    assert.ok(saved.length === 1, 'the check is written');
    const sets = config.systems.sys.tasks.map((task) =>
      task.resultGroups.map((group) => [group.id, group.checkOutcomeIds])
    );
    assert.deepEqual(sets, [
      [
        ['a', ['rich']],
        ['b', []],
        ['c', ['band']],
      ],
      [['d', ['rich']]],
    ]);
    assert.deepEqual(config.systems.other.tasks, OTHER_TASKS, "another system's tasks are its own");
  });

  it('reads the tiers the stored check keeps after the write, not the ones sent', async () => {
    // Break: prune against the routed value sent, and the tier storage kept leaves every set.
    const tasks = [{ id: 't', resultGroups: [listing('a', ['rich', 'kept'])] }];
    const kept = { id: 'kept', name: 'Kept', success: true };
    const storedWith = (patch) => {
      const check = patch.gatheringCraftingCheck;
      const landed = { ...check.routed, relativeOutcomes: [...routed.relativeOutcomes, kept] };
      return { gatheringCraftingCheck: { ...check, routed: landed } };
    };
    const { config } = await saveWith(tasks, routed, storedWith);
    assert.deepEqual(config.systems.sys.tasks[0].resultGroups[0].checkOutcomeIds, ['rich', 'kept']);
  });

  it('writes nothing when no set lists a deleted tier', async () => {
    const tasks = [{ id: 't', resultGroups: [listing('a', ['rich'])] }];
    const { settingWrites } = await saveWith(tasks, routed);
    assert.equal(settingWrites, 0);
  });
});

/** Another system's task, listing a tier `sys` does not hold. */
const OTHER_TASKS = Object.freeze([
  {
    id: 'elsewhere',
    resultGroups: [{ id: 'z', name: 'z', checkOutcomeIds: ['gone'], results: [] }],
  },
]);

/**
 * Save `routed` for system `sys` over a gathering config holding `tasks` in it and another;
 * `onWrite` is what storage makes of the written patch.
 */
async function saveWith(tasks, routed, onWrite = (patch) => patch) {
  let config = {
    systems: {
      // Another system first, with its own task, so a prune of the first slice would show.
      other: { tasks: structuredClone(OTHER_TASKS) },
      sys: { resolutionMode: 'routed', tasks: structuredClone(tasks) },
    },
  };
  let settingWrites = 0;
  const saved = [];
  let system = { id: 'sys', gatheringCraftingCheck: {} };
  const services = {
    getCraftingSystemManager: () => ({
      getSystem: (id) => (id === 'sys' ? system : null),
      // Storage lands the check through `onWrite`, as the manager normalizes it on write.
      updateSystem: async (id, patch) => {
        saved.push([id, patch]);
        system = { ...system, ...onWrite(patch) };
      },
    }),
    getSetting: (key) => (key === 'gatheringConfig' ? config : undefined),
    setSetting: async (key, value) => {
      assert.equal(key, 'gatheringConfig');
      settingWrites += 1;
      config = value;
    },
  };
  const actions = createGatheringCheckActions({
    services,
    selectedSystemId: writable('sys'),
    refresh: async () => {},
  });
  await actions.saveGatheringCheckRouted(routed);
  return { saved, config, settingWrites };
}
