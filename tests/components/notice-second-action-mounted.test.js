/**
 * `<Notice secondAction>`: a second button beside the notice's action, of the same shape and
 * drawn before it so the action keeps the trailing edge, the action then taking the primary
 * button's filled success face as the main act and the second staying plain; the pair kept
 * together when the notice wraps, and wrapping within a narrow notice. A notice with one action
 * draws the markup it drew before.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { scopedComponentCss } from '../helpers/scoped-component-css.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const NOTICE = 'src/ui/svelte/components/Notice.svelte';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-notice-second-',
  compiledModules: [NOTICE],
  componentPath: NOTICE,
});

const TITLE = 'Wren asks to complete Charcoal for the Forge.';
const APPROVE = 'Approve';
const RETURN = 'Return it';

/** The labels of the buttons drawn in `target`, in order. */
const labels = (target) => [...target.querySelectorAll('button')].map((node) => node.textContent);

/** The group holding both buttons, or `null` where fewer than two are drawn. */
const pairOf = (target) => {
  const first = target.querySelector(':scope [data-notice-second-action] ~ [data-notice-action]');
  return first?.closest('.fab-notice-actions') ?? null;
};

/** A notice of two actions whose presses are recorded by name. */
async function mountPair(props = {}) {
  const calls = [];
  const press = (name) => () => {
    calls.push(name);
  };
  const target = await harness.mount({
    title: TITLE,
    tone: 'info',
    action: { label: APPROVE },
    onAction: press('action'),
    secondAction: { label: RETURN, description: 'Sends it back to the player.' },
    onSecondAction: press('second'),
    ...props,
  });
  return { target, calls };
}

/** `target`'s markup drawn in Chromium at `width`; `read`'s answer. */
async function inChromium(target, width, read) {
  const { css } = scopedComponentCss(resolve(repoRoot, NOTICE));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
    await page.setContent(
      `<!doctype html><html><head><style>@layer modules { ${readStylesheet()} }</style>` +
        `<style>${css}</style></head><body><div class="fabricate fabricate-app"` +
        ` data-fabricate-theme="fabricate" style="width:${width}px">` +
        `${target.innerHTML}</div></body></html>`
    );
    return await page.evaluate(read);
  } finally {
    await browser.close();
  }
}

/** The notice's and each button's box, read in the page. */
function readBoxes() {
  const box = (node) => {
    const { left, right, top, bottom } = node.getBoundingClientRect();
    return { left, right, top, bottom };
  };
  const notice = document.querySelector('.fab-notice');
  const style = getComputedStyle(notice);
  const inner =
    box(notice).right -
    Number.parseFloat(style.paddingRight) -
    Number.parseFloat(style.borderRightWidth);
  const buttons = [...document.querySelectorAll('.fab-notice button')].map((node) => ({
    ...box(node),
    height: getComputedStyle(node).height,
    ground: getComputedStyle(node).backgroundColor,
    ink: getComputedStyle(node).color,
  }));
  const probe = document.createElement('i');
  probe.style.color = 'var(--fab-success)';
  probe.style.backgroundColor = 'var(--fab-on-success)';
  notice.append(probe);
  const success = {
    ground: getComputedStyle(probe).color,
    ink: getComputedStyle(probe).backgroundColor,
  };
  probe.remove();
  return {
    inner,
    left: box(notice).left + Number.parseFloat(style.paddingLeft),
    body: box(document.querySelector('.fab-notice-body')),
    buttons,
    success,
  };
}

describe('Notice — a second action', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('draws the second before the action, each calling its own callback', async () => {
    const { target, calls } = await mountPair();
    assert.deepEqual(labels(target), [RETURN, APPROVE]);
    const second = target.querySelector('[data-notice-second-action]');
    assert.equal(second.textContent, RETURN, 'the second carries its own hook');
    assert.equal(second.getAttribute('data-keyboard-focus'), 'true');
    assert.equal(second.getAttribute('type'), 'button');
    second.click();
    target.querySelector('[data-notice-action]').click();
    assert.deepEqual(calls, ['second', 'action']);
  });

  it('describes the second by its own description, and the action by none', async () => {
    const { target } = await mountPair();
    const second = target.querySelector('[data-notice-second-action]');
    const described = target.querySelector(`#${second.getAttribute('aria-describedby')}`);
    assert.equal(described.textContent, 'Sends it back to the player.');
    assert.ok(!target.querySelector('[data-notice-action]').hasAttribute('aria-describedby'));
  });

  it('calls its own onClick in place of onSecondAction, as the action does', async () => {
    const calls = [];
    const onClick = () => {
      calls.push('onClick');
    };
    const { target } = await mountPair({ secondAction: { label: RETURN, onClick } });
    target.querySelector('[data-notice-second-action]').click();
    assert.deepEqual(calls, ['onClick']);
  });

  it('keeps the pair together after the body, and a lone action as it was', async () => {
    const { target } = await mountPair();
    const pair = pairOf(target);
    assert.ok(pair, 'the pair is held in one group');
    assert.equal(pair.children.length >= 2, true);
    assert.ok(target.querySelector('.fab-notice').classList.contains('is-single-line'));
    harness.remount();
    const lone = await harness.mount({ title: TITLE, action: { label: APPROVE }, onAction() {} });
    assert.ok(!pairOf(lone), 'one action draws no pair');
    assert.ok(
      lone.querySelector(':scope .fab-notice-body + .fab-notice-actions > [data-notice-action]'),
      'it follows the body, in the parent two actions share'
    );
  });

  it('keeps the focused action’s button as a second action comes and goes', async () => {
    const target = await harness.mount({ title: TITLE, action: { label: APPROVE }, onAction() {} });
    const focused = () =>
      target.ownerDocument.activeElement?.hasAttribute('data-notice-action') === true;
    target.querySelector('[data-notice-action]').focus();
    assert.equal(focused(), true);
    await harness.setProps({ secondAction: { label: RETURN }, onSecondAction() {} });
    assert.deepEqual(labels(target), [RETURN, APPROVE]);
    assert.equal(focused(), true, 'a second action added keeps the focus where it was');
    await harness.setProps({ secondAction: null });
    assert.deepEqual(labels(target), [APPROVE]);
    assert.equal(focused(), true, 'and so does one taken away');
  });

  for (const [what, props] of [
    ['no label', { secondAction: {} }],
    ['a blank label', { secondAction: { label: ' ' } }],
    ['no function to call', { secondAction: { label: RETURN }, onSecondAction: 'x' }],
  ]) {
    it(`draws no second button for ${what}`, async () => {
      const { target } = await mountPair(props);
      assert.deepEqual(labels(target), [APPROVE]);
      assert.ok(!pairOf(target), 'and no pair');
    });
  }

  it('draws a second action alone when there is no first', async () => {
    const { target } = await mountPair({ action: null });
    assert.deepEqual(labels(target), [RETURN]);
    assert.ok(
      target.querySelector(
        ':scope .fab-notice-body + .fab-notice-actions > [data-notice-second-action]'
      )
    );
    const read = await inChromium(target, 900, readBoxes);
    assert.ok(Math.abs(read.buttons[0].right - read.inner) < 1, 'at the trailing edge');
    assert.notEqual(
      read.buttons[0].ground,
      read.success.ground,
      'plain, with no main act beside it'
    );
  });

  it('fills the action as the main act and keeps the second plain, at the trailing edge', async () => {
    const { target } = await mountPair();
    const wide = await inChromium(target, 900, readBoxes);
    const [second, first] = wide.buttons;
    assert.equal(second.height, first.height, 'one shape');
    assert.equal(first.ground, wide.success.ground, 'the main act on the success fill');
    assert.equal(first.ink, wide.success.ink, 'in its ink');
    assert.notEqual(second.ground, wide.success.ground, 'the other way out stays plain');
    assert.ok(Math.abs(first.right - wide.inner) < 1, 'the action keeps the trailing edge');
    assert.ok(second.right < first.left, 'the second sits before it');
    assert.equal(second.top, first.top, 'on one line');
    assert.ok(first.left - second.right <= 8, 'beside it');
    const narrow = await inChromium(target, 300, readBoxes);
    const [low, high] = narrow.buttons;
    assert.equal(low.top, high.top, 'the pair wraps as one');
    assert.ok(low.top >= narrow.body.bottom, 'under the body');
    assert.ok(Math.abs(high.right - narrow.inner) < 1, 'still at the trailing edge');
  });

  it('keeps one action’s face plain', async () => {
    const { target } = await mountPair({ secondAction: null });
    const read = await inChromium(target, 900, readBoxes);
    assert.notEqual(read.buttons[0].ground, read.success.ground);
  });

  it('wraps two long labels inside a 260px notice', async () => {
    const { target } = await mountPair({
      action: { label: 'Confirm the hand-in' },
      secondAction: { label: 'Send it back to Wren' },
    });
    const read = await inChromium(target, 260, readBoxes);
    for (const button of read.buttons) {
      assert.ok(button.right <= read.inner + 0.5, 'each button ends inside the notice');
      assert.ok(button.left >= read.left - 0.5, 'and starts inside it');
    }
    const [second, first] = read.buttons;
    assert.ok(first.top > second.top, 'the two wrap onto their own lines');
  });
});
