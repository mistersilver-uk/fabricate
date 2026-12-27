/**
 * A `PickerRow` component search over a catalogue whose entries carry tags: the query finds an
 * entry by its name or by one of its tags, an entry found by a tag alone shows that tag after its
 * name, and Enter commits the top suggestion either way.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { componentCatalogue } from '../../src/ui/svelte/components/resultRows.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import { PICKER_ROW_MODULES, SURFACES, rowMounter, type } from '../helpers/pickerRowFixtures.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-row-tags-',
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

const OPTIONS = Object.freeze([
  { id: 'c-potion', name: 'Potion of Healing' },
  { id: 'c-antitoxin', name: 'Antitoxin' },
  { id: 'c-ore', name: 'Iron Ore' },
]);
const TAGS = Object.freeze([
  { id: 'c-potion', tags: ['potion'] },
  { id: 'c-antitoxin', tags: ['remedy', 'potion'] },
  { id: 'c-ore', tags: ['ore'] },
]);
const EMPTY = Object.freeze({ kind: 'component', id: '', tags: [], tagMatch: 'any', quantity: 1 });

async function search(query) {
  const { target, changes } = await mountRow(SURFACES['gathering task result'], EMPTY, {
    catalogue: componentCatalogue(OPTIONS, TAGS),
  });
  await type(target.querySelector('input[data-recipe-option-search]'), query);
  const doc = target.ownerDocument;
  const suggestions = [...doc.querySelectorAll('[data-recipe-option-suggestion]')].map((node) => [
    node.getAttribute('data-recipe-option-suggestion'),
    node.querySelector('[data-recipe-option-matched-tag]')?.textContent.trim() ?? '',
  ]);
  return { target, changes, suggestions };
}

describe('a component search that reads tags', () => {
  it('finds a component by its name or a tag, naming the tag only where the name missed', async () => {
    const { suggestions } = await search('potion');
    assert.deepEqual(suggestions, [
      ['c-potion', ''],
      ['c-antitoxin', '#potion'],
    ]);
  });

  it('names the first tag that matches, and leaves out a component nothing matches', async () => {
    const { suggestions } = await search('rem');
    assert.deepEqual(suggestions, [['c-antitoxin', '#remedy']]);
  });

  it('commits a component found by a tag on Enter', async () => {
    const { target, changes } = await search('remedy');
    target
      .querySelector('input[data-recipe-option-search]')
      .dispatchEvent(
        new globalThis.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
      );
    assert.equal(changes.at(-1)?.[0]?.id, 'c-antitoxin');
  });
});

describe('the result catalogue', () => {
  it('carries each component’s tags by id, and none where it has no record', () => {
    const { component } = componentCatalogue(OPTIONS, TAGS.slice(0, 1));
    assert.deepEqual(
      component.map((entry) => [entry.id, entry.tags]),
      [
        ['c-potion', ['potion']],
        ['c-antitoxin', undefined],
        ['c-ore', undefined],
      ]
    );
    assert.equal(Object.hasOwn(componentCatalogue(OPTIONS).component[0], 'tags'), false);
  });
});
