/** The admin store's Gathering Resolution Mode save and the confirmation input it derives. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';

const group = (name) => ({ id: `${name}-g`, name, results: [{ componentId: 'c1', quantity: 1 }] });
const drops = [{ id: 'r1', componentId: 'c1', quantity: 1, dropRate: 50, enabled: true }];
const marker = { mode: 'd100', reason: 'otherMode' };
const TASKS = Object.freeze([
  { id: 't-drops', name: 'Fell a Tree', dropRows: drops },
  { id: 't-group', name: 'Forage', resultGroups: [group('Success')] },
  { id: 't-off', name: 'Snare Game', enabled: false, resultGroups: [group('Success')] },
  { id: 't-marked', name: 'Read the Stars', modeSwitchOff: marker, resultGroups: [group('S')] },
  { id: 't-marked-empty', name: 'Tap Resin', modeSwitchOff: marker },
]);

/**
 * A store over system `sys1`, whose raw gathering slice is `slice`, with `check` as its gathering
 * check. `log` records each write in order; `fail` names the write that throws.
 */
function openStore({ slice, check = { enabled: true }, gm = true, fail = null } = {}) {
  const system = makeSystem({ gatheringCraftingCheck: structuredClone(check) });
  const settings = {
    lastManagedCraftingSystem: 'sys1',
    gatheringConfig: { systems: { sys1: slice } },
  };
  const log = [];
  const notifications = { info: [], warn: [], error: [] };
  const services = createServices(system, [], [], {
    settings,
    systemWrites: [],
    dialogCapture: { notifications },
    isGM: () => gm,
    getActiveGatheringRunCount: (systemId) => (systemId === 'sys1' ? 2 : 0),
  });
  const manager = services.getCraftingSystemManager();
  const updateSystem = manager.updateSystem;
  manager.updateSystem = async (id, updates) => {
    const enabled = updates.gatheringCraftingCheck?.enabled;
    if (fail?.(`check-${enabled}`)) throw new Error('refused');
    log.push(`check ${enabled}`);
    return updateSystem(id, updates);
  };
  const setSetting = services.setSetting;
  services.setSetting = async (key, value) => {
    if (key === 'gatheringConfig' && fail?.('mode')) throw new Error('refused');
    if (key === 'gatheringConfig') log.push(`mode ${value.systems.sys1.resolutionMode}`);
    return setSetting(key, value);
  };
  const store = createAdminStore(services);
  const slice1 = () => settings.gatheringConfig.systems.sys1;
  return { store, settings, system, log, notifications, slice1 };
}

const save = (store, mode) => store.setGatheringSystemMode({ systemId: 'sys1', mode });
const sliceOf = (mode, extra) => ({
  resolutionMode: mode,
  tasks: structuredClone(TASKS),
  ...extra,
});

describe('setGatheringSystemMode', () => {
  it('writes the check by direction: on before the mode, off after it, else kept', async () => {
    const cases = [
      ['d100', true, 'simple', ['mode simple', 'check false']],
      ['simple', false, 'routed', ['check true', 'mode routed']],
      ['routed', false, 'd100', ['check true', 'mode d100']],
      ['routed', false, 'progressive', ['mode progressive']],
      ['progressive', true, 'routed', ['mode routed']],
    ];
    for (const [from, enabled, to, writes] of cases) {
      const { store, log, system, slice1 } = openStore({
        slice: sliceOf(from),
        check: { enabled },
      });
      assert.equal(await save(store, to), true, `${from} to ${to}`);
      assert.deepEqual(log, writes, `${from} to ${to}`);
      assert.equal(slice1().resolutionMode, to);
      const expected =
        writes.includes('check true') || (enabled && !writes.includes('check false'));
      assert.equal(system.gatheringCraftingCheck.enabled, expected);
    }
  });

  it('changes only the slice mode, and A to B to A restores the whole setting', async () => {
    const original = sliceOf('d100', { economy: { stamina: { enabled: true } }, extra: [1] });
    const { store, settings, slice1 } = openStore({ slice: structuredClone(original) });
    const before = structuredClone(settings.gatheringConfig);
    await save(store, 'routed');
    assert.deepEqual(slice1(), { ...original, resolutionMode: 'routed' });
    await save(store, 'd100');
    assert.deepEqual(settings.gatheringConfig, before);
  });

  it('writes into the setting as it stands at the write, not the store snapshot', async () => {
    const { store, settings, slice1 } = openStore({ slice: sliceOf('d100') });
    await store.refresh();
    const added = { id: 't-new', name: 'Net Eels', dropRows: drops };
    settings.gatheringConfig = {
      systems: { sys1: { ...slice1(), tasks: [...slice1().tasks, added] }, other: { tasks: [] } },
    };
    await save(store, 'routed');
    assert.deepEqual(slice1().tasks.at(-1), added);
    assert.deepEqual(settings.gatheringConfig.systems.other, { tasks: [] });
  });

  it('refuses a system with no stored mode, an unknown mode and a non-GM, writing nothing', async () => {
    const refusals = [
      [{ slice: { tasks: structuredClone(TASKS) } }, 'routed', 'noStoredMode'],
      [{ slice: sliceOf('straight') }, 'routed', 'noStoredMode'],
      [{ slice: sliceOf('d100') }, 'straight', 'unknownMode'],
      [{ slice: sliceOf('d100'), gm: false }, 'routed', 'notGM'],
    ];
    for (const [options, mode, reason] of refusals) {
      const { store, settings, log } = openStore(options);
      const before = structuredClone(settings.gatheringConfig);
      assert.deepEqual(await save(store, mode), { refused: reason });
      assert.deepEqual(log, []);
      assert.deepEqual(settings.gatheringConfig, before);
    }
  });

  it('a failed write at any point is notified, refused, and converges on the same save', async () => {
    const ends = [
      ['simple', false, 'routed', 'check-true', 'simple', false],
      ['d100', true, 'simple', 'check-false', 'simple', true],
      // Simple ignores the check, so the check turned on before a failed mode write is harmless.
      ['simple', false, 'routed', 'mode', 'simple', true],
    ];
    for (const [from, enabled, to, point, modeAfter, checkAfter] of ends) {
      let failing = true;
      const opened = openStore({
        slice: sliceOf(from),
        check: { enabled },
        fail: (at) => failing && at === point,
      });
      assert.deepEqual(await save(opened.store, to), { refused: 'writeFailed' });
      assert.equal(opened.notifications.error.length, 1, 'the failure is notified');
      assert.equal(opened.slice1().resolutionMode, modeAfter);
      assert.equal(opened.system.gatheringCraftingCheck.enabled, checkAfter);
      failing = false;
      assert.equal(await save(opened.store, to), true);
      assert.equal(opened.slice1().resolutionMode, to);
      assert.equal(opened.system.gatheringCraftingCheck.enabled, to !== 'simple');
    }
  });
});

describe('previewGatheringModeChange', () => {
  it('grades enabled, unmarked tasks by the engine validation under the target mode', async () => {
    const { store } = openStore({ slice: sliceOf('d100') });
    assert.deepEqual(store.previewGatheringModeChange({ systemId: 'sys1', mode: 'simple' }), {
      taskCount: TASKS.length,
      unusedCount: 1,
      needsResults: [TASKS[0].name],
      ready: [TASKS[1].name],
      switchedOff: [TASKS[3].name],
      checkEnabled: true,
      runCount: 2,
    });
  });

  it('reads Routed through the system check: no formula, no task is ready', async () => {
    const opened = (check) =>
      openStore({ slice: sliceOf('d100'), check }).store.previewGatheringModeChange({
        systemId: 'sys1',
        mode: 'routed',
      });
    assert.deepEqual(opened({ enabled: false }).ready, []);
    const formula = { enabled: false, routed: { rollFormula: '1d20' } };
    assert.deepEqual(opened(formula).ready, [TASKS[1].name]);
    assert.equal(opened(formula).checkEnabled, false);
  });

  it('is null for a system with no stored mode and for the saved mode', async () => {
    const legacy = openStore({ slice: { tasks: structuredClone(TASKS) } }).store;
    assert.equal(legacy.previewGatheringModeChange({ systemId: 'sys1', mode: 'routed' }), null);
    const stored = openStore({ slice: sliceOf('d100') }).store;
    assert.equal(stored.previewGatheringModeChange({ systemId: 'sys1', mode: 'd100' }), null);
  });
});
