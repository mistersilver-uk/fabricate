/**
 * The browsed gathering task's inspector, mounted: its verbs reach the task studio with the task,
 * its chips, facts, list and environments render through their keys, and focus follows a
 * Duplicate or a Delete to the row that takes the selection.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { DEFAULT_GATHERING_TASK_IMG } from '../../src/gatheringImageDefaults.js';
import { statusChipTone } from '../../src/ui/svelte/util/statusChipTone.js';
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
  // Duplicate answers its copy and Delete true, as the store's accepted writes do.
  const answers = { duplicate: { id: 't1-copy' }, remove: true };
  const record =
    (action) =>
    (...args) => {
      calls.push([action, ...args]);
      return answers[action];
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
    assert.equal(verb('duplicate').textContent.trim(), rendered(`${BROWSE}.Duplicate`));
    verb('edit').click();
    verb('duplicate').click();
    verb('delete').click();
    assert.deepEqual(calls, [
      ['edit', 't1'],
      ['duplicate', 's1', 't1'],
      ['remove', 's1', 't1'],
    ]);
  });

  it('lays the foot out as a primary Edit over a Duplicate and a danger Delete', async () => {
    const { inspector } = await mountInspector(baseTask);
    const verb = (id) => inspector.querySelector(`[data-gathering-task-action="${id}"]`);
    const pair = inspector.querySelector('.manager-gathering-task-browse-verbs');
    assert.ok(verb('edit').classList.contains('is-primary'), 'Edit is primary');
    assert.ok(!pair.contains(verb('edit')), 'Edit sits above the pair');
    assert.ok(pair.contains(verb('duplicate')) && pair.contains(verb('delete')));
    assert.ok(verb('delete').classList.contains('is-danger'), 'Delete is danger');
    assert.ok(!verb('duplicate').classList.contains('is-danger'));
  });

  it('draws the switched-off chip, in its words and warning tone, in place of the status chip', async () => {
    const marker = { mode: 'routed', reason: 'otherMode' };
    const { inspector } = await mountInspector(
      { ...baseTask, enabled: false },
      { switchOff: { ready: false, marker } }
    );
    const chip = inspector.querySelector('[data-gathering-task-switched-off]');
    assert.equal(
      chip.textContent.trim(),
      rendered('FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Chip')
    );
    assert.ok(chip.classList.contains('is-warning'), 'the chip is a warning');
    assert.ok(!inspector.querySelector('[data-gathering-task-status]'));
  });

  it('draws the status chip in its tone for a disabled and an enabled task', async () => {
    let { inspector } = await mountInspector({ ...baseTask, enabled: false });
    let status = inspector.querySelector('[data-gathering-task-status]');
    assert.equal(status.dataset.gatheringTaskStatus, 'disabled');
    assert.equal(status.textContent.trim(), rendered('FABRICATE.Admin.Manager.StatusDisabled'));
    assert.ok(status.classList.contains(`is-${statusChipTone('subtle')}`));
    harness.remount();
    ({ inspector } = await mountInspector(baseTask));
    status = inspector.querySelector('[data-gathering-task-status]');
    assert.equal(status.dataset.gatheringTaskStatus, 'active');
    assert.equal(status.textContent.trim(), rendered('FABRICATE.Admin.Manager.StatusActive'));
    assert.ok(status.classList.contains(`is-${statusChipTone('success')}`));
  });

  it('draws its biome, time and weather tags, an id outside the vocabulary as stored', async () => {
    const { inspector } = await mountInspector({ ...baseTask, weather: ['rain'] });
    const chips = [...inspector.querySelectorAll('[data-gathering-task-tag]')];
    assert.deepEqual(
      chips.map((chip) => [chip.dataset.gatheringTaskTag, chip.textContent.trim()]),
      [
        ['biome', 'Forest'],
        ['biome', 'moor'],
        ['timeOfDay', 'dawn'],
        ['weather', 'rain'],
      ]
    );
    assert.ok(chips.at(-1).classList.contains('is-warning'), 'weather is a warning chip');
  });

  it('names the task, or says it is unnamed, and shows its description or the fallback', async () => {
    let { inspector } = await mountInspector({ ...baseTask, description: 'Hunts boar' });
    const title = () => inspector.querySelector('h2.manager-inspector-name');
    assert.deepEqual([title().textContent.trim(), title().title], ['Hunt', 'Hunt']);
    assert.ok(inspector.textContent.includes('Hunts boar'));
    assert.ok(
      !inspector.textContent.includes(rendered('FABRICATE.Admin.Manager.NoDescriptionAdded'))
    );
    harness.remount();
    ({ inspector } = await mountInspector({ ...baseTask, name: '' }));
    assert.equal(
      title().textContent.trim(),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.UnnamedTask')
    );
    assert.ok(
      inspector.textContent.includes(rendered('FABRICATE.Admin.Manager.NoDescriptionAdded'))
    );
  });

  it('draws the task art, or the default task art when it has none', async () => {
    const art = () =>
      inspector
        .querySelector(':scope .manager-gathering-task-browse-hero img')
        ?.getAttribute('src') ?? '';
    let { inspector } = await mountInspector({ ...baseTask, img: 'boar.webp' });
    assert.ok(art().endsWith('boar.webp'), art());
    harness.remount();
    ({ inspector } = await mountInspector(baseTask));
    assert.ok(art().endsWith(DEFAULT_GATHERING_TASK_IMG), art());
  });

  it("draws the four facts with their values and the mode's list with its art", async () => {
    const { inspector } = await mountInspector(
      // No time-of-day gate, so its one environment is active.
      { ...baseTask, timeOfDay: [], staminaCost: 4 },
      { staminaOn: true }
    );
    const value = (id) =>
      inspector
        .querySelector(`[data-gathering-task-fact="${id}"] [data-gathering-task-fact-value]`)
        .textContent.trim();
    assert.deepEqual(
      [...inspector.querySelectorAll('[data-gathering-task-fact]')].map(
        (fact) => fact.dataset.gatheringTaskFact
      ),
      ['mode', 'environments', 'duration', 'stamina']
    );
    assert.deepEqual([value('mode'), value('environments'), value('stamina')], ['1', '1', '4']);
    const list = inspector.querySelector('[data-gathering-task-list="d100"]');
    const label = list.querySelector(`#${list.getAttribute('aria-labelledby')}`);
    assert.equal(label.querySelector('h3').textContent.trim(), rendered(`${BROWSE}.DropRules`));
    const row = list.querySelector('[data-gathering-task-list-row="d1"]');
    assert.ok(row.textContent.includes('Hide'));
    assert.ok(row.textContent.includes(rendered(`${BROWSE}.Chance`, { chance: 90 })));
    assert.ok(row.querySelector('img').getAttribute('src').endsWith('hide.webp'));
  });

  it("names the list for the system's mode, and marks a Routed set that lists no tier", async () => {
    const task = {
      ...baseTask,
      resultGroups: [
        { id: 'g1', name: 'Success', checkOutcomeIds: ['great'], results: [] },
        { id: 'g2', name: 'Bonus', results: [] },
        { id: 'gf', name: '', role: 'failure', results: [] },
      ],
    };
    const { inspector } = await mountInspector(task, {
      mode: 'routed',
      routedTiers: [{ id: 'great', name: 'Success' }],
    });
    const list = inspector.querySelector('[data-gathering-task-list="routed"]');
    const rows = [...list.querySelectorAll('[data-gathering-task-list-row]')];
    assert.deepEqual(
      rows.map((row) => row.dataset.gatheringTaskListRow),
      ['g1', 'g2'],
      'the Failure set is not listed'
    );
    const chip = (row) => row.querySelector('[data-gathering-task-unmatched]');
    assert.ok(!chip(rows[0]), 'a matched set has no mark');
    assert.equal(chip(rows[1]).textContent.trim(), rendered(`${BROWSE}.NoTier`));
  });

  it('chips a set that holds a choice group Choice, beside its other marks', async () => {
    const group = { id: 'c1', alternatives: [{ id: 'a1', componentId: 'hide' }, { id: 'a2' }] };
    const task = {
      ...baseTask,
      resultGroups: [
        { id: 'g1', name: 'Success', checkOutcomeIds: ['great'], results: [group] },
        { id: 'g2', name: 'Bonus', results: [group] },
        { id: 'g3', name: 'Plain', checkOutcomeIds: ['great'], results: [{ id: 'r1' }] },
      ],
    };
    const { inspector } = await mountInspector(task, {
      mode: 'routed',
      routedTiers: [{ id: 'great', name: 'Success' }],
    });
    const rows = [...inspector.querySelectorAll('[data-gathering-task-list-row]')];
    const marks = (row) => ({
      choice: row.querySelector('[data-gathering-task-choice]')?.textContent.trim() ?? null,
      unmatched: row.querySelector('[data-gathering-task-unmatched]') !== null,
    });
    const choice = rendered(`${BROWSE}.Choice`);
    assert.deepEqual(rows.map(marks), [
      { choice, unmatched: false },
      { choice, unmatched: true },
      { choice: null, unmatched: false },
    ]);
  });

  it('says when its list is empty, through the inline empty state', async () => {
    const { inspector } = await mountInspector(
      { ...baseTask, resultGroups: [] },
      { mode: 'progressive' }
    );
    const empty = inspector.querySelector(
      ':scope [data-gathering-task-list="progressive"] [data-gathering-task-list-empty]'
    );
    assert.ok(empty.classList.contains('manager-empty') && empty.classList.contains('is-inline'));
    assert.equal(empty.textContent.trim(), rendered(`${BROWSE}.NoAwardSteps`));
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
    assert.deepEqual(
      [entry('e1'), entry('e2')].map((node) => node.dataset.gatheringTaskEnvironmentState),
      ['includedByMatch', 'excluded']
    );
    assert.ok(entry('e1').querySelector('[data-gathering-task-waiting]'), 'e1 waits on rain');
    assert.ok(
      !entry('e2').querySelector('[data-gathering-task-waiting]'),
      'an exclusion waits on nothing'
    );
    const value = inspector.querySelector(
      ':scope [data-gathering-task-fact="environments"] [data-gathering-task-fact-value]'
    );
    assert.equal(value.textContent.trim(), '0', 'a waiting environment is not active');
    const section = inspector.querySelector('[data-gathering-task-environments]');
    const label = section.querySelector(`#${section.getAttribute('aria-labelledby')}`);
    assert.equal(
      label.querySelector('h3').textContent.trim(),
      rendered('FABRICATE.Admin.Manager.Environment.Tasks.Environments')
    );
  });

  it('names each state in one word, with the full wording in the chip title', async () => {
    const other = { biomes: ['desert'] };
    const manual = { ...other, compositionMode: 'manual', enabledTaskIds: ['t1'] };
    const { inspector } = await mountInspector(baseTask, {
      environments: [
        forest('e1'),
        forest('e2', { ...other, forcedTaskIds: ['t1'] }),
        forest('e3', manual),
        forest('e4', { disabledTaskIds: ['t1'] }),
      ],
    });
    const chips = [...inspector.querySelectorAll('[data-composition-state]')];
    const COPY = 'FABRICATE.Admin.Manager.EnvironmentEditor.Composition';
    const drawn = chips.map((chip) => [
      chip.dataset.compositionState,
      chip.textContent.trim(),
      chip.title,
    ]);
    assert.deepEqual(drawn, [
      ['includedByMatch', rendered(`${COPY}.Included`), rendered(`${COPY}.IncludedByMatch`)],
      ['forceIncluded', rendered(`${COPY}.Forced`), rendered(`${COPY}.ForceIncluded`)],
      [
        'includedNotMatching',
        rendered(`${COPY}.Included`),
        rendered(`${COPY}.IncludedNotMatching`),
      ],
      ['excluded', rendered(`${COPY}.Excluded`), ''],
    ]);
  });

  it('says when no environment includes the task, and why while it is disabled', async () => {
    const empty = { environments: [] };
    let { inspector } = await mountInspector(baseTask, empty);
    const line = () => inspector.querySelector('[data-gathering-task-environments-empty]');
    assert.ok(line().classList.contains('is-inline'), 'the inline empty state');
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

  it("moves focus to the copy's row after Duplicate, and only for the copy", async () => {
    let { root, inspector } = await mountInspector(baseTask);
    drawRows(root, ['t1', 't2']);
    inspector.querySelector('[data-gathering-task-action="duplicate"]').click();
    drawRows(root, ['t1', 't1-copy', 't2']);
    await harness.setProps({ task: { ...baseTask, id: 't1-copy' } });
    await settle();
    assert.ok(root.ownerDocument.activeElement === rowButton(root, 't1-copy'), 'the copy');

    // A copy the filter hides keeps focus on Duplicate.
    harness.remount();
    ({ root, inspector } = await mountInspector(baseTask));
    drawRows(root, ['t1', 't2']);
    const press = inspector.querySelector('[data-gathering-task-action="duplicate"]');
    press.focus();
    press.click();
    await harness.setProps({ task: { ...baseTask, id: 't1-copy' } });
    await settle();
    assert.ok(
      root.ownerDocument.activeElement === press,
      'a hidden copy leaves focus on Duplicate'
    );
  });

  it('moves focus to the next row after Delete, the previous after the last, else to Create', async () => {
    const deleting = async (ids, from, after, selected) => {
      harness.remount();
      const { root, inspector } = await mountInspector({ ...baseTask, id: from });
      const create = root.ownerDocument.createElement('button');
      create.dataset.gatheringTaskCreate = '';
      root.append(create);
      drawRows(root, ids);
      inspector.querySelector('[data-gathering-task-action="delete"]').click();
      drawRows(root, after);
      await harness.setProps({ task: selected ? { ...baseTask, id: selected } : null });
      await settle();
      return { root, create };
    };
    let { root } = await deleting(['t0', 't1', 't2'], 't1', ['t0', 't2'], 't0');
    assert.ok(root.ownerDocument.activeElement === rowButton(root, 't2'), 'the next row');
    ({ root } = await deleting(['t0', 't1'], 't1', ['t0'], 't0'));
    assert.ok(root.ownerDocument.activeElement === rowButton(root, 't0'), 'the previous row');
    const empty = await deleting(['t1'], 't1', [], '');
    assert.ok(empty.root.ownerDocument.activeElement === empty.create, 'Create');
  });

  it('moves nothing, then or later, after a declined Delete or a refused Duplicate', async () => {
    for (const [verb, answer] of [
      ['delete', { remove: () => false }],
      ['delete', { remove: () => Promise.resolve(false) }],
      ['duplicate', { duplicate: () => null }],
    ]) {
      harness.remount();
      const { root, inspector } = await mountInspector(baseTask, answer);
      drawRows(root, ['t1', 't2', 't3']);
      const press = inspector.querySelector(`[data-gathering-task-action="${verb}"]`);
      press.focus();
      press.click();
      await settle();
      assert.ok(root.ownerDocument.activeElement === press, `${verb}: focus stays on the verb`);
      // A filter then hides the task, and a Create elsewhere selects a new one: focus stays on it.
      drawRows(root, ['t2', 't3']);
      const create = root.ownerDocument.createElement('button');
      root.append(create);
      create.focus();
      await harness.setProps({ task: { ...baseTask, id: 't3' } });
      await settle();
      assert.ok(root.ownerDocument.activeElement === create, `${verb}: no later focus move`);
    }
  });

  it('gives the verb back the focus a dialog took, unless the GM has moved on', async () => {
    const outcomes = [() => Promise.resolve(false), () => Promise.reject(new Error('refused'))];
    for (const remove of outcomes) {
      for (const moved of [false, true]) {
        harness.remount();
        let answer;
        const asked = new Promise((resolve) => (answer = resolve));
        const { root, inspector } = await mountInspector(baseTask, {
          remove: () => asked.then(remove),
        });
        root.classList.add('fabricate-manager');
        drawRows(root, ['t1', 't2']);
        const press = inspector.querySelector('[data-gathering-task-action="delete"]');
        press.focus();
        press.click();
        const dialogButton = root.ownerDocument.createElement('button');
        root.ownerDocument.body.append(dialogButton);
        dialogButton.focus();
        if (moved) rowButton(root, 't2').focus();
        answer();
        await settle();
        const expected = moved ? rowButton(root, 't2') : press;
        assert.ok(root.ownerDocument.activeElement === expected, `moved on: ${moved}`);
        dialogButton.remove();
      }
    }
  });

  it('sends focus to a later selection the Duplicate did not make only once it made one', async () => {
    const { root, inspector } = await mountInspector(baseTask);
    drawRows(root, ['t1', 't2', 't1-copy']);
    inspector.querySelector('[data-gathering-task-action="duplicate"]').click();
    await harness.setProps({ task: { ...baseTask, id: 't2' } });
    await settle();
    assert.ok(root.ownerDocument.activeElement === rowButton(root, 't2'), 'the selected row');
  });
});
