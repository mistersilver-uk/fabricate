/**
 * The requirement row's kind tints in all seven themes: each kind's glyph ink, read off the shipped
 * `is-<tone>` rules, clears the 3:1 non-text floor on `--fab-bg-2` and on the 26px lead plate's own
 * ground, but for three shipped tints on Foundry's palette, pinned; and every two kinds' tints are
 * told apart as rendered, at least ΔE 10 (CIE76) in every theme, but for one shipped pair, pinned.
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

test('the lead plate paints --fab-bg-2, and standing and activity take butter and azure', () => {
  assert.equal(PLATE_GROUND, '--fab-bg-2');
  assert.equal(INK.standing, '--fab-tag-butter');
  assert.equal(INK.activity, '--fab-tag-azure');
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

/** sRGB `#RRGGBB` or `rgb(r g b)` to CIE L*a*b* (D65), for a rendered colour distance. */
function labOf(value) {
  const hex = value.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/iu);
  const rgb = hex
    ? hex.slice(1).map((pair) => Number.parseInt(pair, 16))
    : value
        .match(/^rgb\(([\d.]+) ([\d.]+) ([\d.]+)\)$/u)
        .slice(1)
        .map(Number);
  const [r, g, b] = rgb
    .map((channel) => channel / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const f = (t) => (t > 216 / 24_389 ? Math.cbrt(t) : ((24_389 / 27) * t + 16) / 116);
  const [x, y, z] = [
    (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.950_47,
    r * 0.2126 + g * 0.7152 + b * 0.0722,
    (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.088_83,
  ].map(f);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** The one shipped pair closer than ΔE 10, pinned to its theme. */
const KNOWN_CLOSE = Object.freeze(['hearth-herb: component/essence 7.9']);

test('every two kinds’ tints are at least ΔE 10 apart as rendered, in every theme', () => {
  const close = [...themes].flatMap(([theme, tokens]) =>
    TINTED.flatMap((first, index) =>
      TINTED.slice(index + 1).flatMap((second) => {
        const distance = Math.hypot(
          ...labOf(tokens.get(INK[first])).map(
            (axis, at) => axis - labOf(tokens.get(INK[second]))[at]
          )
        );
        return distance < 10 ? [`${theme}: ${first}/${second} ${distance.toFixed(1)}`] : [];
      })
    )
  );
  assert.deepEqual(close, KNOWN_CLOSE);
});
