/**
 * A rolled drop amount is one expression: in the drop rules' Count cell and in the rail's Count
 * field it stays on one line, never breaking between its tokens however narrow the column is.
 * Measured in Chromium against the shipped stylesheet.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const EXPRESSION = '2d6 + @abilities.str.mod';
// The amount is PickerRow's, so it sits under the row's root, drawn as no box of its own.
const amount = `<span class="fabricate-picker-row" style="display:contents"><span
  class="manager-recipe-option-quantity is-readonly" data-recipe-currency-amount
  data-recipe-currency-readonly-amount>${EXPRESSION}</span></span>`;

let browser;
let tab;

before(async () => {
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 640, height: 400 } });
  await tab.setContent(
    `<!doctype html><html><head><meta charset="utf-8">
<style>${readFileSync(resolve(repoRoot, 'tests/fixtures/foundry-core-min.css'), 'utf8')}</style>
<style>@layer modules {${readStylesheet()}}</style>
</head><body class="game"><div class="fabricate-manager" style="width:600px">
  <div style="width:56px"><span class="manager-drop-quantity-cell" data-case="cell">${amount}</span></div>
  <div class="manager-drop-editor-card" style="width:80px">
    <label class="manager-drop-count-editor" data-case="rail">${amount}</label>
  </div>
</div></body></html>`
  );
});

after(() => browser?.close());

it('keeps a long rolled amount on one line in the Count cell and the rail', async () => {
  for (const host of ['cell', 'rail']) {
    const lines = await tab.$eval(
      `[data-case="${host}"] [data-recipe-currency-readonly-amount]`,
      (el) => {
        // The text's own line boxes: a blockified span reports one rect however many lines it has.
        const range = el.ownerDocument.createRange();
        range.selectNodeContents(el);
        return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
      }
    );
    assert.equal(lines, 1, `${host}: the expression breaks onto ${lines} lines`);
  }
});
