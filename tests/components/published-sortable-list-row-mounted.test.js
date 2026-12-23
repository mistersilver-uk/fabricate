/**
 * The published `SortableList` `row` item slot on Fabricate's real Svelte runtime, through a fresh
 * seam under a Fabricate window root: one host per item while `row` is `true`, drawn in the row's
 * own line in place of the label and detail, kept across a reorder and released with its item; the
 * controls a companion puts in it never start a drag or move a row on a key or a press, while the
 * grip's keys, the rocker, the announcement by the item's label and focus after a move work as
 * they do without it, with `alwaysOpen` as well.
 * Limit: happy-dom lays out nothing, so the line's wrap is `published-sortable-list-row-rendered`'s.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { recorder } from '../helpers/publishedComponentFakes.js';
import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, freshTarget } = publishedEntrySeam('fabricate-published-sortable-list-row-');

const STAGES = Object.freeze([
  { id: 'prep', label: 'Prepare' },
  { id: 'cast', label: 'Cast' },
  { id: 'cure', label: 'Cure' },
]);

async function mountRows(props = {}) {
  const reorder = recorder();
  const toggle = recorder();
  const target = freshTarget();
  const given = {
    items: STAGES,
    ariaLabel: 'Stages',
    row: true,
    onReorder: reorder.record,
    onRemove() {},
    onToggle: toggle.record,
    ...props,
  };
  const handle = ui().mount('SortableList', { target, props: given });
  await settle();
  const rows = () => [...target.querySelectorAll('.fabricate-sortable-list-row')];
  /** Puts a text field in each host, the way a companion draws its own line. */
  const fill = () => {
    for (const { id } of given.items) {
      const input = target.ownerDocument.createElement('input');
      input.dataset.field = id;
      handle.slot('row', id).append(input);
    }
  };
  const live = () => target.querySelector('[data-sortable-list-status]').textContent;
  return { target, handle, given, reorder, toggle, rows, fill, live };
}

function key(element, name) {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  return event;
}

describe('the published SortableList row slot', () => {
  it('lists row as an optional item slot of items, after body', () => {
    const { props } = ui().describe('SortableList');
    assert.equal(Object.keys(props).at(-1), 'row');
    assert.deepEqual(props.row, { kind: 'itemSlot', required: false });
  });

  it('draws one host per item in the line, in place of the label and detail', async () => {
    const { target, handle, rows } = await mountRows({
      items: STAGES.map((item) => ({ ...item, detail: '2 hours' })),
    });
    for (const [index, { id }] of STAGES.entries()) {
      const host = handle.slot('row', id);
      assert.ok(host.isConnected, `${id} has a host`);
      const content = rows()[index].querySelector(
        ':scope > .fabricate-sortable-list-line > .fabricate-sortable-list-content'
      );
      assert.ok(content.contains(host), `${id}'s host is in its line`);
    }
    assert.equal(target.querySelectorAll('.fabricate-sortable-list-text').length, 0);
    handle.destroy();
  });

  for (const row of [undefined, false]) {
    it(`draws the label and detail and no host for row ${JSON.stringify(row)}`, async () => {
      const { target, handle } = await mountRows({ row });
      assert.equal(handle.slot('row', 'prep'), null);
      assert.equal(target.querySelectorAll('.fabricate-sortable-list-label').length, 3);
      handle.destroy();
    });
  }

  it('keeps each host across a reorder and releases it with its item', async () => {
    const { handle, given } = await mountRows();
    const cast = handle.slot('row', 'cast');
    handle.update({ ...given, items: [STAGES[1], STAGES[0], STAGES[2]] });
    await settle();
    assert.ok(handle.slot('row', 'cast') === cast && cast.isConnected, 'the same host');
    handle.update({ ...given, items: [STAGES[0], STAGES[2]] });
    await settle();
    assert.equal(handle.slot('row', 'cast'), null);
    assert.ok(!cast.isConnected);
    handle.destroy();
  });

  it('draws a row host and a body host together under alwaysOpen', async () => {
    const body = true;
    const { handle } = await mountRows({ alwaysOpen: true, body });
    assert.ok(handle.slot('row', 'prep') && handle.slot('body', 'prep'));
    handle.destroy();
  });
});

describe('what the published SortableList row slot refuses', () => {
  for (const row of ['true', 1, null]) {
    it(`refuses ${JSON.stringify(row)}, a slot taking true or false`, () => {
      assert.throws(
        () => ui().mount('SortableList', { target: freshTarget(), props: { items: STAGES, row } }),
        { name: 'TypeError' }
      );
    });
  }
});

describe('the controls in the published SortableList row slot', () => {
  for (const name of ['ArrowUp', 'ArrowDown', ' ', 'Enter', 'a', 'Home']) {
    it(`never reorder or toggle a row on ${JSON.stringify(name)}`, async () => {
      const { target, handle, reorder, toggle, fill, live } = await mountRows({ expandable: true });
      fill();
      key(target.querySelector('[data-field="cast"]'), name);
      await settle();
      assert.deepEqual([reorder.calls, toggle.calls, live()], [[], [], '']);
      handle.destroy();
    });
  }

  it('never arm a drag, so a drop on another row moves nothing', async () => {
    const { target, handle, reorder, rows, fill } = await mountRows();
    fill();
    const input = target.querySelector('[data-field="prep"]');
    input.dispatchEvent(new Event('dragstart', { bubbles: true }));
    rows()[2].dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await settle();
    assert.deepEqual(reorder.calls, []);
    handle.destroy();
  });

  it('leave the grip and the rocker moving the row, announcing the item’s label', async () => {
    const { target, handle, given, reorder, fill, live } = await mountRows({ removable: true });
    fill();
    const grip = target.querySelector('[data-sortable-grip="cast"]');
    grip.focus();
    key(grip, 'ArrowUp');
    await settle();
    assert.deepEqual(reorder.calls, [[1, 0]]);
    handle.update({ ...given, items: [STAGES[1], STAGES[0], STAGES[2]] });
    await settle();
    assert.ok(live().includes('Cast'), 'the sentence names the item by its label');
    assert.ok(
      target.ownerDocument.activeElement === target.querySelector('[data-sortable-grip="cast"]'),
      'focus is on the moved row’s grip'
    );
    target.querySelector('[data-sortable-move="down"]').click();
    await settle();
    assert.equal(reorder.calls.length, 2);
    handle.destroy();
  });
});
