/**
 * The published `ActionMenu`'s unavailable item, `disabled: true` with a non-blank
 * `disabledReason`, on Fabricate's real Svelte runtime through a fresh seam: it is `aria-disabled`
 * rather than natively disabled, the arrows and Home and End reach it, its reason is drawn as a
 * second line that describes it and is no part of its name, and Enter, Space or a press on it
 * chooses nothing and leaves the menu open with focus on it. A disabled item with a blank or
 * absent reason stays natively disabled and skipped. The View Lab case that opens onto it runs
 * against the fixture's own DOM.
 * Limit: happy-dom activates no button on a key, so a key's press is its click.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { getCaseById } from '../../scripts/lib/viewLabCases.js';
import { fixtureLiteral } from '../helpers/labFixtureLiterals.js';
import { recorder } from '../helpers/publishedComponentFakes.js';
import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, freshTarget } = publishedEntrySeam('fabricate-published-action-menu-unavailable-');
const REASON = 'Needs an alembic in the workshop';
const ITEMS = Object.freeze([
  Object.freeze({ id: 'duplicate', label: 'Duplicate reagent', icon: 'fas fa-copy' }),
  Object.freeze({
    id: 'archive',
    label: 'Archive reagent',
    disabled: true,
    disabledReason: REASON,
  }),
  Object.freeze({ id: 'delete', label: 'Delete reagent', icon: 'fas fa-trash', danger: true }),
]);

/** A menu of `items` mounted with `overlayHost` absent: its handle, recorded calls and trigger. */
function mountMenu(items = ITEMS, target = freshTarget()) {
  const select = recorder();
  const props = { items, ariaLabel: 'Reagent actions for Flask', onSelect: select.record };
  const handle = ui().mount('ActionMenu', { target, props });
  flushSync();
  return { handle, calls: select.calls, trigger: target.querySelector('button') };
}

const itemsIn = () => [...document.querySelectorAll('[role="menuitem"]')];
const itemNamed = (label) =>
  itemsIn().find((item) => item.firstChild.nextSibling?.textContent === label);
const focused = () => document.activeElement;

function press(element, key) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  flushSync();
  return event;
}

async function open(trigger) {
  trigger.click();
  flushSync();
  await settle();
}

describe('the published ActionMenu’s unavailable item', () => {
  it('is aria-disabled, not natively disabled, and described by its drawn reason, which is no part of its name', async () => {
    const { handle, trigger } = mountMenu();
    await open(trigger);
    const item = itemNamed(ITEMS[1].label);
    assert.equal(item.getAttribute('aria-disabled'), 'true');
    assert.equal(item.disabled, false, 'it stays focusable');
    const reason = item.querySelector('.manager-action-menu-item-reason');
    assert.ok(Boolean(reason), 'the reason is drawn in the item');
    assert.equal(item.getAttribute('aria-describedby'), reason.id, 'and it describes the item');
    assert.equal(reason.textContent, REASON, 'the companion’s own reason');
    assert.equal(
      reason.getAttribute('aria-hidden'),
      'true',
      'hidden from the name, kept as the description'
    );
    assert.equal(itemsIn().filter((node) => node.hasAttribute('aria-describedby')).length, 1);
    handle.destroy();
  });

  it('is reached by ArrowDown, ArrowUp, Home and End, among the enabled items', async () => {
    const { handle, trigger } = mountMenu();
    await open(trigger);
    const steps = ['ArrowDown', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'ArrowUp'].map((key) => {
      assert.equal(press(focused(), key).defaultPrevented, true, key);
      return itemsIn().indexOf(focused());
    });
    assert.deepEqual(steps, [1, 2, 1, 0, 2, 1]);
    handle.destroy();
  });

  for (const key of ['Enter', ' ']) {
    it(`chooses nothing on ${key === ' ' ? 'Space' : key}, leaving the menu open with focus on it`, async () => {
      const { handle, calls, trigger } = mountMenu();
      await open(trigger);
      press(focused(), 'ArrowDown');
      const item = focused();
      assert.ok(item === itemNamed(ITEMS[1].label));
      press(item, key);
      item.click();
      flushSync();
      await settle();
      assert.deepEqual(calls, []);
      assert.equal(itemsIn().length, ITEMS.length, 'the menu stays open');
      assert.ok(focused() === item, 'focus stays on the item');
      handle.destroy();
    });
  }

  it('lets the next enabled item be chosen after a press on it', async () => {
    const { handle, calls, trigger } = mountMenu();
    await open(trigger);
    itemNamed(ITEMS[1].label).click();
    flushSync();
    itemNamed(ITEMS[2].label).click();
    flushSync();
    await settle();
    assert.deepEqual(calls, [['delete']]);
    assert.equal(itemsIn().length, 0, 'the choice closed the menu');
    handle.destroy();
  });

  for (const [shape, disabledReason] of [
    ['absent', undefined],
    ['blank', ' '.repeat(3)],
    ['not a string', 7],
  ]) {
    it(`stays natively disabled and skipped when its reason is ${shape}`, async () => {
      const items = ITEMS.map((item) =>
        item.id === 'archive' ? { ...item, disabledReason } : item
      );
      const { handle, trigger } = mountMenu(items);
      await open(trigger);
      const item = itemNamed(ITEMS[1].label);
      assert.equal(item.disabled, true);
      assert.ok(!item.hasAttribute('aria-disabled') && !item.hasAttribute('aria-describedby'));
      assert.equal(item.querySelectorAll('span').length, 1, 'no reason line');
      press(focused(), 'ArrowDown');
      assert.equal(itemsIn().indexOf(focused()), 2, 'ArrowDown skips it');
      handle.destroy();
    });
  }

  it('draws a reason only on a disabled item', async () => {
    const items = ITEMS.map((item) => ({
      ...item,
      disabledReason: REASON,
      disabled: item.id === 'archive',
    }));
    const { handle, trigger } = mountMenu(items);
    await open(trigger);
    assert.deepEqual(
      itemsIn().map((item) => item.hasAttribute('aria-describedby')),
      [false, true, false]
    );
    handle.destroy();
  });
});

describe('the unavailable action menu View Lab case against the DOM the fixture draws', () => {
  const viewCase = getCaseById('manager-published-action-menu-unavailable');

  it('waits on exactly one element, the unavailable item, once its steps have run', async () => {
    const ground = document.createElement('div');
    ground.setAttribute('data-lab-action-menu', '');
    const slot = document.createElement('div');
    slot.setAttribute('data-lab-action-menu-target', '');
    ground.append(slot);
    freshTarget().append(ground);
    const props = {
      ...fixtureLiteral('tests/view-lab/fixtures/PublishedActionMenu.svelte', 'MENU'),
      onSelect: (id) => ground.setAttribute('data-lab-action-chosen', id),
    };
    const handle = ui().mount('ActionMenu', { target: slot, props, overlayHost: ground });
    flushSync();
    for (const step of viewCase.steps) {
      const nodes = document.querySelectorAll(step.selector);
      assert.equal(nodes.length, 1, step.selector);
      nodes[0].focus();
      if (!press(nodes[0], step.press).defaultPrevented && step.press === 'Enter') nodes[0].click();
      flushSync();
      await settle();
    }
    const selector = viewCase.expectSelector.replace(':focus-visible', '');
    assert.equal(document.querySelectorAll(selector).length, 1);
    assert.ok(
      document.querySelector(viewCase.expectCenterHit) === focused(),
      'the hit-tested item holds focus'
    );
    assert.equal(focused().getAttribute('aria-disabled'), 'true');
    assert.ok(!ground.hasAttribute('data-lab-action-chosen'), 'nothing was chosen');
    handle.destroy();
  });
});
