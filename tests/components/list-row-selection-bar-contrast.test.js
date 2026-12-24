/**
 * The `ListRow` `selectionMark: 'bar'` start bar and a mark drawn without its tile. The bar is a
 * 3px `--fab-accent` inset shadow that clears 3:1 against the selected wash, and against a danger
 * row's fill, over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in all seven
 * palettes. A glyph in `leading` takes the row's ink, which clears 3:1 on the row's own fill, the
 * selected wash, the hover wash and each tone wash over those grounds. Read off the rules.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { collectStyleCorpus, rulesIn, splitSelectorList } from '../helpers/styleBlockScan.js';
import {
  propertiesOf,
  shortfalls,
  themePalettes,
  tokenReader,
} from '../helpers/themePaletteContrast.js';

const SHEET = 'styles/fabricate.css';
const corpus = collectStyleCorpus();
const rules = rulesIn(corpus[SHEET]);
const themes = themePalettes(rules);
const token = tokenReader(corpus);
const GROUNDS = Object.freeze(['--fab-bg-0', '--fab-bg-1', '--fab-surface', '--fab-bg-2']);
const BAR = '.fabricate-list-row.is-selection-bar:not(.is-danger)';
const DANGER_BAR = '.fabricate-list-row.is-danger.is-selection-bar.is-selection-bar';
const FACE = '.fabricate-list-row.is-selected-face:not(.is-danger)';
const HOVER =
  ".fabricate-list-row:not(.is-danger):has(> .fabricate-list-row-open:enabled:hover:not([aria-pressed='true'], [aria-disabled='true']))";

const shadowOf = (selector) => {
  const found = rules.filter((rule) => splitSelectorList(rule.selector).includes(selector));
  assert.equal(found.length, 1, selector);
  return propertiesOf(found[0]).get('box-shadow');
};
const BAR_LAYER = 'inset 3px 0 0 var(--fab-accent)';

test('draws the bar as a 3px accent inset shadow, beside the danger row’s accent ring', () => {
  assert.deepEqual(splitSelectorList(shadowOf(BAR)), [BAR_LAYER]);
  assert.deepEqual(splitSelectorList(shadowOf(DANGER_BAR)), [
    BAR_LAYER,
    'inset 0 0 0 1px var(--fab-accent-border)',
  ]);
});

test('the bar clears 3:1 on the selected wash and on the danger fill over each ground', () => {
  const washes = [
    token(SHEET, FACE, 'background'),
    token(SHEET, '.fabricate-list-row.is-danger', 'background'),
  ];
  for (const wash of washes) {
    for (const ground of GROUNDS) {
      assert.deepEqual(
        shortfalls(themes, '--fab-accent', [wash, ground], 3),
        [],
        `${wash} ${ground}`
      );
    }
  }
});

test('a leading glyph in the row’s ink clears 3:1 on its own fill and on every wash', () => {
  const rest = token(SHEET, '.fabricate-list-row', 'color');
  assert.deepEqual(
    shortfalls(themes, rest, [token(SHEET, '.fabricate-list-row', 'background')], 3),
    []
  );
  const washed = [
    FACE,
    HOVER,
    ...['positive', 'danger', 'accent'].map((tone) => `.fabricate-list-row.is-${tone}`),
  ];
  for (const selector of washed) {
    const ink = token(SHEET, selector, 'color');
    const wash = token(SHEET, selector, 'background');
    for (const ground of GROUNDS) {
      assert.deepEqual(shortfalls(themes, ink, [wash, ground], 3), [], `${selector} ${ground}`);
    }
  }
});

test('the leading wrapper paints no tile, so a glyph there is drawn without one', () => {
  const wrapper = rules.filter((rule) =>
    splitSelectorList(rule.selector).some((selector) =>
      selector.endsWith('.fabricate-list-row-leading')
    )
  );
  assert.ok(wrapper.length > 0);
  for (const rule of wrapper) {
    const painting = [...propertiesOf(rule).keys()].filter((name) =>
      /^(background|border|box-shadow|outline)/u.test(name)
    );
    assert.deepEqual(painting, [], rule.selector);
  }
});
