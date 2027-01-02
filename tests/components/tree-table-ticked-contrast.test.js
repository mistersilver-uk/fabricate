/**
 * A ticked `TreeTable` row that draws a picture, in all seven themes: it wears the selected wash and
 * edge, no hover rule takes them away, and its name, second line and figures clear 4.5:1 on the wash
 * and on the hover ground over each ground the table sits on.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { collectStyleCorpus, rulesIn } from '../helpers/styleBlockScan.js';
import { shortfalls, themePalettes, tokenReader } from '../helpers/themePaletteContrast.js';

const SHEET = 'styles/fabricate.css';
const corpus = collectStyleCorpus();
const rules = rulesIn(corpus[SHEET]);
const themes = themePalettes(rules);
const token = tokenReader(corpus);

const GROUNDS = Object.freeze(['--fab-bg-0', '--fab-bg-1', '--fab-surface', '--fab-bg-2']);
const TICKED = '.fabricate-tree-table .fabricate-tree-table-row.is-ticked';
const SECOND_LINE = '.fabricate-tree-table .fabricate-tree-table-stack > .fabricate-tree-table-sub';
const ROW_HOVER = /\.fabricate-tree-table-row\S*:hover$/;

test('inks the name and second line to clear 4.5:1 when ticked and under the pointer', () => {
  const wash = token(SHEET, TICKED, 'background');
  const second = token(SHEET, SECOND_LINE, 'color');
  assert.equal(wash, '--fab-surface-active');
  for (const ground of GROUNDS) {
    for (const ink of ['--fab-text', second]) {
      for (const layer of [wash, '--fab-surface-raised']) {
        assert.deepEqual(shortfalls(themes, ink, [layer, ground]), [], `${ink} on ${ground}`);
      }
    }
  }
});

test('keeps the ticked ground under the pointer', () => {
  const hovers = rules
    .flatMap((rule) => String(rule.selector).split(/,(?![^(]*\))/))
    .map((selector) => selector.trim())
    .filter((selector) => ROW_HOVER.test(selector.replaceAll(', ', ',')));
  assert.ok(hovers.length >= 2, 'both hover rules are read');
  for (const selector of hovers) assert.ok(selector.includes('.is-ticked'), selector);
});
