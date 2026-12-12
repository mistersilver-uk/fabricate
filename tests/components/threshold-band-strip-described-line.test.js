/** `ThresholdBandStrip`'s hidden description states each line through one localized format string. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-band-strip-line-',
  rawModules: [
    'src/ui/svelte/util/rangeBarGeometry.js',
    'src/ui/svelte/util/rangeBarText.js',
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/appLocalizer.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/ThresholdBandStrip.svelte',
    'src/ui/svelte/components/RangeBarMarker.svelte',
    'src/ui/svelte/components/IconButton.svelte',
  ],
  componentPath: 'src/ui/svelte/components/ThresholdBandStrip.svelte',
});

const BANDS = [
  { id: 'slag', name: 'Slag', from: 1, to: 9, range: '1-9' },
  { id: 'rough', name: 'Rough', from: 10, to: 17, range: '10-17' },
];

let shipped;
before(async () => {
  await harness.setup();
  shipped = globalThis.game.i18n.localize;
});
after(() => harness.teardown());
afterEach(() => {
  globalThis.game.i18n.localize = shipped;
  harness.remount();
});

describe('ThresholdBandStrip: described lines', () => {
  it('states each described line through the DescribedLine key', async () => {
    globalThis.game.i18n.localize = (key) =>
      key === 'FABRICATE.Common.RangeBar.DescribedLine' ? '{value} <- {label}' : key;
    const root = await harness.mount({ bands: BANDS, binding: 'fixed', readonly: true });
    const lines = [...root.querySelectorAll(':scope [data-band-strip-band-list] li')].map((li) =>
      li.textContent.trim()
    );
    assert.deepEqual(lines, ['1-9 <- Slag', '10-17 <- Rough']);
  });
});
