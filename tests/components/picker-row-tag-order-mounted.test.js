/**
 * A tagged component search lists name matches before tag-only matches, so Enter takes the name
 * the GM typed; finds a capitalised tag from a lower-case query and shows it as stored; leaves
 * an untagged entry to its name; and speaks a tag hint through a localized hidden line.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { componentCatalogue } from '../../src/ui/svelte/components/resultRows.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { PICKER_ROW_MODULES, SURFACES, rowMounter, type } from '../helpers/pickerRowFixtures.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-row-tag-order-',
  ...PICKER_ROW_MODULES,
});
const mountRow = rowMounter(harness);
let restoreI18n;

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

// Bloodroot, tagged iron-rich, comes before Iron Ore in the catalogue.
const OPTIONS = Object.freeze([
  { id: 'c-bloodroot', name: 'Bloodroot' },
  { id: 'c-ore', name: 'Iron Ore' },
  { id: 'c-tincture', name: 'Clarity Tincture' },
  { id: 'c-salt', name: 'Potion Salt' },
]);
const TAGS = Object.freeze([
  { id: 'c-bloodroot', tags: ['iron-rich'] },
  { id: 'c-ore', tags: ['ore'] },
  { id: 'c-tincture', tags: ['Potion'] },
]);
const EMPTY = Object.freeze({ kind: 'component', id: '', tags: [], tagMatch: 'any', quantity: 1 });

async function search(query, tags = TAGS) {
  const { target, changes } = await mountRow(SURFACES['gathering task result'], EMPTY, {
    catalogue: componentCatalogue(OPTIONS, tags),
  });
  const input = target.querySelector('input[data-recipe-option-search]');
  await type(input, query);
  const options = [...target.ownerDocument.querySelectorAll('[data-recipe-option-suggestion]')];
  const suggestions = options.map((node) => [
    node.getAttribute('data-recipe-option-suggestion'),
    node.querySelector('[data-recipe-option-matched-tag]')?.textContent.trim() ?? '',
  ]);
  return { input, changes, options, suggestions };
}

describe('a tagged component search', () => {
  it('lists name matches before tag-only ones, and Enter takes the name', async () => {
    const { input, changes, suggestions } = await search('iron');
    assert.deepEqual(suggestions, [
      ['c-ore', ''],
      ['c-bloodroot', '#iron-rich'],
    ]);
    input.dispatchEvent(
      new globalThis.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    assert.equal(changes.at(-1)?.[0]?.id, 'c-ore');
  });

  it('finds a capitalised tag from a lower-case query and shows the tag as stored', async () => {
    const { suggestions } = await search('potion');
    assert.deepEqual(suggestions, [
      ['c-salt', ''],
      ['c-tincture', '#Potion'],
    ]);
  });

  it('finds an untagged entry in a tagged list by its name alone', async () => {
    const { suggestions } = await search('salt');
    assert.deepEqual(suggestions, [['c-salt', '']]);
    assert.deepEqual((await search('ore', TAGS.slice(0, 1))).suggestions, [['c-ore', '']]);
  });

  it('hides the #tag from a screen reader and speaks it through a localized line', async () => {
    const { options } = await search('rich');
    const hint = options[0].querySelector('[data-recipe-option-matched-tag]');
    assert.equal(hint.getAttribute('aria-hidden'), 'true');
    const spoken = options[0].querySelector(':scope > .visually-hidden');
    assert.ok(spoken !== null);
    assert.equal(
      spoken.textContent,
      rendered('FABRICATE.Common.Picker.FoundByTag', { tag: 'iron-rich' })
    );
  });
});
