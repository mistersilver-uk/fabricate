/** The column headers of `DataTable` and `TreeTable` are small text: 4.5:1 in all seven themes. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { collectStyleCorpus, rulesIn } from '../helpers/styleBlockScan.js';
import { declaredToken, shortfalls, themePalettes } from '../helpers/themePaletteContrast.js';

const SHEET = 'styles/fabricate.css';
const HEADERS = Object.freeze({
  DataTable: '.fabricate-data-table.fabricate-data-table .fabricate-data-table-head',
  TreeTable: '.fabricate-tree-table .fabricate-tree-table-column',
});
const GROUNDS = Object.freeze(['--fab-bg-0', '--fab-bg-1', '--fab-surface', '--fab-bg-2']);

const rules = rulesIn(collectStyleCorpus()[SHEET]);
const themes = themePalettes(rules);

for (const [name, selector] of Object.entries(HEADERS)) {
  test(`a ${name} column header clears 4.5:1 on every ground`, () => {
    const ink = declaredToken(rules, selector, 'color', SHEET);
    for (const ground of GROUNDS) {
      assert.deepEqual(shortfalls(themes, ink, [ground]), [], `${ink} on ${ground}`);
    }
  });
}
