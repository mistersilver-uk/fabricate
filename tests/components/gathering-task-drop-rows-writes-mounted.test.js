/**
 * What a d100 task's drop rule rows write, mounted in the editor: nothing for a task opened and
 * left alone; the stored order after a drag or an arrow; a typed amount; the subject fields a
 * cleared or a new component writes; and an amount edit on an item-only rule. Each row has one
 * remove, and the never-granted mark reads the system's failure rule.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-drop-writes-');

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

const COMPONENTS = Object.freeze([
  { id: 'cmp-ash', name: 'Ash', img: 'icons/ash.webp' },
  { id: 'cmp-ore', name: 'Ore', img: 'icons/ore.webp' },
]);
const RANKED = Object.freeze({ rewardSelectionMode: 'highestRankedDrop' });
const settle = () => new Promise((done) => setTimeout(done, 0));
const drop = (id, componentId, dropRate, extra = {}) => ({
  id,
  componentId,
  quantity: 1,
  dropRate,
  ...extra,
});
const taskOf = (dropRows) => ({ id: 'task-ash', name: 'Sift', dropRows, resultGroups: [] });
const fire = (node, type, init = {}) =>
  node.dispatchEvent(new globalThis.window.Event(type, { bubbles: true, ...init }));

/** Mounts the Drops tab, logging each writer's arguments under its name. */
async function mountRows(dropRows, props = {}) {
  const calls = [];
  const log =
    (name) =>
    (...args) => {
      calls.push([name, ...args]);
    };
  const root = await harness.mount({
    task: taskOf(dropRows),
    activeTab: 'results',
    resolutionMode: 'd100',
    managedItemOptions: COMPONENTS,
    onUpdateTask: log('task'),
    onAddDrop: log('add'),
    onSelectDrop: log('select'),
    onUpdateDrop: log('update'),
    onDeleteDrop: log('delete'),
    onImportDrop: log('import'),
    ...props,
  });
  return { root, calls };
}

const rowOf = (root, id) => root.querySelector(`[data-gathering-task-drop-id="${id}"]`);
const writes = (calls) => calls.filter(([name]) => name === 'update' || name === 'task');
const storedOrder = (calls) =>
  calls.findLast(([name]) => name === 'task')[1].dropRows.map((row) => row.id);

describe('what a d100 task’s drop rule rows write', () => {
  it('writes nothing for a task opened and left alone, so its Save stores the same rules', async () => {
    const legacy = { id: 'old', componentId: '', itemUuid: 'Item.abc', quantity: 2, dropRate: 20 };
    const { calls } = await mountRows(
      [
        drop('a', 'cmp-ash', 90, { quantityFormula: '1d4 + 1', enabled: false }),
        drop('b', 'cmp-ore', 3, { characterModifiers: [{ id: 'r1' }] }),
        legacy,
      ],
      { rewardRules: RANKED, selectedDropId: 'b' }
    );
    await settle();
    assert.deepEqual(writes(calls), []);
  });

  it('stores the order a drag of the first rule onto the third makes', async () => {
    const { root, calls } = await mountRows(
      [drop('a', 'cmp-ash', 5), drop('b', 'cmp-ore', 10), drop('c', 'cmp-ash', 20)],
      { rewardRules: RANKED }
    );
    fire(rowOf(root, 'a').querySelector('[data-sortable-grip]'), 'dragstart');
    fire(rowOf(root, 'c'), 'drop', { cancelable: true });
    assert.deepEqual(storedOrder(calls), ['b', 'c', 'a']);
  });

  it('stores the order an arrow down on a rule’s grip makes', async () => {
    const { root, calls } = await mountRows(
      [drop('a', 'cmp-ash', 5), drop('b', 'cmp-ore', 10), drop('c', 'cmp-ash', 20)],
      { rewardRules: RANKED }
    );
    rowOf(root, 'a')
      .querySelector('[data-sortable-grip]')
      .dispatchEvent(
        new globalThis.window.KeyboardEvent('keydown', {
          key: 'ArrowDown',
          bubbles: true,
          cancelable: true,
        })
      );
    assert.deepEqual(storedOrder(calls), ['b', 'a', 'c']);
  });

  it('writes a fixed amount typed as 4 as that quantity alone', async () => {
    const { root, calls } = await mountRows([drop('a', 'cmp-ash', 40)]);
    const input = rowOf(root, 'a').querySelector('input.manager-recipe-option-quantity');
    input.value = '4';
    fire(input, 'input');
    fire(input, 'change');
    assert.deepEqual(writes(calls).at(-1), ['update', 'a', { quantity: 4 }]);
  });

  it('writes the four subject fields empty from the clear cross, leaving the rule on', async () => {
    const { root, calls } = await mountRows([drop('a', 'cmp-ash', 40)]);
    rowOf(root, 'a').querySelector('[data-recipe-option-clear]').click();
    assert.deepEqual(writes(calls).at(-1), [
      'update',
      'a',
      { componentId: '', itemUuid: '', systemItemId: '', name: '' },
    ]);
  });

  it('keeps a switched-off rule off when another component replaces its own', async () => {
    const { root, calls } = await mountRows([drop('a', 'cmp-ash', 40, { enabled: false })]);
    rowOf(root, 'a').querySelector('[data-recipe-option-clear]').click();
    await harness.setProps({ task: taskOf([drop('a', '', 40, { enabled: false })]) });
    const search = rowOf(root, 'a').querySelector(':scope .manager-recipe-option-name-field input');
    search.focus();
    search.value = 'Ore';
    fire(search, 'input');
    await settle();
    const option = [...document.querySelectorAll('[role="option"]')].find((node) =>
      node.textContent.includes('Ore')
    );
    option.dispatchEvent(new globalThis.window.MouseEvent('mousedown', { bubbles: true }));
    option.click();
    await settle();
    const [, id, patch] = writes(calls).at(-1);
    assert.equal(id, 'a');
    assert.equal(patch.componentId, 'cmp-ore');
    assert.equal('enabled' in patch, false, 'the rule stays as it was');
  });

  it('writes an amount edit on an item-only rule without touching its item', async () => {
    const legacy = { id: 'old', componentId: '', itemUuid: 'Item.abc', quantity: 1, dropRate: 20 };
    const { root, calls } = await mountRows([legacy]);
    const input = rowOf(root, 'old').querySelector('input.manager-recipe-option-quantity');
    input.value = '3';
    fire(input, 'input');
    fire(input, 'change');
    assert.deepEqual(writes(calls).at(-1), ['update', 'old', { quantity: 3 }]);
  });

  it('draws one remove on each rule', async () => {
    const { root } = await mountRows([drop('a', 'cmp-ash', 40)]);
    const removes = rowOf(root, 'a').querySelectorAll(
      '[data-sortable-remove], [data-recipe-remove]'
    );
    assert.equal(removes.length, 1);
  });

  it('marks a rule never granted only where the system’s failure rule makes it so', async () => {
    // At 100%, the second rule alone hits faces 1 to 10, which a bar of 11 fails.
    const rows = [drop('a', 'cmp-ash', 90), drop('b', 'cmp-ore', 100)];
    const never = (root) =>
      Boolean(rowOf(root, 'b').querySelector('[data-gathering-drop-never-granted]'));
    const root = (await mountRows(rows, { rewardRules: RANKED })).root;
    assert.equal(never(root), false, 'every face is read with no failure rule');
    await harness.setProps({
      gatheringCheck: { d100: { failureRule: 'threshold', failureBelow: 11 } },
    });
    assert.equal(never(root), true, 'the faces it alone hits fail');
  });
});
