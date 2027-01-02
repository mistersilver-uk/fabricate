/**
 * `<Notice>` `action` and `secondAction` `ariaLabel`, `disabled` and `disabledReason`: the full
 * accessible name, and the readable unavailable form (the button stays focusable, says why to
 * assistive tech and on hover, and a press calls nothing). An update that flips the state keeps
 * the same button and so the focus it holds. Limit: happy-dom lays out nothing, so the greyed
 * face is the View Lab's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const NOTICE = 'src/ui/svelte/components/Notice.svelte';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-notice-action-states-',
  compiledModules: [NOTICE],
  componentPath: NOTICE,
});

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

const KINDS = Object.freeze([
  ['action', 'data-notice-action', 'onAction'],
  ['secondAction', 'data-notice-second-action', 'onSecondAction'],
]);

async function mount(props = {}) {
  const calls = [];
  const target = await harness.mount({
    title: 'Wren asks to complete Charcoal.',
    tone: 'info',
    onAction: () => {
      calls.push('action');
    },
    onSecondAction: () => {
      calls.push('second');
    },
    ...props,
  });
  return { target, calls };
}

async function update(props) {
  await harness.setProps(props);
  flushSync();
  await tick();
}

const textOf = (target, id) => target.querySelector(`[id="${id}"]`)?.textContent.trim();
const describedBy = (button, target) =>
  (button.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => textOf(target, id));

for (const [key, hook, callback] of KINDS) {
  describe(`Notice ${key} states`, () => {
    const button = (target) => target.querySelector(`[${hook}]`);
    const withAction = (member, extra = {}) => ({
      [key]: { label: 'Approve', ...member },
      ...extra,
    });

    it('names the button by ariaLabel, keeping the visible label', async () => {
      const { target } = await mount(withAction({ ariaLabel: 'Approve Charcoal for Wren' }));
      assert.equal(button(target).getAttribute('aria-label'), 'Approve Charcoal for Wren');
      assert.equal(button(target).textContent.trim(), 'Approve');
    });

    it('writes no aria-label for a blank or non-string ariaLabel', async () => {
      for (const ariaLabel of [undefined, '', '  ', 4, true, ['x']]) {
        const { target } = await mount(withAction({ ariaLabel }));
        assert.ok(button(target).getAttribute('aria-label') === null, String(ariaLabel));
        harness.remount();
      }
    });

    it('stays focusable when disabled, says why, and calls nothing on a press', async () => {
      const { target, calls } = await mount(
        withAction({ disabled: true, disabledReason: 'Saving is unavailable.' })
      );
      const node = button(target);
      assert.equal(node.getAttribute('aria-disabled'), 'true');
      assert.ok(!node.hasAttribute('disabled'), 'not the disabled attribute, so it keeps focus');
      assert.ok(node.classList.contains('is-unavailable'));
      assert.ok(describedBy(node, target).includes('Saving is unavailable.'));
      assert.equal(node.getAttribute('data-tooltip-text'), 'Saving is unavailable.');
      node.focus();
      assert.ok(document.activeElement === node, 'it takes focus');
      const press = new globalThis.MouseEvent('click', { bubbles: true, cancelable: true });
      node.dispatchEvent(press);
      flushSync();
      assert.deepEqual(calls, [], 'a press calls nothing');
      assert.ok(press.defaultPrevented);
    });

    it('draws disabled with no reason as unavailable alone, and a reason alone as enabled', async () => {
      const bare = await mount(withAction({ disabled: true }));
      assert.equal(button(bare.target).getAttribute('aria-disabled'), 'true');
      assert.ok(button(bare.target).getAttribute('data-tooltip-text') === null);
      harness.remount();
      const reasonOnly = await mount(withAction({ disabledReason: 'Why.' }));
      assert.ok(button(reasonOnly.target).getAttribute('aria-disabled') === null);
      assert.ok(describedBy(button(reasonOnly.target), reasonOnly.target).length === 0);
    });

    it('counts only the literal true as disabled', async () => {
      for (const disabled of ['true', 1, 'yes', {}, [true], false, null]) {
        const { target, calls } = await mount(withAction({ disabled, disabledReason: 'No.' }));
        const node = button(target);
        assert.ok(node.getAttribute('aria-disabled') === null, String(disabled));
        node.click();
        assert.equal(calls.length, 1, String(disabled));
        harness.remount();
      }
    });

    it('keeps its own description beside the reason', async () => {
      const { target } = await mount(
        withAction({ description: 'Sends it on.', disabled: true, disabledReason: 'Offline.' })
      );
      assert.deepEqual(
        describedBy(button(target), target).toSorted((a, b) => a.localeCompare(b)),
        ['Offline.', 'Sends it on.']
      );
    });

    it('calls its handler when enabled', async () => {
      const { target, calls } = await mount(withAction({ disabledReason: 'Unused.' }));
      button(target).click();
      assert.equal(calls.length, 1);
      assert.ok(callback);
    });

    it('keeps the same button, and the focus it holds, when an update disables and enables it', async () => {
      const { target, calls } = await mount(withAction({}));
      const node = button(target);
      node.focus();
      await update(withAction({ disabled: true, disabledReason: 'Offline.' }));
      assert.ok(button(target) === node, 'the same element');
      assert.ok(document.activeElement === node, 'focus stays through the disable');
      assert.equal(node.getAttribute('aria-disabled'), 'true');
      assert.ok(describedBy(node, target).includes('Offline.'));
      node.click();
      assert.deepEqual(calls, []);
      await update(withAction({}));
      assert.ok(button(target) === node);
      assert.ok(document.activeElement === node, 'and through the enable');
      assert.ok(node.getAttribute('aria-disabled') === null);
      assert.ok(node.getAttribute('data-tooltip-text') === null);
      assert.equal(describedBy(node, target).length, 0, 'the reason is gone');
      node.click();
      assert.equal(calls.length, 1, 'a press calls again');
    });

    it('draws the markup it drew before without the members', async () => {
      const plain = await mount({ [key]: { label: 'Approve' } });
      const node = button(plain.target);
      assert.deepEqual(
        [...node.attributes].map(({ name }) => name).toSorted((a, b) => a.localeCompare(b)),
        ['class', 'data-keyboard-focus', hook, 'type'].toSorted((a, b) => a.localeCompare(b))
      );
    });
  });
}

describe('Notice action icon', () => {
  it('draws a hidden glyph before the label, and none without one', async () => {
    const { target } = await mount({ action: { label: 'Add', icon: 'fas fa-cart-plus' } });
    const node = target.querySelector('[data-notice-action]');
    const glyph = node.querySelector(':scope > i.fa-cart-plus');
    assert.ok(glyph && glyph.getAttribute('aria-hidden') === 'true');
    assert.equal(node.textContent.trim(), 'Add', 'the label stays the name');
    await update({ action: { label: 'Add' } });
    assert.ok(!node.querySelector(':scope > i'), 'no glyph without an icon');
  });
});
