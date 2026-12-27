/**
 * A d100 task's drop rules through the real manager: what a rule's opened row writes reaches Save
 * on that rule's id, through a reorder and a delete, and a reopened task reads it back. A rule
 * duplicates from its opened row with its latest edits, the system's modifier library reaches the
 * row, and a rule the selection returns to stays closed.
 */
import assert from 'node:assert/strict';
import { afterEach, before, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { headerSaveButton } from '../helpers/manager/managerQueries.js';
import { createStore } from '../helpers/manager/managerStoreFake.js';

import {
  assertNoTitledIconButton,
  managerComponents,
  managerLocalizer,
  settleBetweenTests,
  settleRouteExit,
  titledIconButtons,
} from './manager-mounted-shared.js';

let Component;
let mounted;
let target;

const rule = (id) => ({ id, componentId: 'c1', quantity: 1, dropRate: 40, enabled: true });
const BIOMES = ['forest', 'cavern'];
const WEATHER = ['clear', 'heavy-rain'];
const TIMES = ['dawn', 'day', 'night'];

const rowOf = (id) => target.querySelector(`[data-gathering-task-drop-id="${id}"]`);
const ids = () =>
  [...target.querySelectorAll('[data-gathering-task-drop-id]')].map(
    (node) => node.dataset.gatheringTaskDropId
  );
const openId = () =>
  target.querySelector('.is-expanded[data-gathering-task-drop-id]')?.dataset.gatheringTaskDropId;

async function settle() {
  await tick();
  await tick();
  flushSync();
  await settleRouteExit();
}

async function openTask() {
  target.querySelector('#manager-nav-gathering').click();
  await settle();
  target.querySelector('#manager-gathering-nav-tasks').click();
  await settle();
  const edit = [
    ...target.querySelectorAll(
      ':scope [data-gathering-task-id="task-herbs"] .fabricate-icon-button'
    ),
  ].find((button) => button.querySelector('i.fa-edit'));
  edit.click();
  await settle();
  target.querySelector('[data-gathering-task-tab="results"]').click();
  await settle();
}

async function mountTask(calls, storeOptions) {
  target = document.createElement('div');
  document.body.appendChild(target);
  mounted = mount(Component, {
    target,
    props: { store: createStore(calls, storeOptions), services: { openCurrentAdmin: () => {} } },
    context: managerLocalizer(),
  });
  flushSync();
  await openTask();
}

async function click(node) {
  node.click();
  await settle();
}

const disclose = (id) => click(target.querySelector(`[data-sortable-disclosure="${id}"]`));
const addCondition = (id, kind) =>
  click(
    rowOf(id).querySelector(
      `:scope [data-gathering-drop-condition-modifier-picker="${kind}"] .fabricate-icon-button`
    )
  );

async function typeQuantity(id, value) {
  const input = rowOf(id).querySelector('input.manager-recipe-option-quantity');
  input.value = value;
  input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
  input.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
  await settle();
}

async function save(calls) {
  await click(headerSaveButton(target));
  const saved = calls.findLast((call) => call[0] === 'updateGatheringLibraryTask');
  assert.equal(saved[2], 'task-herbs');
  return saved[3].dropRows;
}

const conditionIds = (row, kind) =>
  (row.conditionModifiers?.[kind] ?? []).map((m) => m.conditionId);

/** Register these cases in `manager-mounted.test.js`'s one describe. */
export function registerGatheringDropRulesCases() {
  before(async () => {
    ({ Component } = await managerComponents());
  });

  afterEach(async () => {
    const titled = titledIconButtons();
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    target = null;
    await settleBetweenTests();
    assertNoTitledIconButton(titled);
  });

  it('saves an opened rule’s modifiers and another rule’s amount on their own ids, through a reorder and a delete, and reads them back', async () => {
    const calls = [];
    await mountTask(calls, { taskDropRows: [rule('a'), rule('b'), rule('c')] });
    await disclose('b');
    for (const kind of ['biome', 'weather', 'timeOfDay']) await addCondition('b', kind);
    await typeQuantity('a', '5');

    const check = (rows, order) => {
      assert.deepEqual(
        rows.map((row) => row.id),
        order
      );
      const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
      assert.equal(conditionIds(byId.b, 'biome').length, 1, 'the biome modifier is on b');
      assert.ok(BIOMES.includes(conditionIds(byId.b, 'biome')[0]));
      assert.ok(WEATHER.includes(conditionIds(byId.b, 'weather')[0]), 'weather takes its own pick');
      assert.ok(TIMES.includes(conditionIds(byId.b, 'timeOfDay')[0]), 'time takes its own pick');
      for (const other of order) {
        if (other === 'b') continue;
        const kinds = ['biome', 'weather', 'timeOfDay'];
        assert.deepEqual(
          kinds.flatMap((kind) => conditionIds(byId[other], kind)),
          [],
          other
        );
      }
      if (byId.a) assert.equal(byId.a.quantity, 5, 'the typed amount is on a');
      assert.equal(byId.b.quantity, 1);
    };
    check(await save(calls), ['a', 'b', 'c']);

    await click(rowOf('b').querySelector('[data-sortable-move="down"]'));
    check(await save(calls), ['a', 'c', 'b']);

    await click(rowOf('a').querySelector('[data-sortable-remove]'));
    check(await save(calls), ['c', 'b']);

    await click(target.querySelector('[data-gathering-task-back]'));
    await openTask();
    assert.deepEqual(ids(), ['c', 'b']);
    await disclose('b');
    const body = rowOf('b').querySelector('[data-gathering-drop-modifier-body="b"]');
    for (const kind of ['biome', 'weather', 'timeOfDay']) {
      const group = body.querySelector(`[data-gathering-drop-condition-modifiers="${kind}"]`);
      assert.equal(group.querySelectorAll('[data-gathering-drop-modifier-id]').length, 1, kind);
    }
  });

  it('duplicates an opened rule with its latest edits, beside it, and focuses the copy', async () => {
    const calls = [];
    await mountTask(calls, { taskDropRows: [rule('a'), rule('b')] });
    await disclose('b');
    await addCondition('b', 'biome');
    await typeQuantity('b', '7');
    await click(rowOf('b').querySelector('[data-gathering-duplicate-drop="b"]'));
    // The focus runs as a task, after the row is drawn.
    await new Promise((done) => setTimeout(done, 0));
    const copy = ids()[2];
    assert.ok(!['a', 'b'].includes(copy), 'the copy follows its rule');
    assert.ok(
      target.ownerDocument.activeElement ===
        target.querySelector(`[data-sortable-disclosure="${copy}"]`),
      'focus moves to the copy’s disclosure'
    );
    const rows = await save(calls);
    const [source, duplicate] = [rows[1], rows[2]];
    assert.deepEqual([source.id, duplicate.id], ['b', copy]);
    assert.equal(duplicate.quantity, 7, 'the copy is taken after the typed amount');
    assert.deepEqual(conditionIds(duplicate, 'biome'), conditionIds(source, 'biome'));
    assert.equal(conditionIds(duplicate, 'biome').length, 1, 'with its modifiers');
    assert.equal(rows[0].quantity, 1, 'and not from the first rule');
  });

  it('hands the system’s modifier library to an opened rule’s character search', async () => {
    const search = () =>
      rowOf('b').querySelector(':scope [data-gathering-drop-character-modifier-search] input');
    for (const [modifiers, disabled] of [
      [
        [{ id: 'mod-herbalism', label: 'Herbalism Training', expression: '@skills.nat.total' }],
        false,
      ],
      [[], true],
    ]) {
      await mountTask([], { taskDropRows: [rule('a'), rule('b')], modifiers });
      await disclose('b');
      assert.equal(search().disabled, disabled, `a library of ${modifiers.length}`);
      unmount(mounted);
      mounted = null;
      target.remove();
      await settleBetweenTests();
    }
  });

  it('keeps a rule closed when the selection returns to it', async () => {
    await mountTask([], { taskDropRows: [rule('a'), rule('b')] });
    await disclose('b');
    await click(target.querySelector('[data-gathering-add-drop="footer"]'));
    const added = ids()[2];
    assert.equal(openId(), undefined, 'adding a rule closes b');
    await click(rowOf(added).querySelector('[data-sortable-remove]'));
    assert.deepEqual(ids(), ['a', 'b']);
    assert.equal(openId(), undefined, 'b, selected again, stays closed');
  });
}
