/** The admin store's switch-on of a task a mode conversion switched off, and its readiness. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { get } from 'svelte/store';

import { queueGatheringConfigWrite } from '../../src/systems/gatheringConfigWriteQueue.js';
import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';

const success = [{ id: 'g1', name: 'Success', results: [{ componentId: 'c1', quantity: 1 }] }];
const drops = [{ id: 'r1', componentId: 'c1', quantity: 1, dropRate: 50, enabled: true }];
const marker = { mode: 'routed', reason: 'otherMode' };
const REFUSED = 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Refused.';

/** A store over `sys1`, whose raw gathering slice stores `mode` (none when null) and `tasks`. */
function openStore({ mode = 'simple', tasks, gm = true, failWrite = false } = {}) {
  const slice = { ...(mode && { resolutionMode: mode }), tasks: structuredClone(tasks) };
  const settings = {
    lastManagedCraftingSystem: 'sys1',
    gatheringConfig: { systems: { sys1: slice } },
  };
  const writes = [];
  const notifications = { info: [], warn: [], error: [] };
  const services = createServices(makeSystem({ features: { gathering: true } }), [], [], {
    settings,
    systemWrites: [],
    dialogCapture: { notifications },
    isGM: () => gm,
  });
  services.localize = (key) => key;
  const setSetting = services.setSetting;
  services.setSetting = async (key, value) => {
    if (key === 'gatheringConfig' && failWrite) throw new Error('refused');
    if (key === 'gatheringConfig') writes.push(structuredClone(value));
    return setSetting(key, value);
  };
  const store = createAdminStore(services);
  const raw = () => settings.gatheringConfig.systems.sys1;
  const task = (id) => raw().tasks.find((entry) => entry.id === id);
  return { store, settings, writes, notifications, task, raw };
}

const switchOn = (store, taskId) => store.switchOnGatheringTask({ systemId: 'sys1', taskId });
const marked = (extra = {}) => ({ id: 't1', name: 'Cut Icecap', modeSwitchOff: marker, ...extra });

describe('switchOnGatheringTask', () => {
  it('clears the marker and enables a task that validates, writing nothing else', async () => {
    const other = { id: 't2', name: 'Forage', resultGroups: success };
    const { store, writes, task } = openStore({
      tasks: [marked({ enabled: false, resultGroups: success }), other],
    });
    assert.equal(await switchOn(store, 't1'), true);
    assert.equal(writes.length, 1);
    assert.equal(task('t1').enabled, true);
    assert.ok(!Object.hasOwn(task('t1'), 'modeSwitchOff'), 'the marker is removed');
    assert.deepEqual(task('t1').resultGroups, success);
    assert.deepEqual(task('t2'), other);
    assert.equal(writes[0].systems.sys1.resolutionMode, 'simple');
  });

  it('refuses each case it cannot take with its notice, and writes nothing', async () => {
    const cases = [
      ['notGM', { gm: false, tasks: [marked({ resultGroups: success })] }, 't1'],
      ['noTask', { tasks: [marked({ resultGroups: success })] }, 'missing'],
      ['notSwitchedOff', { tasks: [{ id: 't1', name: 'Plain', resultGroups: success }] }, 't1'],
      ['notSwitchedOff', { tasks: [marked({ modeSwitchOff: { mode: 'routed' } })] }, 't1'],
      ['noStoredMode', { mode: null, tasks: [marked({ resultGroups: success })] }, 't1'],
      ['doesNotValidate', { mode: 'd100', tasks: [marked({ resultGroups: success })] }, 't1'],
    ];
    for (const [reason, options, taskId] of cases) {
      const { store, writes, notifications } = openStore(options);
      assert.deepEqual(await switchOn(store, taskId), { refused: reason }, reason);
      assert.equal(writes.length, 0, reason);
      assert.deepEqual(notifications.warn, [`${REFUSED}${reason}`], reason);
    }
  });

  it('grades the stored task as the screens read it, so a legacy-shaped one switches on', async () => {
    const legacy = marked({ enabled: false, itemDrops: drops });
    const { store, task } = openStore({ mode: 'd100', tasks: [legacy] });
    const shown = get(store.viewState).gatheringConfig.systems.sys1.tasks[0];
    assert.equal(store.gatheringTaskSwitchOff('sys1', shown).ready, true, 'the screen offers it');
    assert.equal(await switchOn(store, 't1'), true);
    assert.deepEqual(task('t1').itemDrops, drops, 'the stored shape is kept');
    assert.equal(task('t1').enabled, true);
    const after = get(store.viewState).gatheringConfig.systems.sys1.tasks[0];
    assert.equal(after.enabled, true);
    assert.equal(after.modeSwitchOff, undefined);
    assert.deepEqual(
      after.dropRows.map((row) => [row.componentId, row.dropRate]),
      [['c1', 50]],
      'the written task still reads back with its drops'
    );
  });

  it('matches a task id however it was stored', async () => {
    const { store, task } = openStore({ tasks: [marked({ id: 7, resultGroups: success })] });
    assert.equal(await switchOn(store, '7'), true);
    assert.equal(task(7).enabled, true);
  });

  it('notifies a failed write as an error and answers its refusal', async () => {
    const { store, notifications } = openStore({
      failWrite: true,
      tasks: [marked({ resultGroups: success })],
    });
    assert.deepEqual(await switchOn(store, 't1'), { refused: 'writeFailed' });
    assert.deepEqual(notifications.error, [`${REFUSED}writeFailed`], 'its own notice');
  });

  it('runs in the write queue, grading the setting as it stands in its turn', async () => {
    const { store, settings, task, writes } = openStore({
      mode: 'd100',
      tasks: [marked(), { id: 't2', name: 'Forage' }],
    });
    // A task save already in flight adds the drop rows the switch-on needs, and renames t2.
    let release;
    const inFlight = queueGatheringConfigWrite(async () => {
      await new Promise((resolve) => {
        release = resolve;
      });
      const latest = structuredClone(settings.gatheringConfig);
      latest.systems.sys1.tasks = [marked({ dropRows: drops }), { id: 't2', name: 'Renamed' }];
      await store.services?.setSetting?.('gatheringConfig', latest);
      settings.gatheringConfig = latest;
    });
    const answer = switchOn(store, 't1');
    await Promise.resolve();
    assert.equal(writes.length, 0, 'the switch-on waits for the turn before it');
    release();
    await inFlight;
    assert.equal(await answer, true);
    assert.equal(task('t1').enabled, true);
    assert.equal(task('t2').name, 'Renamed', 'the earlier turn is not written over');
  });
});

describe('gatheringTaskSwitchOff', () => {
  it('reads ready only when the task validates under the stored mode', () => {
    const { store } = openStore({ mode: 'd100', tasks: [marked()] });
    assert.equal(store.gatheringTaskSwitchOff('sys1', { id: 't1', name: 'Plain' }), null);
    const waiting = store.gatheringTaskSwitchOff('sys1', marked({ resultGroups: success }));
    assert.deepEqual([waiting.mode, waiting.ready], ['d100', false]);
    assert.equal(waiting.systemName, makeSystem().name);
    assert.equal(store.gatheringTaskSwitchOff('sys1', marked({ dropRows: drops })).ready, true);
  });

  it('answers nothing for a system with no stored mode or a malformed marker', () => {
    const legacy = openStore({ mode: null, tasks: [marked()] });
    assert.equal(legacy.store.gatheringTaskSwitchOff('sys1', marked({ dropRows: drops })), null);
    const { store } = openStore({ mode: 'd100', tasks: [marked()] });
    assert.equal(store.gatheringTaskSwitchOff('sys1', marked({ modeSwitchOff: 'x' })), null);
  });
});

describe('the system validation report', () => {
  it('lists a switched-off task only for a system that stores its mode', async () => {
    const stored = openStore({ tasks: [marked({ resultGroups: success })] });
    await stored.store.refresh?.();
    const codes = (opened) =>
      get(opened.store.viewState).systemValidation.issues.map((issue) => issue.code);
    assert.ok(codes(stored).includes('taskSwitchedOff'));
    const legacy = openStore({ mode: null, tasks: [marked({ resultGroups: success })] });
    await legacy.store.refresh?.();
    assert.equal(codes(legacy).includes('taskSwitchedOff'), false);
  });
});

describe('duplicateGatheringLibraryTask', () => {
  it('copies the switch-off marker onto the copy', async () => {
    const { store, raw } = openStore({ tasks: [marked({ resultGroups: success })] });
    const copy = await store.duplicateGatheringLibraryTask('sys1', 't1');
    const stored = raw().tasks.find((entry) => entry.id === copy.id);
    assert.deepEqual(stored.modeSwitchOff, marker);
    assert.equal(stored.enabled, false);
  });
});
