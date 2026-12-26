/**
 * The gathering task's Biomes card and its weather and time gates, mounted in the task editor's
 * Overview: a stored id the system no longer holds is still a row that can be removed, the empty
 * line shows only when nothing is stored, and adding or removing leaves focus on a live control.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const TASKS = 'FABRICATE.Admin.Manager.Environment.Tasks';
const BIOMES = [
  { id: 'forest', label: 'Forest', icon: 'fas fa-tree' },
  { id: 'cavern', label: 'Cavern', icon: 'fas fa-gem' },
  { id: 'marsh', label: 'Marsh', icon: 'fas fa-water' },
];

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-biomes-card-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

/** Mount one task's Overview, writing each patch back as the route model does. */
async function mountCard(task, props = {}) {
  const updates = [];
  let current = { id: 'task-1', name: 'Mine', dropRows: [], ...task };
  const root = await harness.mount({
    task: current,
    activeTab: 'overview',
    biomeOptions: BIOMES,
    ...props,
    onUpdateTask: (patch) => {
      updates.push(patch);
      current = { ...current, ...patch };
      void harness.setProps({ task: current });
    },
  });
  const card = () => root.querySelector('[data-gathering-task-biomes]');
  return {
    root,
    updates,
    card,
    rows: () =>
      [...card().querySelectorAll('[data-gathering-task-biome]')].map(
        (row) => row.dataset.gatheringTaskBiome
      ),
    empty: () => card().querySelector('[data-gathering-task-biomes-empty]'),
    trigger: () => card().querySelector('[data-gathering-task-biome-add]'),
    remove: (id) => card().querySelector(`[data-gathering-task-biome-remove="${id}"]`),
    settle: () => harness.setProps({}),
  };
}

describe('the task Biomes card', () => {
  it('draws an unknown stored id as a removable row, not as no biomes', async () => {
    const view = await mountCard({ biomes: ['volcano'] });
    assert.deepEqual(view.rows(), ['volcano']);
    assert.ok(!view.empty(), 'a stored id is not the empty line');
    const row = view.card().querySelector('[data-gathering-task-biome="volcano"]');
    assert.ok(row.querySelector('[data-gathering-task-biome-unknown]'), 'it is marked unknown');
    assert.equal(
      view.remove('volcano').getAttribute('aria-label'),
      localized(`${TASKS}.RemoveAvailabilityCondition`, { name: 'volcano' })
    );
    view.remove('volcano').click();
    await view.settle();
    assert.deepEqual(view.updates, [{ biomes: [] }]);
    assert.ok(view.empty(), 'with nothing stored the empty line shows');
    assert.ok(document.activeElement === view.trigger(), 'focus returns to Add biome');
  });

  it('moves focus to the next row’s Remove, and returns it to Add biome after an add', async () => {
    const view = await mountCard({ biomes: ['forest', 'cavern'] });
    assert.ok(!view.card().querySelector('[data-gathering-task-biome-unknown]'), 'both known');
    view.remove('forest').click();
    await view.settle();
    assert.deepEqual(view.rows(), ['cavern']);
    assert.ok(document.activeElement === view.remove('cavern'), 'the next row takes focus');

    view.trigger().click();
    await view.settle();
    const offered = [...document.querySelectorAll('[data-gathering-task-biome-option]')].map(
      (option) => option.dataset.gatheringTaskBiomeOption
    );
    assert.deepEqual(offered, ['forest', 'marsh'], 'only the unpicked biomes are offered');
    document.querySelector('[data-gathering-task-biome-option="marsh"]').click();
    await view.settle();
    assert.deepEqual(view.updates.at(-1), { biomes: ['cavern', 'marsh'] });
    assert.deepEqual(view.rows(), ['cavern', 'marsh']);
    assert.ok(document.activeElement === view.trigger(), 'focus returns to Add biome');
  });
});

describe('the task Biomes card’s rows and hint', () => {
  it('draws each stored id once, trimmed, and removing it writes the cleaned list', async () => {
    const view = await mountCard({ biomes: ['forest', ' forest ', '', 'forest'] });
    assert.deepEqual(view.rows(), ['forest']);
    view.remove('forest').click();
    await view.settle();
    assert.deepEqual(view.updates, [{ biomes: [] }]);
  });

  it('moves focus from a middle row to the next, and from the last row to the one before', async () => {
    const view = await mountCard({ biomes: ['forest', 'cavern', 'marsh'] });
    view.remove('cavern').click();
    await view.settle();
    assert.ok(document.activeElement === view.remove('marsh'), 'the next row takes focus');
    view.remove('marsh').click();
    await view.settle();
    assert.ok(document.activeElement === view.remove('forest'), 'the previous row takes focus');
  });

  it('adds the d100 note to its hint only for a d100 task', async () => {
    const d100Note = localized(`${TASKS}.BiomesHintD100`);
    for (const [resolutionMode, noted] of [
      ['d100', true],
      ['routed', false],
    ]) {
      const view = await mountCard({ biomes: [] }, { resolutionMode });
      const text = view.card().textContent;
      assert.ok(text.includes(localized(`${TASKS}.BiomesHint`)), `${resolutionMode} has the hint`);
      assert.equal(text.includes(d100Note), noted, `${resolutionMode} d100 note`);
      await harness.remount();
    }
  });
});

describe('the task Biomes card’s empty states', () => {
  const panelText = () => document.querySelector('.manager-travel-popover')?.textContent ?? '';

  it('names the list, and says an empty list matches every Automatic environment', async () => {
    const view = await mountCard({ biomes: ['forest'] });
    const list = view.card().querySelector('ul');
    assert.equal(list.getAttribute('aria-label'), localized(`${TASKS}.BiomesTitle`));
    view.remove('forest').click();
    await view.settle();
    assert.equal(view.empty().dataset.gatheringTaskBiomesEmpty, 'empty');
    assert.ok(view.empty().textContent.includes(localized(`${TASKS}.BiomesEmpty`)));
  });

  it('says when every biome is picked', async () => {
    const view = await mountCard({ biomes: ['forest', 'cavern', 'marsh'] });
    view.trigger().click();
    await view.settle();
    assert.ok(panelText().includes(localized(`${TASKS}.NoBiomesLeft`)));
  });

  it('says a system with no biomes has none yet, and where to add them', async () => {
    const view = await mountCard({ biomes: [] }, { biomeOptions: [] });
    assert.equal(view.empty().dataset.gatheringTaskBiomesEmpty, 'none');
    assert.ok(view.empty().textContent.includes(localized(`${TASKS}.BiomesNone`)));
    view.trigger().click();
    await view.settle();
    assert.ok(panelText().includes(localized(`${TASKS}.NoBiomesYet`)));
    assert.ok(panelText().includes(localized(`${TASKS}.BiomesWhere`)));
    assert.ok(!panelText().includes(localized(`${TASKS}.NoBiomesLeft`)), 'not "none left"');
  });
});

describe('the task When card', () => {
  it('draws an unknown stored weather id as a chip, not as any weather', async () => {
    const view = await mountCard(
      { weather: ['ashfall'] },
      {
        conditionSettings: {
          weather: { enabled: true, values: [{ id: 'clear', label: 'Clear' }] },
        },
      }
    );
    const field = view.root.querySelector('[data-gathering-task-field="weather"]');
    const pills = [...field.querySelectorAll('[data-gathering-task-availability-pill="weather"]')];
    assert.deepEqual(
      pills.map((pill) => pill.dataset.conditionId),
      ['ashfall']
    );
    assert.ok(!field.querySelector('.manager-empty'), 'a stored id is not the empty line');
    assert.ok(
      !view.root.querySelector('[data-gathering-task-availability-off]'),
      'weather is on, so nothing says it is not checked'
    );
  });

  it('offers each kind its own system values, time of day first', async () => {
    const view = await mountCard(
      { weather: [], timeOfDay: [] },
      {
        conditionSettings: {
          weather: { enabled: true, values: [{ id: 'clear', label: 'Clear' }] },
          timeOfDay: { enabled: true, values: [{ id: 'dawn', label: 'Dawn' }] },
        },
      }
    );
    const fields = [
      ...view.root
        .querySelector('[data-gathering-task-availability]')
        .querySelectorAll('[data-gathering-task-field]'),
    ];
    assert.deepEqual(
      fields.map((field) => field.dataset.gatheringTaskField),
      ['timeOfDay', 'weather']
    );
    for (const [kind, expected] of [
      ['weather', ['clear']],
      ['timeOfDay', ['dawn']],
    ]) {
      const field = view.root.querySelector(`[data-gathering-task-field="${kind}"]`);
      field.querySelector('.manager-condition-menu-button').click();
      await view.settle();
      const offered = [
        ...document.querySelectorAll(`[data-gathering-task-availability-option="${kind}"]`),
      ].map((option) => option.dataset.conditionId);
      assert.deepEqual(offered, expected, `${kind} offers its own values`);
      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      await view.settle();
    }
  });

  it('says a switched-off kind’s list is not checked', async () => {
    const view = await mountCard(
      { weather: ['clear'] },
      {
        conditionSettings: {
          weather: { enabled: false, values: [] },
          timeOfDay: { enabled: true },
        },
      }
    );
    const off = [...view.root.querySelectorAll('[data-gathering-task-availability-off]')];
    assert.deepEqual(
      off.map((line) => [line.dataset.gatheringTaskAvailabilityOff, line.textContent.trim()]),
      [['weather', localized(`${TASKS}.WeatherOff`)]]
    );
  });
});
