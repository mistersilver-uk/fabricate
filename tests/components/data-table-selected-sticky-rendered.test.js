/**
 * The published `DataTable`'s selected row beside a sticky first cell, measured in Chromium on the
 * markup the seam draws, under the module sheet and the table's own styles: a companion pins the first
 * cell with `position: sticky`, the table scrolls sideways, and the selected row's first cell must stay
 * pinned and draw its highlight over an opaque ground, as the unselected row's pinned cell stays put.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';
import { compile } from 'svelte/compiler';

import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  fabricateTarget,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-data-table-selected-sticky-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

const COLUMNS = Object.freeze([
  { key: 'name', label: 'Character', rowHeader: true },
  ...['a', 'b', 'c', 'd'].map((key) => ({ key, label: `Wide ${key}`, width: '220px' })),
]);
const ROWS = Object.freeze(
  ['wren', 'idrin'].map((id) => ({ id, name: id, a: 'one', b: 'two', c: 'three', d: 'four' }))
);
/** What a companion writes to pin a first column: a low-specificity rule with an opaque ground. */
const COMPANION_PIN =
  '.fabricate-data-table-table{min-width:1000px}.pinned .fabricate-data-table-cell:first-child{position:sticky;left:0;background:rgb(1,2,3)}';

let browser;
let tab;

function tableCss() {
  const path = resolve(repoRoot, 'src/ui/svelte/components/DataTable.svelte');
  // ratchet-exempt(source-pin): the table's compiled style block is this page's stylesheet, read as Svelte would inject it
  return compile(readFileSync(path, 'utf8'), { filename: path, css: 'external' }).css.code;
}

before(async () => {
  const shells = [];
  let markup;
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report() {} });
    const target = fabricateTarget(shells);
    const handle = ui.mount('DataTable', {
      target,
      props: {
        columns: COLUMNS,
        rows: ROWS,
        rowKey: 'id',
        heading: 'Tracking',
        selectedKey: 'wren',
        onSelectRow() {},
      },
    });
    await settle();
    markup = target.innerHTML;
    handle.destroy();
  } finally {
    for (const shell of shells) shell.remove();
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const head = renderedPageHead(['DataTableProgress', 'EmptyState']).replace(
    '</head>',
    `<style>${tableCss()}${COMPANION_PIN}</style></head>`
  );
  await tab.setContent(
    `${head}<body class="game"><div class="fabricate fabricate-app"><div style="padding:16px">` +
      `<div class="pinned" data-place="pinned" style="width:500px">${markup}</div>` +
      `<div data-place="plain" style="width:500px">${markup}</div></div></div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

/** The first cell of the selected and of the other row once `place` is scrolled sideways. */
const scrolled = (place) =>
  tab.evaluate((at) => {
    const host = document.querySelector(`[data-place="${at}"]`);
    const scroller = host.querySelector('.fabricate-data-table-scroll');
    scroller.scrollLeft = 300;
    const read = (row) => {
      const cell = row.querySelector(':scope > .fabricate-data-table-cell');
      const style = getComputedStyle(cell);
      return {
        left: cell.getBoundingClientRect().left - scroller.getBoundingClientRect().left,
        position: style.position,
        ground: style.backgroundColor,
        wash: getComputedStyle(cell, '::after').backgroundColor,
        bar: getComputedStyle(cell, '::before').width,
      };
    };
    const [selected, other] = ['.is-selected', ':not(.is-selected)'].map((state) =>
      read(host.querySelector(`tbody > tr.fabricate-data-table-row${state}`))
    );
    return { scrollable: scroller.scrollWidth > scroller.clientWidth, selected, other };
  }, place);

describe('a selected DataTable row beside a sticky first cell, rendered', () => {
  it('scrolls sideways', async () => {
    assert.ok((await scrolled('pinned')).scrollable);
  });

  it('keeps the selected row’s first cell pinned as the other row’s is', async () => {
    const { selected, other } = await scrolled('pinned');
    assert.equal(other.position, 'sticky');
    assert.equal(selected.position, 'sticky', 'the selected cell stays sticky');
    assert.ok(Math.abs(selected.left - other.left) < 1, `${selected.left} against ${other.left}`);
  });

  it('draws the highlight over an opaque ground on the pinned cell, and the accent bar', async () => {
    const { selected, other } = await scrolled('pinned');
    assert.ok(/^rgb\(/u.test(selected.ground), `an opaque ground, not ${selected.ground}`);
    assert.notEqual(selected.ground, other.ground, 'the companion’s own ground does not win');
    assert.notEqual(selected.wash, 'rgba(0, 0, 0, 0)', 'the active wash is drawn over it');
    assert.equal(selected.bar, '3px', 'the accent bar');
  });

  it('draws an unpinned table as before: relative first cell, wash and bar', async () => {
    const { selected } = await scrolled('plain');
    assert.equal(selected.position, 'relative');
    assert.equal(selected.bar, '3px');
  });
});
