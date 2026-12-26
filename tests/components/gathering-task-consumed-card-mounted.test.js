/**
 * The gathering task editor's Consumed on the attempt card, mounted in the editor: the ingredient
 * rows over the task's `consumedRequirements`, an adder and `or…` offering Component, Tag and
 * Essence alone, each edit one `{ consumedRequirements }` patch, an empty catalogue's state, and
 * the Validation warnings for a row a save would drop and a reference the system lost.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const TASKS = 'FABRICATE.Admin.Manager.Environment.Tasks';
const CARD = '[data-gathering-task-consumed]';
const CATALOGUE = {
  componentOptions: [
    { id: 'coal', name: 'Coal', img: '' },
    { id: 'bait', name: 'Bait', img: '' },
  ],
  essenceOptions: [{ id: 'fire', name: 'Fire', icon: 'fas fa-fire' }],
  itemTags: ['lure'],
  tagComponentCounts: { lure: 1 },
};
const coal = (quantity = 1) => ({ quantity, match: { type: 'component', componentId: 'coal' } });

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-consumed-card-');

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

const settle = async () => {
  await tick();
  flushSync();
};

/** Mount one task, its patches written back as the host does; `catalogue` is what rows name. */
async function mountTask(fields, { catalogue = CATALOGUE } = {}) {
  const updates = [];
  let current = { id: 'task-1', name: 'Fish', dropRows: [], ...fields };
  const root = await harness.mount({
    task: current,
    activeTab: 'overview',
    studio: taskStudioOf({
      mode: 'd100',
      tools: [],
      toolsLibrary: [],
      consumedCatalogue: catalogue,
    }),
    onTabChange: (next) => void harness.setProps({ activeTab: next }),
    onUpdateTask: (patch) => {
      updates.push(patch);
      current = { ...current, ...patch };
      void harness.setProps({ task: current });
    },
  });
  return {
    root,
    updates,
    card: () => root.querySelector(CARD),
    group: (id) => root.querySelector(`${CARD} [data-recipe-group-id="${id}"]`),
    /** Open the menu `trigger` opens and return its items' hooks. */
    menuHooks: async (trigger, items) => {
      trigger.dispatchEvent(new globalThis.window.MouseEvent('mousedown', { bubbles: true }));
      trigger.click();
      await settle();
      return [...document.querySelectorAll(items)].map((item) =>
        item.getAttribute('data-menu-item')
      );
    },
    /** Open the Validation tab and press the View of the row `id`. */
    viewRow: async (id) => {
      await harness.setProps({ activeTab: 'validation' });
      const row = root.querySelector(`[data-gathering-task-validation-check="${id}"]`);
      assert.ok(Boolean(row), `the ${id} row is drawn`);
      assert.match(row.className, /\bis-warn\b/);
      row.querySelector('[data-gathering-task-validation-view]').click();
      await settle();
      await settle();
    },
  };
}

describe('the Consumed on the attempt card', () => {
  it('offers Component, Tag and Essence alone, from the adder and from or…', async () => {
    const view = await mountTask({ consumedRequirements: [{ id: 'g1', options: [coal()] }] });
    const card = view.card();
    assert.ok(Boolean(card.querySelector('[data-gathering-task-consumed-optional]')));
    const adder = card.querySelector('[data-recipe-add="ingredient"]');
    assert.equal(adder.getAttribute('aria-label'), localized(`${TASKS}.AddConsumed`));
    assert.deepEqual(
      await view.menuHooks(adder, '.manager-recipe-ingredient-menu [role="menuitem"]'),
      ['ingredient-component', 'ingredient-tag', 'ingredient-essence']
    );
    document.body.dispatchEvent(new globalThis.window.KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
    assert.deepEqual(
      await view.menuHooks(
        view.group('g1').querySelector('.manager-recipe-or-trigger'),
        '.manager-recipe-or-menu [role="menuitem"]'
      ),
      ['alternative-component', 'alternative-tag', 'alternative-essence']
    );
  });

  it('writes a picked component as one consumed requirement', async () => {
    const view = await mountTask({});
    assert.ok(view.card().textContent.includes(localized(`${TASKS}.ConsumedEmpty`)));
    await view.menuHooks(
      view.card().querySelector('[data-recipe-add="ingredient"]'),
      '.manager-recipe-ingredient-menu [role="menuitem"]'
    );
    document.querySelector('[data-menu-item="ingredient-component"]').click();
    await settle();
    const search = view.card().querySelector('[data-recipe-option-search]');
    search.value = 'Coal';
    search.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await settle();
    document.querySelector('[data-recipe-option-suggestion="coal"]').click();
    await settle();
    const [group] = view.updates.at(-1).consumedRequirements;
    assert.deepEqual(group.options, [coal()]);
  });

  it('writes a tag row’s All and a quantity, and Remove empties the list', async () => {
    const tag = { quantity: 2, match: { type: 'tags', tags: ['lure'], tagMatch: 'any' } };
    const view = await mountTask({ consumedRequirements: [{ id: 'g1', options: [tag] }] });
    view.group('g1').querySelector(':scope [data-recipe-tag-match="all"] input').click();
    await settle();
    assert.equal(view.updates.at(-1).consumedRequirements[0].options[0].match.tagMatch, 'all');

    const stepper = view.group('g1').querySelector('input[data-recipe-option-quantity]');
    stepper.value = '5';
    stepper.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    stepper.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await settle();
    assert.equal(view.updates.at(-1).consumedRequirements[0].options[0].quantity, 5);

    view.group('g1').querySelector('[data-recipe-remove]:not([data-recipe-remove="tag"])').click();
    await settle();
    assert.deepEqual(view.updates.at(-1).consumedRequirements, []);
  });

  it('writes nothing while a stored list is only drawn', async () => {
    const view = await mountTask({ consumedRequirements: [{ id: 'g1', options: [coal(2)] }] });
    await settle();
    assert.equal(view.updates.length, 0);
  });

  it('gives a system with nothing to name its own state, and draws stored rows over it', async () => {
    const empty = { componentOptions: [], essenceOptions: [], itemTags: [] };
    const view = await mountTask({}, { catalogue: empty });
    assert.ok(Boolean(view.card().querySelector('[data-gathering-task-consumed-library-empty]')));
    assert.ok(view.card().querySelector('[data-recipe-add="ingredient"]') === null, 'no adder');
    await harness.remount();
    const held = await mountTask(
      { consumedRequirements: [{ id: 'g1', options: [coal()] }] },
      { catalogue: empty }
    );
    assert.ok(Boolean(held.group('g1')), 'a stored row is still drawn');
    await harness.remount();
    const tagged = await mountTask({}, { catalogue: { ...empty, itemTags: ['lure'] } });
    const adder = tagged.card().querySelector('[data-recipe-add="ingredient"]');
    assert.ok(Boolean(adder), 'a system with only tags can still name one');
  });

  it('drops a half-typed search when another task opens on the same group id', async () => {
    const blank = { quantity: 1, match: { type: 'component', componentId: null } };
    const consumedRequirements = [{ id: 'consumed-1', options: [blank] }];
    const view = await mountTask({ consumedRequirements });
    const search = () => view.card().querySelector('[data-recipe-option-search]');
    search().value = 'Coa';
    search().dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await settle();
    assert.equal(search().value, 'Coa');
    await harness.setProps({
      task: { id: 'task-2', name: 'Dig', dropRows: [], consumedRequirements },
    });
    await settle();
    assert.equal(search().value, '', 'the next task opens with an empty search');
  });
});

describe('the consumed Validation warnings', () => {
  it('warns about a component the system lost, and its View lands on the group', async () => {
    const gone = { quantity: 1, match: { type: 'component', componentId: 'gone' } };
    const view = await mountTask({ consumedRequirements: [{ id: 'g1', options: [gone] }] });
    assert.ok(Boolean(view.group('g1').querySelector('[data-recipe-option-missing="gone"]')));
    await view.viewRow('consumedStale-1');
    const box = view.root.querySelector('[data-validation-target="ingredient-group-g1"]');
    assert.ok(box.contains(document.activeElement), 'the group holding it takes focus');
  });

  it('warns about an essence the system lost, and its View lands on that group', async () => {
    const gone = { quantity: 1, match: { type: 'essence', essenceId: 'gone', amount: 2 } };
    const view = await mountTask({
      consumedRequirements: [
        { id: 'g1', options: [coal()] },
        { id: 'g2', options: [gone] },
      ],
    });
    const search = view.group('g2').querySelector('[data-recipe-option-search]');
    assert.ok(Boolean(search), 'the row asks for another essence');
    await view.viewRow('consumedStale-1');
    const box = view.root.querySelector('[data-validation-target="ingredient-group-g2"]');
    assert.ok(box.contains(document.activeElement), 'the second group takes focus');
  });

  it('warns about an alternative left unpicked beside a picked one', async () => {
    const blank = { quantity: 1, match: { type: 'component', componentId: null } };
    const view = await mountTask({
      consumedRequirements: [{ id: 'g1', options: [coal(), blank] }],
    });
    await view.viewRow('consumedIncomplete-1');
  });

  it('warns about a row a save would drop, and its View lands on the group', async () => {
    const blank = { quantity: 1, match: { type: 'component', componentId: null } };
    const view = await mountTask({ consumedRequirements: [{ id: 'g2', options: [blank] }] });
    await view.viewRow('consumedIncomplete-1');
    const box = view.root.querySelector('[data-validation-target="ingredient-group-g2"]');
    assert.ok(box.contains(document.activeElement), 'the group holding it takes focus');
  });

  it('passes a task that consumes what the system holds', async () => {
    const view = await mountTask({ consumedRequirements: [{ id: 'g1', options: [coal()] }] });
    await harness.setProps({ activeTab: 'validation' });
    const row = view.root.querySelector('[data-gathering-task-validation-check="consumed"]');
    assert.match(row.className, /\bis-pass\b/);
  });
});
