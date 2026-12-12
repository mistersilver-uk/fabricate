/**
 * `PickerRow`'s own copy beyond the matrix, by key: the tag row's controls, the no-match note, the
 * read-only faces' fallback words, an unnamed knowledge row's name, and the currency reward body.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import {
  KIND_WORD,
  PICKER_ROW_MODULES,
  R,
  SURFACES,
  openTagAdder,
  rowMounter,
  type,
  unnamed,
} from '../helpers/pickerRowFixtures.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-picker-row-copy-',
  ...PICKER_ROW_MODULES,
});
const mountRow = rowMounter(harness);
let restoreI18n;

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const ingredient = SURFACES['recipe ingredient'];
const result = SURFACES['recipe result'];

describe('PickerRow: the tag row names its own controls', () => {
  it('names the chip remove, the match group, the adder and the adder’s search', async () => {
    const start = { ...unnamed('tags'), tags: ['herb'] };
    const { target } = await mountRow(ingredient, start);
    const remove = target.querySelector(
      `:scope [data-recipe-tag="${start.tags[0]}"] [data-recipe-remove="tag"]`
    );
    const removeName = localized(`${R}.RemoveTag`);
    assert.deepEqual([remove.getAttribute('aria-label'), remove.title], [removeName, removeName]);
    const group = target
      .querySelector('[data-recipe-tag-match="any"]')
      .closest('[role="radiogroup"]');
    assert.equal(group.getAttribute('aria-label'), localized(`${R}.TagMatch`));
    const adder = target.querySelector('[data-recipe-add-tag]');
    assert.equal(adder.textContent.trim(), localized(KIND_WORD.tags), 'the adder reads its kind');

    const panel = await openTagAdder(target);
    const search = panel.querySelector(':scope .manager-travel-popover-search input');
    const searchWord = localized(`${R}.TagSearchPlaceholder`);
    assert.deepEqual(
      [search.placeholder, search.getAttribute('aria-label')],
      [searchWord, searchWord]
    );
  });
});

describe('PickerRow: the rest of the row’s own words', () => {
  it('says so when a search matches no suggestion, and not before', async () => {
    const { target } = await mountRow(ingredient, unnamed('component'));
    const field = target.querySelector('[data-recipe-option-search]');
    const note = () => target.ownerDocument.querySelector('[data-recipe-option-no-matches]');
    await type(field, 'coa');
    assert.ok(!note(), 'a matching search draws suggestions instead');
    await type(field, 'zzz');
    assert.equal(note().textContent.trim(), localized(`${R}.NoMatches`));
  });

  it('a read-only face with no stored subject reads its kind’s fallback word', async () => {
    for (const [kind, hook, key] of [
      ['currency', '[data-recipe-currency-readonly]', `${R}.CurrencyDisabledUnitFallback`],
      ['knowledge', '[data-recipe-knowledge-readonly]', KIND_WORD.knowledge],
    ]) {
      const { target } = await mountRow(result, unnamed(kind), { readonlyKinds: [kind] });
      assert.equal(target.querySelector(hook).textContent, localized(key), kind);
      harness.remount();
    }
  });

  it('an unnamed knowledge row is called by its kind word', async () => {
    const { target } = await mountRow(result, unnamed('knowledge'));
    assert.equal(
      target.querySelector('[data-recipe-remove]').getAttribute('aria-label'),
      rendered(`${R}.RemoveNamed`, { name: localized(KIND_WORD.knowledge) })
    );
  });

  it('labels a named currency reward’s two fields by key, call-it before why', async () => {
    const { target } = await mountRow(result, { ...unnamed('currency'), id: 'gp' });
    const labelOfField = (hook) =>
      target.querySelector(`[${hook}]`).closest('label').querySelector('span').textContent;
    assert.deepEqual(['data-recipe-reward-label', 'data-recipe-reward-reason'].map(labelOfField), [
      localized(`${R}.RewardLabel`),
      localized(`${R}.RewardReason`),
    ]);
  });
});
