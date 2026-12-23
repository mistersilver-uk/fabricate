/** `TintPicker` mounted as a popover: the text drawn for a search that matches no colour. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const PICKER_PATH = 'src/ui/svelte/components/TintPicker.svelte';
const PANEL = '.fabricate-color-picker-popover.fabricate-picker-popover';
const NO_MATCH_QUERY = 'zzzz-no-such-colour';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-tint-picker-no-matches-',
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/managerColorTokens.js',
  ],
  compiledModules: [
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    'src/ui/svelte/components/TintSwatches.svelte',
    PICKER_PATH,
  ],
  componentPath: PICKER_PATH,
});

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n();
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

/** Opens the palette on an anchor, types a query that matches nothing and returns the panel. */
async function searchForNothing(props = {}, context = undefined) {
  const anchor = globalThis.document.createElement('button');
  globalThis.document.body.append(anchor);
  await harness.mount({ anchor, open: true, ...props }, { context });
  await harness.setProps({});
  const query = globalThis.document.querySelector(`${PANEL} input[role="combobox"]`);
  query.value = NO_MATCH_QUERY;
  query.dispatchEvent(new Event('input', { bubbles: true }));
  await harness.setProps({});
  await new Promise((resolveTurn) => setTimeout(resolveTurn, 0));
  anchor.remove();
  return globalThis.document.querySelector(PANEL);
}

describe('TintPicker no-match text', () => {
  it('draws the caller’s text when a search matches no colour', async () => {
    const text = 'No such tint in this palette';
    const panel = await searchForNothing({ noMatchesHint: text });
    assert.ok(panel.textContent.includes(text), 'the panel says what the caller passed');
  });

  it('draws the picker’s own localized line when none is passed', async () => {
    const { APP_LOCALIZER } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
    const panel = await searchForNothing(
      {},
      new Map([[APP_LOCALIZER, (key) => game.i18n.localize(key)]])
    );
    assert.ok(panel.textContent.includes(localized('FABRICATE.Common.Picker.NoMatches')));
  });
});
