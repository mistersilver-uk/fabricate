/** KickerHeading: a Kicker and an optional hint on one row, each drawn only when given. */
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

/** The heading's root, its kicker and its hint, as their text or `null` when not drawn. */
async function headingOf(props) {
  const target = await harness.mount(props);
  const root = target.querySelector('.fab-region-heading');
  const kicker = root.querySelector('.fab-kicker');
  const hint = root.querySelector('.fab-region-heading-hint');
  return {
    root,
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
    const { kicker, hint } = await headingOf({ hint: 'Pick a way' });
    assert.deepEqual({ kicker, hint }, { kicker: null, hint: 'Pick a way' });
  });

  it('draws no hint without one', async () => {
    const { kicker, hint } = await headingOf({ label: 'Choose one' });
    assert.deepEqual({ kicker, hint }, { kicker: 'Choose one', hint: null });
  });

  it('forwards its tone to the kicker', async () => {
    assert.equal((await headingOf({ label: 'Choose one', tone: 'accent' })).accent, true);
    await harness.remount();
    assert.equal((await headingOf({ label: 'Choose one' })).accent, false);
  });

  it('lands a hook on its root', async () => {
    const { root } = await headingOf({ label: 'Every craft uses', 'data-region': 'fixed' });
    assert.equal(root.dataset.region, 'fixed');
  });
});
