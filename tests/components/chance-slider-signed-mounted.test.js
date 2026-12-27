/**
 * `ChanceSlider`'s signed form, mounted: its fill runs from the track's zero to the value, on
 * either side, while the plain form fills from the track's start.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const CHANCE_SLIDER = 'src/ui/svelte/components/ChanceSlider.svelte';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-chance-slider-signed-',
  compiledModules: [CHANCE_SLIDER],
  componentPath: CHANCE_SLIDER,
});

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

/** The control's fill width and start, as its inline style writes them. */
async function fillOf(props) {
  const root = await harness.mount({ onChange: () => {}, ...props });
  const control = root.querySelector('.manager-chance-slider-control');
  return [
    control.style.getPropertyValue('--fab-drop-rate-value'),
    control.style.getPropertyValue('--fab-drop-rate-start'),
  ];
}

describe('a signed chance slider', () => {
  it('fills from zero to the value, on either side of it', async () => {
    assert.deepEqual(await fillOf({ signed: true, min: -100, max: 100, value: 50 }), [
      '25%',
      '50%',
    ]);
    await harness.remount();
    assert.deepEqual(await fillOf({ signed: true, min: -100, max: 100, value: -20 }), [
      '10%',
      '40%',
    ]);
  });

  it('fills from the start when it is not signed', async () => {
    assert.deepEqual(await fillOf({ value: 30 }), ['30%', '']);
  });
});
