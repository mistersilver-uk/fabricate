/**
 * One gathering task browser row, mounted: the row button selects the task, the hooks the View Lab
 * and parity rows read survive, the switch acts without selecting, a waiting switch forwards
 * nothing, and the facts render through their keys.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const MANAGER = 'src/ui/svelte/apps/manager';
const ROW = `${MANAGER}/GatheringTaskBrowserRow.svelte`;
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-browser-row-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...['anchoredPopover', 'dismissOnOutsideClick', 'portal'].map(
      (name) => `src/ui/svelte/actions/${name}.js`
    ),
    ...['actionMenuLayout', 'appLocalizer', 'overlayBounds', 'overlayHost'].map(
      (name) => `src/ui/svelte/util/${name}.js`
    ),
    'src/utils/localizeWithFallback.js',
  ],
  // The row's own closure is implied by `tests/helpers/impliedComponentModules.js`.
  compiledModules: [ROW],
  componentPath: ROW,
});

const marker = { mode: 'routed', reason: 'otherMode' };
let restoreI18n;

/** Mount one row over `task`, recording every studio call as `[action, ...args]`. */
async function mountRow(task, props = {}) {
  const calls = [];
  const record =
    (action) =>
    (...args) => {
      calls.push([action, ...args]);
    };
  const studio = {
    mode: 'simple',
    staminaOn: true,
    environments: [{ id: 'e1', craftingSystemId: 's1', enabled: true }],
    systemId: 's1',
    conditionSettings: null,
    ...Object.fromEntries(
      ['select', 'edit', 'toggle', 'duplicate', 'remove'].map((name) => [name, record(name)])
    ),
  };
  const root = await harness.mount({ task, studio, ...props });
  const row = root.querySelector('[data-gathering-task-id]');
  return { root, row, calls };
}

describe('gathering task browser row, mounted', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('selects the task from its row button and keeps the lab and parity hooks', async () => {
    const { row, calls } = await mountRow(
      { id: 't1', name: 'Forage', enabled: true },
      { selected: true }
    );
    assert.equal(row.dataset.gatheringTaskId, 't1');
    const open = row.querySelector('.fabricate-list-row-open');
    assert.equal(open.getAttribute('aria-pressed'), 'true');
    open.click();
    assert.deepEqual(calls, [['select', 't1']]);
    const editLabel = rendered('FABRICATE.Admin.Manager.Environment.Tasks.EditNamed', {
      name: 'Forage',
    });
    const edit = [...row.querySelectorAll('.fabricate-icon-button')].find(
      (button) => button.getAttribute('aria-label') === editLabel
    );
    assert.ok(edit, 'Edit is named by its key');
    edit.click();
    assert.deepEqual(calls.at(-1), ['edit', 't1']);
  });

  it('switches the task without selecting it', async () => {
    const { row, calls } = await mountRow({ id: 't1', name: 'Forage', enabled: true });
    const toggleLabel = rendered('FABRICATE.Admin.Manager.Environment.Tasks.ToggleNamed', {
      name: 'Forage',
    });
    const toggle = row.querySelector(':scope .fabricate-list-row-trailing .fabricate-toggle');
    assert.equal(toggle.getAttribute('aria-label'), toggleLabel);
    assert.equal(toggle.textContent.trim(), localized('FABRICATE.Admin.Manager.StatusOn'));
    toggle.click();
    assert.deepEqual(calls, [['toggle', 's1', 't1', false]]);
  });

  it('frees the switch of a switched-off task once it is ready', async () => {
    const task = { id: 'm', name: 'Cut Icecap', enabled: false, modeSwitchOff: marker };
    const { row, calls } = await mountRow(task, { switchOff: { ready: true, marker } });
    assert.ok(row.querySelector('[data-gathering-task-switched-off]'), 'the chip stays');
    assert.ok(row.querySelector('[data-gathering-task-switch-waiting]') === null, 'no hold');
    const toggle = row.querySelector('[data-gathering-task-switch]');
    assert.equal(toggle.textContent.trim(), localized('FABRICATE.Admin.Manager.StatusOff'));
    toggle.click();
    assert.deepEqual(calls, [['toggle', 's1', 'm', true]]);
  });

  it('puts a timed task behind a clock and draws no tag row without tags', async () => {
    const { row } = await mountRow({ id: 't1', name: 'Forage', timeRequirement: { hours: 6 } });
    const duration = row.querySelector('[data-gathering-task-duration="timed"]');
    assert.ok(duration.querySelector('.fa-clock'), 'the clock');
    assert.ok(row.querySelector('[data-gathering-task-tags]') === null, 'no empty tag row');
    assert.ok(row.textContent.includes(localized('FABRICATE.Admin.Manager.NoDescription')));
  });

  it('holds a waiting switch: unavailable, described, and forwarding nothing', async () => {
    const task = { id: 'm', name: 'Cut Icecap', enabled: false, modeSwitchOff: marker };
    const { row, calls } = await mountRow(task, { switchOff: { ready: false, marker } });
    const waiting = row.querySelector('[data-gathering-task-switch-waiting]');
    assert.ok(waiting, 'the switch is marked waiting');
    assert.ok(waiting.getAttribute('aria-describedby'), 'the switch is described by its reason');
    waiting.click();
    assert.deepEqual(calls, [], 'a press on a waiting switch neither toggles nor selects');
    assert.ok(row.querySelector('[data-gathering-task-switched-off]'), 'the switched-off chip');
    assert.ok(row.classList.contains('is-muted'), 'a disabled task is muted');
  });

  it('renders its facts and duration through their keys', async () => {
    const task = {
      id: 't1',
      name: 'Forage',
      enabled: true,
      staminaCost: 3,
      resultGroups: [{ id: 'g', results: [] }],
      timeRequirement: { weeks: 2 },
    };
    const { row } = await mountRow(task);
    const fact = (id) => row.querySelector(`[data-gathering-task-meta="${id}"]`).textContent.trim();
    assert.equal(
      fact('mode'),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.Row.ResultSetOne', { count: '1' })
    );
    assert.equal(
      fact('environments'),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.Row.ActiveEnvironmentOne', { count: '1' })
    );
    assert.equal(
      fact('stamina'),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.Row.Stamina', { count: '3' })
    );
    const duration = row.querySelector('[data-gathering-task-duration]');
    assert.equal(duration.dataset.gatheringTaskDuration, 'immediate');
    assert.equal(
      duration.textContent.trim(),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.DurationImmediate')
    );
    // An untruncated name takes its own width, so the duration chip follows it on its line.
    assert.ok(!row.classList.contains('is-truncated'), 'the name is not truncated');
  });

  it('draws its biome, time and weather tags beneath it, an unknown id as stored', async () => {
    const task = { id: 't1', name: 'Forage', biomes: ['moor'], timeOfDay: ['dawn'], weather: [] };
    const { row } = await mountRow(task, { systemConfig: {} });
    const tags = row.querySelector(':scope .fabricate-list-row-aside [data-gathering-task-tags]');
    assert.deepEqual(
      [...tags.querySelectorAll('[data-gathering-task-tag]')].map((chip) => [
        chip.dataset.gatheringTaskTag,
        chip.textContent.trim(),
      ]),
      [
        ['biome', task.biomes[0]],
        ['timeOfDay', task.timeOfDay[0]],
      ]
    );
  });

  it('offers Duplicate and Delete from its menu with the system and task', async () => {
    const { root, row, calls } = await mountRow({ id: 't1', name: 'Forage', enabled: true });
    row.querySelector(':scope .fabricate-list-row-trailing [aria-haspopup]').click();
    await new Promise((done) => setTimeout(done, 0));
    const items = [...root.ownerDocument.querySelectorAll('[role="menuitem"]')];
    assert.equal(items.length, 2);
    items[0].click();
    row.querySelector(':scope .fabricate-list-row-trailing [aria-haspopup]').click();
    await new Promise((done) => setTimeout(done, 0));
    root.ownerDocument.querySelectorAll('[role="menuitem"]')[1].click();
    assert.deepEqual(calls, [
      ['duplicate', 's1', 't1'],
      ['remove', 's1', 't1'],
    ]);
  });
});
