/**
 * A d100 task's drop rules, mounted in the editor: each rule a component picker row in the ordered
 * list, with its chance, rarity, Fixed | Rolled amount, warnings and modifier count; the reorder
 * that only ranked modes offer; the adder that takes a dropped Item or component; and where focus
 * goes after an add or a remove.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-drop-rows-');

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

const TASKS = 'FABRICATE.Admin.Manager.Environment.Tasks';
const COMPONENTS = Object.freeze([
  { id: 'cmp-ash', name: 'Ash', img: 'icons/ash.webp' },
  { id: 'cmp-ore', name: 'Ore', img: 'icons/ore.webp' },
]);
const settle = () => new Promise((done) => setTimeout(done, 0));
const drop = (id, componentId, dropRate, extra = {}) => ({
  id,
  componentId,
  quantity: 1,
  dropRate,
  ...extra,
});
const taskOf = (dropRows) => ({ id: 'task-ash', name: 'Sift', dropRows, resultGroups: [] });

/** Mounts the Drops tab, logging each writer's arguments under its name. */
async function mountRows(dropRows, { rewardRules = null, selectedDropId = '', on = {} } = {}) {
  const calls = [];
  const log =
    (name) =>
    (...args) => {
      calls.push([name, ...args]);
      on[name]?.(...args);
    };
  const root = await harness.mount({
    task: taskOf(dropRows),
    activeTab: 'results',
    resolutionMode: 'd100',
    rewardRules,
    selectedDropId,
    managedItemOptions: COMPONENTS,
    onUpdateTask: log('task'),
    onAddDrop: log('add'),
    onSelectDrop: log('select'),
    onUpdateDrop: log('update'),
    onDeleteDrop: log('delete'),
    onImportDrop: log('import'),
  });
  return { root, calls };
}

const rowOf = (root, id) => root.querySelector(`[data-gathering-task-drop-id="${id}"]`);
const callsOf = (calls, name) =>
  calls.filter((call) => call[0] === name).map((call) => call.slice(1));

function dropOn(element, data) {
  const event = new globalThis.window.Event('drop', { bubbles: true, cancelable: true });
  event.dataTransfer = { getData: () => JSON.stringify(data) };
  element.dispatchEvent(event);
}

describe('a d100 task’s drop rule rows', () => {
  it('draws each rule as a named component row with its chance and rarity', async () => {
    const { root } = await mountRows([drop('a', 'cmp-ash', 90), drop('b', 'cmp-ore', 3)]);
    const list = root.querySelector(
      ':scope [data-gathering-task-drop-rules] .fabricate-sortable-list'
    );
    assert.equal(list.getAttribute('aria-label'), localized(`${TASKS}.DropRules`));
    const a = rowOf(root, 'a');
    assert.equal(a.querySelector('[data-recipe-option-chosen]').textContent.trim(), 'Ash');
    assert.equal(a.querySelector(':scope .manager-drop-rate-percent input').value, '90');
    assert.ok(
      mentions(
        a.querySelector('[data-gathering-drop-rarity]').textContent,
        `${TASKS}.DropRows.Band.Common`
      )
    );
    const b = rowOf(root, 'b');
    assert.equal(
      b.querySelector('[data-gathering-drop-rarity]').dataset.gatheringDropRarity,
      'is-legendary'
    );
  });

  it('writes a picked component, enabling the rule, and a changed chance', async () => {
    const { root, calls } = await mountRows([drop('a', '', 25)]);
    const range = rowOf(root, 'a').querySelector('input[type="range"]');
    range.value = '40';
    range.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    assert.deepEqual(callsOf(calls, 'update').at(-1), ['a', { dropRate: 40 }]);
    const search = rowOf(root, 'a').querySelector(':scope .manager-recipe-option-name-field input');
    search.focus();
    search.value = 'Ore';
    search.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await settle();
    const option = [...document.querySelectorAll('[role="option"]')].find((node) =>
      node.textContent.includes('Ore')
    );
    option.dispatchEvent(new globalThis.window.MouseEvent('mousedown', { bubbles: true }));
    option.click();
    await settle();
    assert.deepEqual(callsOf(calls, 'update').at(-1), [
      'a',
      { componentId: 'cmp-ore', itemUuid: '', systemItemId: '', name: '', enabled: true },
    ]);
  });

  it('switches the amount to Rolled and back to Fixed, which writes the formula away', async () => {
    const { root, calls } = await mountRows([drop('a', 'cmp-ash', 25)]);
    const row = rowOf(root, 'a');
    const rolled = row.querySelector(':scope [data-recipe-option-amount-mode="rolled"] input');
    rolled.checked = true;
    rolled.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await settle();
    const field = row.querySelector('[data-recipe-option-formula]');
    field.value = '2d6 + @abilities.str.mod';
    field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    assert.deepEqual(callsOf(calls, 'update').at(-1), [
      'a',
      { quantityFormula: '2d6 + @abilities.str.mod' },
    ]);
    await harness.setProps({
      task: taskOf([drop('a', 'cmp-ash', 25, { quantityFormula: '2d6 + @abilities.str.mod' })]),
    });
    const fixed = rowOf(root, 'a').querySelector(
      ':scope [data-recipe-option-amount-mode="fixed"] input'
    );
    fixed.checked = true;
    fixed.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    const [id, patch] = callsOf(calls, 'update').at(-1);
    assert.equal(id, 'a');
    assert.deepEqual(Object.entries(patch), [['quantityFormula', undefined]]);
  });

  it('opens a stored expression on Rolled, and a fixed amount on its stepper', async () => {
    const { root } = await mountRows([
      drop('a', 'cmp-ash', 40, { quantity: 2, quantityFormula: '1d4 + 1' }),
      drop('b', 'cmp-ore', 40, { quantity: 2 }),
    ]);
    const rolled = rowOf(root, 'a');
    assert.ok(
      rolled.querySelector(':scope [data-recipe-option-amount-mode="rolled"] input').checked
    );
    assert.equal(rolled.querySelector('[data-recipe-option-formula]').value, '1d4 + 1');
    const fixed = rowOf(root, 'b');
    assert.ok(fixed.querySelector(':scope [data-recipe-option-amount-mode="fixed"] input').checked);
    assert.equal(Boolean(fixed.querySelector('[data-recipe-option-formula]')), false);
    assert.equal(fixed.querySelector('input.manager-recipe-option-quantity').value, '2');
  });

  it('filters the rules by name from the search above them, which hides order', async () => {
    const { root } = await mountRows([drop('a', 'cmp-ash', 5), drop('b', 'cmp-ore', 50)], {
      rewardRules: { rewardSelectionMode: 'highestRankedDrop' },
    });
    const card = root.querySelector('[data-gathering-task-drop-rules]');
    const search = card.querySelector(':scope [data-gathering-drop-search] input');
    const list = card.querySelector(':scope .fabricate-sortable-list');
    assert.ok(
      search.compareDocumentPosition(list) & globalThis.window.Node.DOCUMENT_POSITION_FOLLOWING,
      'the search sits above the rows'
    );
    search.value = 'or';
    search.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await settle();
    assert.equal(Boolean(rowOf(root, 'a')), false);
    const b = rowOf(root, 'b');
    assert.ok(b, 'Ore matches');
    assert.equal(Boolean(b.querySelector('[data-sortable-grip], [data-sortable-ordinal]')), false);
    search.value = 'zzz';
    search.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await settle();
    const empty = card.querySelector('[data-gathering-drop-search-empty]');
    assert.ok(mentions(empty.textContent, `${TASKS}.EmptyDropSearchTitle`));
  });

  it('marks a rule the Rewards rule never keeps, and counts a rule’s modifiers', async () => {
    const modifiers = { biome: [{ id: 'm1' }], timeOfDay: [], weather: [{ id: 'm2' }] };
    const { root } = await mountRows([
      drop('a', 'cmp-ash', 90, { conditionModifiers: modifiers }),
      drop('b', 'cmp-ore', 5, { characterModifiers: [{ id: 'r1' }] }),
    ]);
    assert.equal(
      Boolean(rowOf(root, 'a').querySelector('[data-gathering-drop-never-granted]')),
      false
    );
    const never = rowOf(root, 'b').querySelector('[data-gathering-drop-never-granted]');
    assert.ok(mentions(never.textContent, `${TASKS}.DropRows.NeverGranted`));
    assert.equal(
      rowOf(root, 'a').querySelector('[data-gathering-drop-modifiers]').dataset
        .gatheringDropModifiers,
      '2'
    );
    const one = rowOf(root, 'b').querySelector('[data-gathering-drop-modifiers]');
    assert.ok(mentions(one.textContent, `${TASKS}.DropRows.ModifierOne`));
  });

  it('draws a legacy item rule as a Legacy item, and lists it in Validation', async () => {
    const legacy = { id: 'old', componentId: '', itemUuid: 'Item.abc', quantity: 1, dropRate: 20 };
    const { root } = await mountRows([drop('a', 'cmp-ash', 50), legacy]);
    const face = rowOf(root, 'old').querySelector('[data-recipe-option-missing]');
    assert.equal(face.dataset.recipeOptionMissing, 'Item.abc');
    assert.ok(mentions(face.textContent, `${TASKS}.DropRows.LegacyItem`));
    await harness.setProps({ activeTab: 'validation' });
    assert.ok(mentions(root.textContent, `${TASKS}.Validation.LegacyItemDetail`));
  });

  it('numbers and reorders the rules, writing the new order, except under All successful drops', async () => {
    const rows = [drop('a', 'cmp-ash', 5), drop('b', 'cmp-ore', 50)];
    const { root, calls } = await mountRows(rows, {
      rewardRules: { rewardSelectionMode: 'highestRankedDrop' },
    });
    assert.equal(rowOf(root, 'b').querySelector('[data-sortable-ordinal]').textContent, '2');
    rowOf(root, 'b').querySelector('[data-sortable-move="up"]').click();
    const [patch] = callsOf(calls, 'task').at(-1);
    assert.deepEqual(
      patch.dropRows.map((row) => row.id),
      ['b', 'a']
    );
    await harness.setProps({ rewardRules: { rewardSelectionMode: 'allDrops' } });
    const b = rowOf(root, 'b');
    assert.equal(
      Boolean(
        b.querySelector('[data-sortable-grip], [data-sortable-move], [data-sortable-ordinal]')
      ),
      false
    );
  });

  it('selects a rule for the rail when focus enters its row', async () => {
    const { root, calls } = await mountRows([drop('a', 'cmp-ash', 5), drop('b', 'cmp-ore', 50)], {
      selectedDropId: 'a',
    });
    assert.ok(rowOf(root, 'a').classList.contains('is-selected'));
    rowOf(root, 'b').querySelector('input[type="range"]').focus();
    assert.deepEqual(callsOf(calls, 'select'), [['b']]);
  });

  it('adds a rule from a dropped component or Item on the adder', async () => {
    const { root, calls } = await mountRows([]);
    const adder = root.querySelector('.manager-gathering-drop-adder');
    dropOn(adder, { type: 'FabricateManagedComponent', componentId: 'cmp-ore' });
    assert.deepEqual(callsOf(calls, 'add'), [[{ componentId: 'cmp-ore' }]]);
    const item = { type: 'Item', uuid: 'Item.x' };
    dropOn(adder.querySelector('[data-item-drop-zone]'), item);
    assert.deepEqual(callsOf(calls, 'import'), [[item]]);
  });

  it('focuses the new rule’s search after Add drop rule', async () => {
    const rows = [drop('a', 'cmp-ash', 5)];
    const added = drop('new', '', 25);
    const { root } = await mountRows(rows, {
      on: {
        add: () => harness.setProps({ task: taskOf([...rows, added]), selectedDropId: 'new' }),
      },
    });
    root.querySelector('[data-gathering-add-drop="footer"]').click();
    await settle();
    await settle();
    const search = rowOf(root, 'new').querySelector(
      ':scope .manager-recipe-option-name-field input'
    );
    assert.ok(document.activeElement === search, 'focus is in the new rule’s search');
  });

  it('hands focus to the next rule’s remove, or to Add drop rule after the last', async () => {
    let rows = [drop('a', 'cmp-ash', 5), drop('b', 'cmp-ore', 50)];
    const { root } = await mountRows(rows, {
      on: {
        delete: (id) => {
          rows = rows.filter((row) => row.id !== id);
          return harness.setProps({ task: taskOf(rows) });
        },
      },
    });
    rowOf(root, 'a').querySelector('[data-sortable-remove]').click();
    await settle();
    await settle();
    const next = rowOf(root, 'b').querySelector('[data-sortable-remove]');
    assert.ok(document.activeElement === next, 'focus is on the next rule’s remove');
    rowOf(root, 'b').querySelector('[data-sortable-remove]').click();
    await settle();
    await settle();
    const adder = root.querySelector('[data-gathering-add-drop="footer"]');
    assert.ok(document.activeElement === adder, 'focus is on Add drop rule');
  });
});
