/**
 * `<Notice secondAction>`: a second button beside the notice's action, the same face and shape,
 * drawn before it so the action keeps the trailing edge, the pair kept together when the notice
 * wraps. A notice with one action draws the markup it drew before.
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
    face: [getComputedStyle(node).height, getComputedStyle(node).backgroundColor].join(' '),
  }));
  return { inner, body: box(document.querySelector('.fab-notice-body')), buttons };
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
    const pair = target.querySelector('.fab-notice-actions');
    assert.ok(pair, 'the pair is held in one group');
    assert.equal(pair.children.length >= 2, true);
    assert.ok(target.querySelector('.fab-notice').classList.contains('is-single-line'));
    harness.remount();
    const lone = await harness.mount({ title: TITLE, action: { label: APPROVE }, onAction() {} });
    assert.ok(!lone.querySelector('.fab-notice-actions'), 'one action draws no group');
    assert.ok(
      lone.querySelector(':scope .fab-notice-body + [data-notice-action]'),
      'it follows the body'
    );
  });

  for (const [what, props] of [
    ['no label', { secondAction: {} }],
    ['a blank label', { secondAction: { label: ' ' } }],
    ['no function to call', { secondAction: { label: RETURN }, onSecondAction: 'x' }],
  ]) {
    it(`draws no second button for ${what}`, async () => {
      const { target } = await mountPair(props);
      assert.deepEqual(labels(target), [APPROVE]);
      assert.ok(!target.querySelector('.fab-notice-actions'), 'and no group');
    });
  }

  it('draws a second action alone when there is no first', async () => {
    const { target } = await mountPair({ action: null });
    assert.deepEqual(labels(target), [RETURN]);
    assert.ok(target.querySelector(':scope .fab-notice-body + [data-notice-second-action]'));
  });

  it('draws both buttons alike at the trailing edge, and wraps them together', async () => {
    const { target } = await mountPair();
    const wide = await inChromium(target, 900, readBoxes);
    const [second, first] = wide.buttons;
    assert.equal(second.face, first.face, 'one face');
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
});
