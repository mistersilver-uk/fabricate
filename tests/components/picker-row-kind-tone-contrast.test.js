/**
 * The requirement row's kind tints in all seven themes: each kind's glyph ink, read off the shipped
 * `is-<tone>` rules, clears the 3:1 non-text floor on `--fab-bg-2` and on the 26px lead plate's own
 * ground, but for three shipped tints on Foundry's palette, pinned; every kind takes its own token.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { KIND_META, KIND_ORDER } from '../../src/ui/svelte/components/pickerRowKinds.js';
import { collectStyleCorpus, rulesIn } from '../helpers/styleBlockScan.js';
import { declaredToken, shortfalls, themePalettes } from '../helpers/themePaletteContrast.js';

/** The module sheet, its imports joined in, `styles/fabricate-manager-recipe-editor.css` among them. */
const SHEET = 'styles/fabricate.css';
const rules = rulesIn(collectStyleCorpus()[SHEET]);
const themes = themePalettes(rules);
const token = (selector, property) => declaredToken(rules, selector, property, SHEET);

const PLATE = '.fabricate-picker-row .manager-recipe-option-lead';
const PLATE_GROUND = token(PLATE, 'background');
/** The kinds the row tints; `tool` draws in the row's own ink. */
const TINTED = KIND_ORDER.filter((kind) => kind !== 'tool').map((kind) => KIND_META[kind].tone);
const INK = Object.fromEntries(TINTED.map((tone) => [tone, token(`${PLATE}.is-${tone}`, 'color')]));

test('the lead plate paints --fab-bg-2, and standing and activity take butter and aqua', () => {
  assert.equal(PLATE_GROUND, '--fab-bg-2');
  assert.equal(INK.standing, '--fab-tag-butter');
  assert.equal(INK.activity, '--fab-tag-aqua');
});

test('every kind takes a token no other kind takes', () => {
  assert.equal(new Set(Object.values(INK)).size, TINTED.length, JSON.stringify(INK));
});

test('every kind’s glyph, in the row, its list and the kind menu, reads one token', () => {
  for (const tone of TINTED) {
    for (const selector of [
      `.fabricate-picker-row .manager-recipe-option-mark.is-${tone}`,
      `.fabricate-picker-row-panel .manager-recipe-option-mark.is-${tone}`,
      `.fabricate-action-menu-panel button.manager-action-menu-item.is-${tone} > i`,
    ]) {
      assert.equal(token(selector, 'color'), INK[tone], selector);
    }
  }
});

/** The shipped tints that fall short on Foundry's own palette, pinned ratio for ratio. */
const KNOWN_SHORT = Object.freeze({
  component: ['foundry-native: --fab-success on --fab-bg-2 2.69:1'],
  tag: ['foundry-native: --fab-purple on --fab-bg-2 1.80:1'],
  essence: ['foundry-native: --fab-info on --fab-bg-2 2.74:1'],
});

for (const tone of TINTED) {
  for (const ground of new Set(['--fab-bg-2', PLATE_GROUND])) {
    const pinned = KNOWN_SHORT[tone] ?? [];
    const claim = pinned.length > 0 ? 'falls short only where pinned' : 'clears 3:1 in every theme';
    test(`the ${tone} glyph ${claim} on ${ground}`, () => {
      assert.deepEqual(shortfalls(themes, INK[tone], [ground], 3), pinned);
    });
  }
}

test('standing and activity, the companion kinds, clear 3:1 everywhere', () => {
  assert.equal(KNOWN_SHORT.standing, undefined);
  assert.equal(KNOWN_SHORT.activity, undefined);
});
