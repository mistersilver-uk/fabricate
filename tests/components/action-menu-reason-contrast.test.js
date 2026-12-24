/**
 * An unavailable `ActionMenu` item's reason line: it inks `--fab-text-muted`, which clears 4.5:1
 * on the menu's `--fab-bg-0` ground and on the `--fab-surface-raised` focus fill over it in all
 * seven palettes, and the item's disabled dimming reaches its glyph and label and never the reason.
 * Read off the rules.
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
const ITEM = '.fabricate-action-menu-panel button.manager-action-menu-item';
const REASON = `${ITEM} > .manager-action-menu-item-reason`;

const rulesFor = (selector) =>
  rules.filter((rule) => splitSelectorList(rule.selector).includes(selector));

test('the reason clears 4.5:1 on the menu ground and on the focused item’s fill', () => {
  const ink = token(SHEET, REASON, 'color');
  const ground = token(
    SHEET,
    '.fabricate-action-menu-panel.manager-action-menu-panel',
    'background'
  );
  const focus = token(SHEET, `${ITEM}[data-action-menu-focused]:not(:disabled)`, 'background');
  assert.deepEqual(shortfalls(themes, ink, [ground]), []);
  assert.deepEqual(shortfalls(themes, ink, [focus, ground]), []);
});

test('an unavailable item dims its glyph and label, not the reason, and takes no hover fill', () => {
  const dimmed = rulesFor(`${ITEM}[aria-disabled='true'] > :not(.manager-action-menu-item-reason)`);
  // The dim, and the forced-colours rule that inks the same children GrayText where it cannot show.
  assert.deepEqual(
    dimmed.map((rule) => [propertiesOf(rule).get('opacity'), propertiesOf(rule).get('color')]),
    [
      ['0.45', undefined],
      [undefined, 'GrayText'],
    ]
  );
  assert.equal(
    rulesFor(`${ITEM}[aria-disabled='true']`).every((rule) => !propertiesOf(rule).has('opacity')),
    true
  );
  assert.equal(rulesFor(`${ITEM}:hover:not(:disabled, [aria-disabled='true'])`).length, 1);
});
