/** The admin store's Gathering Resolution Mode save and the confirmation input it derives. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { queueGatheringConfigWrite } from '../../src/systems/gatheringConfigWriteQueue.js';
import { GatheringRichStateService } from '../../src/systems/GatheringRichStateService.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';

// A Success set lists the tier `s`, the Success tier the routed checks below hold.
const group = (name) => ({
  id: `${name}-g`,
  name,
  checkOutcomeIds: name === 'Success' ? ['s'] : [],
  results: [{ componentId: 'c1', quantity: 1 }],
});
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
function openStore({ slice, check = { enabled: true }, gm = true, fail = null, components } = {}) {
  const system = makeSystem({ gatheringCraftingCheck: structuredClone(check), components });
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
    getGatheringRunCounts: (systemId) => (systemId === 'sys1' ? { kept: 2, legacy: 1 } : {}),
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
  return { store, services, settings, system, log, notifications, slice1 };
}

const save = (store, mode) => store.setGatheringSystemMode({ systemId: 'sys1', mode });
const sliceOf = (mode, extra = {}) => ({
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
      ['simple', true, 'routed', ['mode routed']],
      ['routed', true, 'routed', []],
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

  it('keeps the switch on a change to Simple whose own check is active', async () => {
    const simple = { rollFormula: '1d20', dc: 12 };
    const { store, log, system } = openStore({
      slice: sliceOf('routed'),
      check: { enabled: true, simple },
    });
    assert.equal(await save(store, 'simple'), true);
    assert.deepEqual(log, ['mode simple']);
    assert.equal(system.gatheringCraftingCheck.enabled, true);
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
      const { store, settings, log, notifications } = openStore(options);
      const before = structuredClone(settings.gatheringConfig);
      assert.deepEqual(await save(store, mode), { refused: reason });
      assert.deepEqual(log, []);
      assert.deepEqual(settings.gatheringConfig, before);
      assert.equal(notifications.warn.length, 1, 'the refusal says why');
    }
    const ghost = openStore({ slice: sliceOf('d100') });
    ghost.settings.gatheringConfig.systems.ghost = sliceOf('d100');
    const request = { systemId: 'ghost', mode: 'routed' };
    assert.deepEqual(await ghost.store.setGatheringSystemMode(request), { refused: 'noSystem' });
    assert.equal(ghost.settings.gatheringConfig.systems.ghost.resolutionMode, 'd100');
  });

  it('re-reads the stored mode inside its queue turn', async () => {
    const { store, settings, log } = openStore({ slice: sliceOf('d100') });
    const cleared = queueGatheringConfigWrite(async () => {
      await new Promise((done) => setTimeout(done, 10));
      delete settings.gatheringConfig.systems.sys1.resolutionMode;
    });
    assert.deepEqual(await save(store, 'routed'), { refused: 'noStoredMode' });
    await cleared;
    assert.deepEqual(log, []);
  });

  it('a failed write at any point is notified, refused, and converges on the same save', async () => {
    const ends = [
      ['simple', false, 'routed', 'check-true', 'simple', false],
      // A failed check-off puts the old mode back, so the panel stays open for the same Save.
      ['d100', true, 'simple', 'check-false', 'd100', true],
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

describe('the gathering config write queue', () => {
  /** A store and an economy service over one setting the server answers 20ms after each set. */
  function latentWorld() {
    const opened = openStore({ slice: sliceOf('d100'), check: { enabled: true } });
    const { settings } = opened;
    const answer = async (key, value) => {
      await new Promise((done) => setTimeout(done, 20));
      settings[key] = structuredClone(value);
    };
    opened.services.setSetting = answer;
    const getSetting = (key) => settings[key];
    const rich = new GatheringRichStateService({ getSetting, setSetting: answer, hooks: null });
    const economy = () =>
      rich.setSystemEconomy({ systemId: 'sys1', economy: { stamina: { enabled: true } } });
    return { ...opened, economy };
  }

  it('keeps the economy write and the mode save, in either order', async () => {
    for (const first of ['economy', 'mode']) {
      const world = latentWorld();
      const mode = () => save(world.store, 'routed');
      await Promise.all(
        first === 'economy' ? [world.economy(), mode()] : [mode(), world.economy()]
      );
      assert.equal(world.slice1().resolutionMode, 'routed', first);
      assert.equal(world.slice1().economy.stamina.enabled, true, first);
    }
  });

  it('leaves two concurrent saves with a mode and check that agree', async () => {
    const world = latentWorld();
    await Promise.all([save(world.store, 'simple'), save(world.store, 'routed')]);
    assert.equal(world.slice1().resolutionMode, 'routed');
    assert.equal(world.system.gatheringCraftingCheck.enabled, true);
  });
});

describe('previewGatheringModeChange', () => {
  const preview = (options, mode) =>
    openStore({ slice: sliceOf('d100'), ...options }).store.previewGatheringModeChange({
      systemId: 'sys1',
      mode,
    });
  const SUCCESS_TIER = {
    type: 'fixed',
    fixedOutcomes: [{ id: 's', name: 'Success', success: true }],
  };

  it('grades live tasks by what the start gate does after the save', async () => {
    assert.deepEqual(preview({}, 'simple'), {
      taskCount: TASKS.length,
      unusedCount: 1,
      needsResults: [TASKS[0].name],
      needsChanges: [],
      ready: [TASKS[1].name],
      switchedOff: [TASKS[3].name],
      checkEnabled: true,
      checkKept: false,
      formulaMissing: false,
      runCount: 2,
      legacyRunCount: 1,
    });
  });

  it('blames a missing formula once, and readies no task while the check stays off', async () => {
    const missing = preview({}, 'routed');
    assert.deepEqual([missing.formulaMissing, missing.ready, missing.needsChanges], [true, [], []]);
    const routed = { rollFormula: '1d20', ...SUCCESS_TIER };
    const off = preview({ check: { enabled: false, routed } }, 'routed');
    assert.deepEqual([off.formulaMissing, off.ready, off.needsChanges], [false, [], []]);
  });

  it('calls a task ready only when its awards can land: routed tiers and difficulties', async () => {
    const untiered = preview(
      { check: { enabled: true, routed: { rollFormula: '1d20' } } },
      'routed'
    );
    assert.deepEqual([untiered.ready, untiered.needsChanges], [[], [TASKS[1].name]]);
    const tiered = preview(
      { check: { enabled: true, routed: { rollFormula: '1d20', ...SUCCESS_TIER } } },
      'routed'
    );
    assert.deepEqual([tiered.ready, tiered.switchedOff], [[TASKS[1].name], []]);
    const progressive = { enabled: true, progressive: { rollFormula: '1d20' } };
    assert.deepEqual(preview({ check: progressive }, 'progressive').needsChanges, [TASKS[1].name]);
    const components = [{ id: 'c1', name: 'Bark', difficulty: 1 }];
    assert.deepEqual(preview({ check: progressive, components }, 'progressive').ready, [
      TASKS[1].name,
    ]);
  });

  it('reads an absent check switch as on', async () => {
    assert.equal(preview({ check: {} }, 'simple').checkEnabled, true);
    assert.equal(preview({ check: { enabled: false } }, 'simple').checkEnabled, false);
  });

  it('is null for a system with no stored mode and for the saved mode', async () => {
    assert.equal(preview({ slice: { tasks: structuredClone(TASKS) } }, 'routed'), null);
    assert.equal(preview({}, 'd100'), null);
  });
});

describe('createSystem', () => {
  it('stores d100 on the new system and keeps every other slice as it stood', async () => {
    const { store, services, settings } = openStore({ slice: sliceOf('routed') });
    const manager = services.getCraftingSystemManager();
    const created = makeSystem({ id: 'sys2', name: 'Weaving' });
    manager.createSystem = async () => {
      manager.getSystems().push(created);
      return created;
    };
    const before = structuredClone(settings.gatheringConfig.systems.sys1);
    assert.equal(await store.createSystem(), created);
    assert.deepEqual(settings.gatheringConfig.systems.sys2, { resolutionMode: 'd100' });
    assert.deepEqual(settings.gatheringConfig.systems.sys1, before);
    settings.gatheringConfig.systems.sys2.resolutionMode = 'simple';
    await store.storeNewSystemGatheringMode('sys2');
    assert.equal(
      settings.gatheringConfig.systems.sys2.resolutionMode,
      'simple',
      'a stored mode stays'
    );
  });

  it('a failed mode write still selects the new system and reports the failure', async () => {
    const { store, services, settings, notifications } = openStore({
      slice: sliceOf('routed'),
      fail: (write) => write === 'mode',
    });
    const manager = services.getCraftingSystemManager();
    const created = makeSystem({ id: 'sys2', name: 'Weaving' });
    manager.createSystem = async () => {
      manager.getSystems().push(created);
      return created;
    };
    assert.equal(await store.createSystem(), created);
    assert.equal(settings.lastManagedCraftingSystem, 'sys2');
    assert.equal(settings.gatheringConfig.systems.sys2, undefined);
    assert.deepEqual(notifications.error.map(String), [
      'FABRICATE.Admin.Manager.GatheringMode.NewSystemModeFailed',
    ]);
  });
});
