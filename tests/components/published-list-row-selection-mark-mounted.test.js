/**
 * The published `ListRow`'s `selectionMark`: an optional data key whose `'bar'` marks a selected
 * row, read-only or pressed, for the start bar a single-select list draws; the default `'none'`,
 * any other value, and a row that is not selected draw none, and an `update` adds and removes it
 * on the same root. Limit: happy-dom paints nothing, so the bar's paint is
 * `list-row-selection-bar-contrast.test.js`'s.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedListRowSeam } from '../helpers/publishedListRowSeam.js';

const NAME = 'Smithy board';
const { ui, mountRow } = publishedListRowSeam('fabricate-published-list-row-selection-mark-', NAME);
const BAR = 'is-selection-bar';

describe('the published ListRow selectionMark', () => {
  it('is an optional data key', () => {
    assert.deepEqual(ui().describe('ListRow').props.selectionMark, {
      kind: 'data',
      required: false,
    });
  });

  for (const [form, extra] of [
    ['read-only', {}],
    ['pressed', { onOpen() {} }],
  ]) {
    it(`marks a selected ${form} row with the bar, and an update that deselects it removes the bar in place`, async () => {
      const { handle, row } = mountRow({ selected: true, selectionMark: 'bar', ...extra });
      await settle();
      const root = row();
      assert.ok(root.classList.contains(BAR), 'the bar');
      assert.equal(
        handle.update({ name: NAME, selected: false, selectionMark: 'bar', ...extra }),
        true
      );
      await settle();
      assert.ok(row() === root && !root.classList.contains(BAR), 'removed from the same root');
      assert.equal(
        handle.update({ name: NAME, selected: true, selectionMark: 'bar', ...extra }),
        true
      );
      await settle();
      assert.ok(row() === root && root.classList.contains(BAR), 'drawn again');
      handle.destroy();
    });
  }

  for (const [why, props] of [
    ['by default', { selected: true }],
    ['for none', { selected: true, selectionMark: 'none' }],
    ['for an unknown value', { selected: true, selectionMark: 'stripe' }],
    ['on a row that is not selected', { selected: false, selectionMark: 'bar' }],
    ['on a row with no selected key', { selectionMark: 'bar' }],
  ]) {
    it(`draws no bar ${why}`, async () => {
      const { handle, row } = mountRow(props);
      await settle();
      assert.ok(!row().classList.contains(BAR));
      handle.destroy();
    });
  }

  it('keeps the selected face beside the bar', async () => {
    const { handle, row } = mountRow({ selected: true, selectionMark: 'bar' });
    await settle();
    assert.ok(row().classList.contains('is-selected-face'));
    handle.destroy();
  });
});
