/** KickerHeading: a Kicker beside its hint; a bare Kicker with no hint, nothing with neither. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-kicker-heading-',
  compiledModules: [
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/KickerHeading.svelte',
  ],
  componentPath: 'src/ui/svelte/components/KickerHeading.svelte',
  rootClass: 'fabricate-app',
});

/** The heading's row, its kicker and its hint, as their text or `null` when not drawn. */
async function headingOf(props) {
  const target = await harness.mount(props);
  const root = target.querySelector('.fab-region-heading');
  const kicker = target.querySelector('.fab-kicker');
  const hint = target.querySelector('.fab-region-heading-hint');
  return {
    target,
    root,
    bare: kicker && !root ? kicker : null,
    kicker: kicker ? kicker.textContent : null,
    hint: hint ? hint.textContent : null,
    accent: Boolean(kicker?.classList.contains('is-accent')),
  };
}

describe('KickerHeading', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(harness.remount);

  it('draws the kicker and its hint on one row', async () => {
    const { kicker, hint, root } = await headingOf({ label: 'Choose one', hint: 'Pick a way' });
    assert.deepEqual({ kicker, hint }, { kicker: 'Choose one', hint: 'Pick a way' });
    assert.equal(root.querySelector('.fab-kicker').tagName, 'SPAN');
  });

  it('draws no kicker without a label', async () => {
    const { kicker, hint, root } = await headingOf({ hint: 'Pick a way' });
    assert.deepEqual({ kicker, hint }, { kicker: null, hint: 'Pick a way' });
    assert.ok(root, 'the hint keeps its row');
  });

  it('draws a bare kicker, with no row, without a hint', async () => {
    const { kicker, hint, root, bare } = await headingOf({ label: 'Choose one' });
    assert.deepEqual({ kicker, hint }, { kicker: 'Choose one', hint: null });
    assert.ok(!root, 'no heading row');
    assert.equal(bare.tagName, 'P', 'a bare Kicker at its own host');
  });

  it('draws nothing without a label or a hint', async () => {
    const { target } = await headingOf({});
    assert.equal(target.querySelectorAll('*').length, 0);
  });

  it('forwards its tone to the kicker, bare or in its row', async () => {
    assert.equal((await headingOf({ label: 'Choose one', tone: 'accent' })).accent, true);
    await harness.remount();
    assert.equal(
      (await headingOf({ label: 'Choose one', hint: 'x', tone: 'accent' })).accent,
      true
    );
    await harness.remount();
    assert.equal((await headingOf({ label: 'Choose one' })).accent, false);
  });

  it('lands a hook on its row, and none on a bare kicker', async () => {
    const { root } = await headingOf({
      label: 'Every craft uses',
      hint: 'x',
      'data-region': 'fixed',
    });
    assert.equal(root.dataset.region, 'fixed');
    await harness.remount();
    const { bare } = await headingOf({ label: 'Every craft uses', 'data-region': 'fixed' });
    assert.ok(!('region' in bare.dataset), 'a bare kicker is spread nothing');
  });
});
