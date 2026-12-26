/**
 * The d100 drop rules table keeps its own height in the task editor's panel when a card below it
 * overflows the panel, as the Failure set card does: the panel's rows size to their cards, and a
 * clipping table must not let its row collapse to its border. Measured in Chromium against the
 * shipped stylesheet; the panel's grid is restated here, as `GatheringTaskEditView` scopes it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const ROWS = 120;

let browser;
let tab;

before(async () => {
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await tab.setContent(
    `<!doctype html><html><head><meta charset="utf-8">
<style>${readFileSync(resolve(repoRoot, 'tests/fixtures/foundry-core-min.css'), 'utf8')}</style>
<style>@layer modules {${readStylesheet()}}</style>
</head><body class="game"><div class="fabricate-manager" style="width:900px">
  <div class="manager-editor-tab-panel manager-gathering-task-panel"
       style="display:grid;grid-auto-rows:auto;gap:12px;height:400px">
    <div style="height:340px">browser</div>
    <div class="fabricate-data-table manager-task-drops-card" data-case="table">
      <div style="height:${ROWS}px">rows</div>
    </div>
    <section style="height:300px">failure set</section>
  </div>
</div></body></html>`
  );
});

after(() => browser?.close());

it('keeps the drop rules table at its rows’ height under a card that overflows the panel', async () => {
  const height = await tab.$eval('[data-case="table"]', (el) => el.getBoundingClientRect().height);
  assert.ok(height >= ROWS, `the table is ${height}px tall, below its ${ROWS}px of rows`);
});
