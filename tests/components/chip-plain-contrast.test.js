/**
 * The `plain` `Chip` emphasis: no edge and no fill, so each published `tone`'s ink, and the
 * default ink, is read on the ground beneath the chip and clears 4.5:1 on `--fab-bg-0`,
 * `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in all seven palettes. Its rule comes after every
 * tone, the tint and `struck`, so it wins their ties, and turns the edge transparent rather than
 * removing it, so each density keeps its height. Read off the rules.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { styleTextOf } from '../helpers/splitComponentStyles.js';
import { collectStyleCorpus, rulesIn, splitSelectorList } from '../helpers/styleBlockScan.js';
import { propertiesOf, shortfalls, themePalettes } from '../helpers/themePaletteContrast.js';

const CHIP = 'src/ui/svelte/components/Chip.svelte';
const corpus = collectStyleCorpus();
const themes = themePalettes(rulesIn(corpus['styles/fabricate.css']));
const rules = rulesIn(styleTextOf(corpus, CHIP));
const GROUNDS = Object.freeze(['--fab-bg-0', '--fab-bg-1', '--fab-surface', '--fab-bg-2']);
const PUBLISHED_TONES = Object.freeze([
  '',
  'positive',
  'warning',
  'danger',
  'info',
  'neutral',
  'accent',
]);
const PLAIN = '.manager-chip.is-plain';

const indexOf = (selector) =>
  rules.findIndex((rule) => splitSelectorList(rule.selector).includes(selector));
const tokenOf = (value) => /^var\((--fab-[\w-]+)\)$/u.exec(value ?? '')?.[1];

function inkOf(tone) {
  const own = tone ? propertiesOf(rules[indexOf(`.manager-chip.is-${tone}`)]).get('color') : null;
  return tokenOf(own ?? propertiesOf(rules[indexOf('.manager-chip')]).get('color'));
}

test('plain clears the edge and the fill and leaves the ink and the geometry alone', () => {
  const plain = rules.filter((rule) => splitSelectorList(rule.selector).includes(PLAIN));
  assert.equal(plain.length, 1);
  assert.deepEqual(Object.fromEntries(propertiesOf(plain[0])), {
    'border-color': 'transparent',
    background: 'none',
  });
});

test('plain comes after every published tone, the tint and struck, so its paint wins their ties', () => {
  const plain = indexOf(PLAIN);
  const earlier = [
    ...PUBLISHED_TONES.filter(Boolean).map((tone) => `.manager-chip.is-${tone}`),
    '.manager-chip.has-tint',
    '.manager-chip.is-struck',
    '.manager-chip.is-row',
  ];
  for (const selector of earlier) {
    const at = indexOf(selector);
    assert.ok(at >= 0 && at < plain, `${selector} precedes plain`);
  }
});

for (const tone of PUBLISHED_TONES) {
  test(`the plain ${tone || 'default'} ink clears 4.5:1 on each of the four grounds in all seven palettes`, () => {
    const ink = inkOf(tone);
    assert.ok(ink, `${tone || 'default'} inks one token`);
    for (const ground of GROUNDS) {
      assert.deepEqual(shortfalls(themes, ink, [ground]), [], ground);
    }
  });
}

for (const tone of PUBLISHED_TONES) {
  test(`the plain ${tone || 'default'} ink clears 4.5:1 in a selected row on the page ground`, () => {
    assert.deepEqual(shortfalls(themes, inkOf(tone), ['--fab-surface-active', '--fab-bg-0']), []);
  });
}
