/**
 * The rows of a `SortableList` sit on the list's own `gap`, measured in Chromium
 * beneath Foundry core's `ul li { margin-bottom: 0.25rem }`, which the row must reset; and a long
 * one-line name a caller draws in its row is cut, never doubling the row's height.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-sortable-list-gap-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/appLocalizer.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/RowDisclosure.svelte',
    'src/ui/svelte/components/SortableList.svelte',
  ],
  componentPath: 'src/ui/svelte/components/SortableList.svelte',
});

const ITEMS = ['a', 'b', 'c'].map((id) => ({ id, name: `Step ${id}` }));

let browser;
let tab;

before(async () => {
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await harness.setup();
  let markup;
  try {
    const target = await harness.mount({
      items: ITEMS,
      itemLabel: (item) => item.name,
      numbered: true,
    });
    markup = target.innerHTML;
  } finally {
    harness.teardown();
  }
  const core = readFileSync(resolve(repoRoot, 'tests/fixtures/foundry-core-min.css'), 'utf8');
  await tab.setContent(
    `<!doctype html><html><head><meta charset="utf-8"><style>${core}</style>
<style>@layer modules {${readStylesheet()}}</style></head>
<body class="game"><div class="fabricate fabricate-app" style="padding:16px">${markup}</div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

describe('SortableList row spacing, rendered', () => {
  it('resets the user-agent and Foundry margin on every row', async () => {
    const margins = await tab.evaluate(() =>
      [...document.querySelectorAll('.fabricate-sortable-list-row')].map(
        (row) => getComputedStyle(row).marginBottom
      )
    );
    assert.deepEqual(margins, ['0px', '0px', '0px']);
  });

  it('parts consecutive rows by the list gap alone', async () => {
    const { gap, spacing } = await tab.evaluate(() => {
      const list = document.querySelector('.fabricate-sortable-list');
      const rows = [...list.querySelectorAll(':scope > .fabricate-sortable-list-row')].map((row) =>
        row.getBoundingClientRect()
      );
      return {
        gap: Number.parseFloat(getComputedStyle(list).rowGap),
        spacing: rows.slice(1).map((rect, index) => rect.top - rows[index].bottom),
      };
    });
    assert.ok(gap > 0, 'the list declares a row gap');
    assert.deepEqual(spacing, [gap, gap], 'each pair of rows is one list gap apart');
  });

  it('cuts a long one-line name in the caller’s row and keeps the controls beside it', async () => {
    const { heights, cut, controls } = await tab.evaluate(() => {
      const list = document.querySelector('.fabricate-sortable-list');
      const rows = [...list.querySelectorAll(':scope > .fabricate-sortable-list-row')];
      list.style.width = '300px';
      const name = document.createElement('span');
      name.textContent = 'An extraordinarily long progressive stage name that cannot fit';
      name.style.cssText =
        'flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      rows[1].querySelector('.fabricate-sortable-list-content').replaceChildren(name);
      const box = rows[1].getBoundingClientRect();
      const rocker = rows[1].querySelector('.fabricate-sortable-list-rocker');
      return {
        heights: rows.map((row) => row.getBoundingClientRect().height),
        cut: name.scrollWidth > name.clientWidth,
        controls: box.right - rocker.getBoundingClientRect().right,
      };
    });
    assert.equal(heights[1], heights[0], 'the row is no taller');
    assert.ok(cut, 'the name is cut');
    assert.ok(controls > 0 && controls < 20, `the moves end ${controls}px from the row's end`);
  });
});
