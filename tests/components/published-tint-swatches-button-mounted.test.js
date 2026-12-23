/**
 * The published `TintSwatches` `form`, on Fabricate's real Svelte runtime through a fresh seam
 * under a Fabricate window root: `'button'` draws one square button that shows the chosen tint and
 * opens the swatches as a panel, named by `ariaLabel` and the chosen tint's name; any other value
 * draws the strip. The panel offers the strip's tints under its names, a choice reaches `onChange`
 * with the same token, and it opens with no manager window above it.
 * Limit: happy-dom lays out nothing, so `published-tint-swatches-button-rendered` reads the
 * panel's position, size and states in Chromium.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { MANAGER_COLOR_TOKEN_KEYS } from '../../src/ui/svelte/util/managerColorTokens.js';
import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, mountEntry } = publishedEntrySeam('fabricate-published-tint-swatches-button-');
const NAME = 'TintSwatches';
const { FABRICATE: en } = JSON.parse(
  readFileSync(new URL('../../lang/en.json', import.meta.url), 'utf8')
);
const BASE = Object.freeze({ value: 'azure', ariaLabel: 'Colour', form: 'button' });

async function mountButton(props = {}) {
  const calls = [];
  const { target, handle } = mountEntry(NAME, {
    ...BASE,
    onChange: (token) => {
      calls.push(token);
    },
    ...props,
  });
  await settle();
  return { target, handle, calls, trigger: () => target.querySelector('button') };
}

const options = () => [...document.querySelectorAll('[role="option"]')];
const tokensOf = (rows) => rows.map((row) => row.dataset.managerColorToken);

describe('the published TintSwatches button form', () => {
  it('lists form as optional data, after labels', () => {
    const { props } = ui().describe(NAME);
    assert.deepEqual(Object.keys(props).slice(-2), ['labels', 'form']);
    assert.deepEqual(props.form, { kind: 'data', required: false });
  });

  it('draws one button named by ariaLabel and the chosen tint, and no radio group', async () => {
    const { target, handle, trigger } = await mountButton();
    assert.equal(target.querySelectorAll('button').length, 1);
    assert.equal(target.querySelectorAll('[role="radiogroup"], [role="radio"]').length, 0);
    assert.equal(trigger().getAttribute('type'), 'button');
    assert.equal(trigger().getAttribute('aria-haspopup'), 'dialog');
    assert.equal(trigger().getAttribute('aria-expanded'), 'false');
    assert.equal(trigger().getAttribute('data-keyboard-focus'), 'true');
    assert.equal(trigger().getAttribute('aria-label'), 'Colour, Azure');
    assert.equal(trigger().getAttribute('title'), 'Colour, Azure');
    assert.ok(
      trigger().querySelector('[aria-hidden="true"]').getAttribute('style').includes('azure')
    );
    handle.destroy();
  });

  it('names the tint by labels, and names the control by ariaLabel alone with no tint chosen', async () => {
    const { handle, trigger } = await mountButton({ labels: { azure: 'Sky' } });
    assert.equal(trigger().getAttribute('aria-label'), 'Colour, Sky');
    assert.equal(handle.update({ ...BASE, value: '', onChange() {} }), true);
    await settle();
    assert.equal(trigger().getAttribute('aria-label'), 'Colour');
    handle.destroy();
  });

  for (const form of [undefined, 'strip', 'Button', true, null]) {
    it(`draws the strip for the form ${JSON.stringify(form)}`, async () => {
      const { target, handle } = await mountButton({ form });
      assert.equal(target.querySelectorAll('[role="radio"]').length, 10);
      handle.destroy();
    });
  }

  it('says no colours match when a search finds none', async () => {
    const { handle, trigger } = await mountButton();
    trigger().click();
    await settle();
    const query = document.querySelector('.fabricate-color-picker-popover input');
    query.value = 'zzzz-no-such-colour';
    query.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    const panel = document.querySelector('.fabricate-color-picker-popover');
    assert.equal(options().length, 0);
    assert.ok(panel.textContent.includes(en.Common.TintPicker.NoMatches));
    handle.destroy();
  });

  it('opens the swatches on a press, with no manager window above, and one choice reaches onChange', async () => {
    const { handle, calls, trigger } = await mountButton();
    trigger().click();
    await settle();
    assert.equal(trigger().getAttribute('aria-expanded'), 'true');
    assert.deepEqual(tokensOf(options()), [...MANAGER_COLOR_TOKEN_KEYS]);
    assert.deepEqual(
      options()
        .filter((row) => row.getAttribute('aria-selected') === 'true')
        .map((row) => row.dataset.managerColorToken),
      ['azure']
    );
    options()[3].click();
    await settle();
    assert.deepEqual(calls, ['rose']);
    assert.equal(options().length, 0, 'a choice closes the panel');
    handle.destroy();
  });

  it('offers the tints it is given under the names it is given', async () => {
    const { handle, trigger } = await mountButton({
      tints: ['azure', 'rose'],
      labels: { azure: 'Sky', rose: 'Blush' },
    });
    trigger().click();
    await settle();
    assert.deepEqual(tokensOf(options()), ['azure', 'rose']);
    assert.deepEqual(
      options().map((row) => row.getAttribute('aria-label')),
      ['Sky', 'Blush']
    );
    handle.destroy();
  });

  it('keeps its panel open across an update, and marks the new tint', async () => {
    const { handle, trigger } = await mountButton();
    trigger().click();
    await settle();
    assert.equal(handle.update({ ...BASE, value: 'rose', onChange() {} }), true);
    await settle();
    assert.equal(trigger().getAttribute('aria-expanded'), 'true');
    const chosen = options().filter((row) => row.getAttribute('aria-selected') === 'true');
    assert.deepEqual(tokensOf(chosen), ['rose']);
    handle.destroy();
  });

  it('leaves no panel behind on destroy', async () => {
    const { handle, trigger } = await mountButton();
    trigger().click();
    await settle();
    handle.destroy();
    await settle();
    assert.equal(options().length, 0);
  });
});
