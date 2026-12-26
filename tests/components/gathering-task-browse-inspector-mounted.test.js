/**
 * The browsed gathering task's inspector, mounted: its verbs reach the task studio with the task,
 * its chips, facts, list and environments render through their keys, and focus follows a
 * Duplicate or a Delete to the row that takes the selection.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const INSPECTOR = 'src/ui/svelte/apps/manager/environment/GatheringTaskBrowseInspector.svelte';
const BROWSE = 'FABRICATE.Admin.Manager.Environment.Tasks.Browse';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-browse-inspector-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/appLocalizer.js',
    'src/utils/localizeWithFallback.js',
  ],
  // The inspector's closure is implied by `tests/helpers/impliedComponentModules.js`.
  compiledModules: [INSPECTOR],
  componentPath: INSPECTOR,
});

const forest = (id, extra = {}) => ({
  id,
  name: `Env ${id}`,
  craftingSystemId: 's1',
  enabled: true,
  biomes: ['forest'],
  ...extra,
});
const baseTask = {
  id: 't1',
  name: 'Hunt',
  enabled: true,
  biomes: ['forest', 'moor'],
  timeOfDay: ['dawn'],
  dropRows: [{ id: 'd1', componentId: 'hide', dropRate: 90 }],
  resultGroups: [{ id: 'g1', name: 'Success', results: [] }],
};
let restoreI18n;

/** Mount the inspector over `task`, recording every studio call as `[action, ...args]`. */
async function mountInspector(task, studioProps = {}) {
  const calls = [];
  const record =
    (action) =>
    (...args) => {
      calls.push([action, ...args]);
    };
  const studio = {
    mode: 'd100',
    staminaOn: false,
    environments: [forest('e1')],
    systemId: 's1',
    conditionSettings: null,
    systemConfig: {
      vocabularies: { biomes: { values: [{ id: 'forest', label: 'Forest' }] } },
    },
    components: [{ id: 'hide', name: 'Hide', img: 'hide.webp' }],
    switchOff: null,
    ...Object.fromEntries(
      ['select', 'edit', 'toggle', 'duplicate', 'remove'].map((name) => [name, record(name)])
    ),
    ...studioProps,
  };
  const root = await harness.mount({
    task,
    studio,
    environmentImage: (environment) => `${environment.id}.webp`,
    environmentName: (environment) => environment.name,
  });
  return { root, calls, inspector: root.querySelector('[data-gathering-task-inspector]') };
}

/** A stand-in task library beside the inspector, one row button per id. */
function drawRows(root, ids) {
  root.querySelector('[data-gathering-tasks-browser]')?.remove();
  const list = root.ownerDocument.createElement('div');
  list.dataset.gatheringTasksBrowser = '';
  for (const id of ids) {
    const row = root.ownerDocument.createElement('div');
    row.dataset.gatheringTaskId = id;
    const open = root.ownerDocument.createElement('button');
    open.className = 'fabricate-list-row-open';
    row.append(open);
    list.append(row);
  }
  root.append(list);
}
const rowButton = (root, id) =>
  root.querySelector(`[data-gathering-task-id="${id}"] .fabricate-list-row-open`);
const settle = () => new Promise((done) => setTimeout(done, 0));

describe('gathering task browse inspector, mounted', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('sends Edit, Duplicate and Delete to the studio with the system and task', async () => {
    const { inspector, calls } = await mountInspector(baseTask);
    const verb = (id) => inspector.querySelector(`[data-gathering-task-action="${id}"]`);
    assert.equal(
      verb('duplicate').textContent.trim(),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.Browse.Duplicate')
    );
    verb('edit').click();
    verb('duplicate').click();
    verb('delete').click();
    assert.deepEqual(calls, [
      ['edit', 't1'],
      ['duplicate', 's1', 't1'],
      ['remove', 's1', 't1'],
    ]);
  });

  it('draws the switched-off chip in place of the status chip', async () => {
    const marker = { mode: 'routed', reason: 'otherMode' };
    const { root } = await mountInspector(
      { ...baseTask, enabled: false },
      { switchOff: { ready: false, marker } }
    );
    assert.ok(
      root.querySelector(
        ':scope [data-gathering-task-inspector] [data-gathering-task-switched-off]'
      )
    );
    assert.ok(!root.querySelector('[data-gathering-task-status]'));
  });

  it('draws the status chip and the tags, an id outside the vocabulary as stored', async () => {
    const { inspector } = await mountInspector({ ...baseTask, enabled: false });
    const status = inspector.querySelector('[data-gathering-task-status]');
    assert.equal(status.dataset.gatheringTaskStatus, 'disabled');
    assert.equal(status.textContent.trim(), rendered('FABRICATE.Admin.Manager.StatusDisabled'));
    assert.deepEqual(
      [...inspector.querySelectorAll('[data-gathering-task-tag]')].map((chip) => [
        chip.dataset.gatheringTaskTag,
        chip.textContent.trim(),
      ]),
      [
        ['biome', 'Forest'],
        ['biome', 'moor'],
        ['timeOfDay', 'dawn'],
      ]
    );
  });

  it("draws the four facts and the mode's list", async () => {
    const { inspector } = await mountInspector(baseTask, { staminaOn: true });
    assert.deepEqual(
      [...inspector.querySelectorAll('[data-gathering-task-fact]')].map(
        (fact) => fact.dataset.gatheringTaskFact
      ),
      ['mode', 'environments', 'duration', 'stamina']
    );
    const list = inspector.querySelector('[data-gathering-task-list="d100"]');
    assert.ok(list.textContent.includes(rendered(`${BROWSE}.DropRules`)));
    const row = list.querySelector('[data-gathering-task-list-row="d1"]');
    assert.ok(row.textContent.includes('Hide'));
    assert.ok(row.textContent.includes(rendered(`${BROWSE}.Chance`, { chance: 90 })));
  });

  it('lists each environment with its state, and marks one waiting on its conditions', async () => {
    const { inspector } = await mountInspector(
      { ...baseTask, weather: ['rain'] },
      {
        environments: [forest('e1'), forest('e2', { disabledTaskIds: ['t1'] })],
        conditionSettings: { weather: { enabled: true, current: 'clear' } },
      }
    );
    const entry = (id) => inspector.querySelector(`[data-gathering-task-environment="${id}"]`);
    assert.ok(entry('e1').textContent.includes('Env e1'));
    assert.ok(entry('e1').querySelector('[data-gathering-task-waiting]'), 'e1 waits on rain');
    assert.ok(
      !entry('e2').querySelector('[data-gathering-task-waiting]'),
      'an exclusion waits on nothing'
    );
    const fact = inspector.querySelector('[data-gathering-task-fact="environments"]');
    assert.ok(fact.textContent.includes('0'), 'a waiting environment is not active');
  });

  it('says when no environment includes the task, and why while it is disabled', async () => {
    const empty = { environments: [] };
    let { inspector } = await mountInspector(baseTask, empty);
    const line = () => inspector.querySelector('[data-gathering-task-environments-empty]');
    assert.equal(line().textContent.trim(), rendered(`${BROWSE}.NoEnvironments`));
    harness.remount();
    ({ inspector } = await mountInspector({ ...baseTask, enabled: false }, empty));
    assert.equal(line().textContent.trim(), rendered(`${BROWSE}.NoEnvironmentsDisabled`));
  });

  it('draws the empty state with no task selected', async () => {
    const { root } = await mountInspector(null);
    assert.ok(!root.querySelector('[data-gathering-task-inspector]'));
    assert.ok(
      root.textContent.includes(rendered('FABRICATE.Admin.Manager.Environment.Tasks.SelectTask'))
    );
  });

  it("moves focus to the copy's row after Duplicate", async () => {
    const { root, inspector } = await mountInspector(baseTask);
    drawRows(root, ['t1', 't2']);
    inspector.querySelector('[data-gathering-task-action="duplicate"]').click();
    drawRows(root, ['t1', 't1-copy', 't2']);
    await harness.setProps({ task: { ...baseTask, id: 't1-copy' } });
    await settle();
    assert.ok(
      root.ownerDocument.activeElement === rowButton(root, 't1-copy'),
      'the copy has focus'
    );
  });

  it('moves focus to the next row after Delete, or to Create when the list empties', async () => {
    let { root, inspector } = await mountInspector(baseTask);
    drawRows(root, ['t0', 't1', 't2']);
    inspector.querySelector('[data-gathering-task-action="delete"]').click();
    drawRows(root, ['t0', 't2']);
    await harness.setProps({ task: { ...baseTask, id: 't0' } });
    await settle();
    assert.ok(root.ownerDocument.activeElement === rowButton(root, 't2'), 'the next row has focus');

    harness.remount();
    ({ root, inspector } = await mountInspector(baseTask));
    const create = root.ownerDocument.createElement('button');
    create.dataset.gatheringTaskCreate = '';
    root.append(create);
    drawRows(root, ['t1']);
    inspector.querySelector('[data-gathering-task-action="delete"]').click();
    drawRows(root, []);
    await harness.setProps({ task: null });
    await settle();
    assert.ok(root.ownerDocument.activeElement === create, 'Create has focus');
  });

  it('leaves focus alone when a Delete is declined', async () => {
    const { root, inspector } = await mountInspector(baseTask);
    drawRows(root, ['t1', 't2']);
    const remove = inspector.querySelector('[data-gathering-task-action="delete"]');
    remove.focus();
    remove.click();
    await harness.setProps({ task: { ...baseTask, id: 't2' } });
    await settle();
    assert.ok(root.ownerDocument.activeElement !== rowButton(root, 't2'), 'focus stays put');
  });
});
