/**
 * The published `SetPicker`'s `addPlacement`: `'start'` draws the Add before every token and the
 * count, first in the token group's DOM and Tab order, and the default, `'end'` and any other value
 * after them; an `update` moves it, and the Add still opens the panel.
 * Limit: happy-dom lays out nothing, so where Add is drawn is
 * `set-picker-add-placement-rendered.test.js`'s pointer hit-test.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, mountEntry } = publishedEntrySeam('fabricate-published-set-picker-add-placement-');
const OPTIONS = ['ada', 'bo', 'cy', 'di', 'ed'].map((id) => ({ id, label: id.toUpperCase() }));
const props = (extra = {}) => ({
  label: 'Members',
  options: OPTIONS,
  value: OPTIONS.map(({ id }) => id),
  onChange() {},
  ...extra,
});

const FOCUSABLE = 'button, [tabindex]:not([tabindex="-1"])';
const groupOf = (target) => target.querySelector('[role="group"]');
const addOf = (target) =>
  groupOf(target).querySelector('button[aria-haspopup]:not([data-set-picker-more])');
const firstStop = (target) => groupOf(target).querySelector(FOCUSABLE);
const lastStop = (target) => [...groupOf(target).querySelectorAll(FOCUSABLE)].at(-1);

describe('the published SetPicker addPlacement', () => {
  it('is an optional data key', () => {
    assert.deepEqual(ui().describe('SetPicker').props.addPlacement, {
      kind: 'data',
      required: false,
    });
  });

  it('puts Add first, before every token and the count, under start', async () => {
    const { target, handle } = mountEntry('SetPicker', props({ addPlacement: 'start' }));
    await settle();
    const add = addOf(target);
    assert.ok(firstStop(target) === add, 'the first Tab stop in the group');
    for (const token of groupOf(target).querySelectorAll(
      '[data-set-picker-token], [data-set-picker-more]'
    )) {
      assert.ok(add.compareDocumentPosition(token) & Node.DOCUMENT_POSITION_FOLLOWING, 'before');
    }
    handle.destroy();
  });

  for (const [why, extra] of [
    ['by default', {}],
    ['under end', { addPlacement: 'end' }],
    ['for an unknown value', { addPlacement: 'first' }],
  ]) {
    it(`puts Add last ${why}`, async () => {
      const { target, handle } = mountEntry('SetPicker', props(extra));
      await settle();
      assert.ok(lastStop(target) === addOf(target), 'the last Tab stop in the group');
      handle.destroy();
    });
  }

  it('moves Add on update, and Add opens the panel where it is drawn', async () => {
    const { target, handle } = mountEntry('SetPicker', props());
    await settle();
    assert.equal(handle.update(props({ addPlacement: 'start' })), true);
    await settle();
    const add = addOf(target);
    assert.ok(firstStop(target) === add, 'moved to the start');
    add.click();
    await settle();
    assert.equal(add.getAttribute('aria-expanded'), 'true', 'it opens the panel');
    add.click();
    await settle();
    handle.destroy();
  });
});
