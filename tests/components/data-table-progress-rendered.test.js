/**
 * The published `DataTable`'s progress cell, measured in Chromium on the markup the seam draws,
 * under the module sheet and the components' own styles: each fill's width as its share of its
 * track, the compact 6px track, a label that gives way before the bar, three bars and a "+N more"
 * line stacked inside the cell, and the same cell held inside a narrow table and inside a CSS grid.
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
  tmpPrefix: 'fabricate-data-table-progress-rendered-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

const TRACK = 6;
const COLUMNS = Object.freeze([
  { key: 'name', label: 'Character', rowHeader: true },
  { key: 'work', label: 'Work', cell: 'progress' },
]);
const bar = (label, value, tone = '') => (tone ? { label, value, tone } : { label, value });
const ROWS = Object.freeze([
  {
    id: 'wren',
    name: 'Wren',
    work: {
      bars: [
        bar('Herb garden', 0.25, 'accent'),
        bar('Forge blades for the guild caravan and its long road north', 0.5),
        {
          ...bar('Map the valley', 1, 'success'),
          tag: { label: 'Group', title: 'Group activity' },
        },
      ],
      more: 2,
    },
  },
  { id: 'idrin', name: 'Idrin', work: { bars: [bar('Rest', 0.8, 'info')] } },
]);
/** The table at full width and narrow, and the same table as the one item of a CSS grid. */
const PLACES = Object.freeze([
  ['table', '720px'],
  ['narrow', '300px'],
  ['grid', '720px'],
]);

/** A cell so narrow that its bar row cannot fit: the label empties first, never the chip. */
const TINY = Object.freeze(['tiny', '160px']);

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
      props: { columns: COLUMNS, rows: ROWS, rowKey: 'id', heading: 'Tracking' },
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
  const head = renderedPageHead([
    'Chip',
    'ChipFrame',
    'DataTableProgress',
    'EmptyState',
    'FillBar',
  ]).replace('</head>', `<style>${tableCss()}</style></head>`);
  const hosts = [...PLACES, TINY]
    .map(([place, width]) =>
      place === 'grid'
        ? `<div data-place="grid" style="display:grid;grid-template-columns:minmax(0,1fr);width:${width}">${markup}</div>`
        : `<div data-place="${place}" style="width:${width}">${markup}</div>`
    )
    .join('');
  await tab.setContent(
    `${head}<body class="game"><div class="fabricate fabricate-app"><div style="padding:16px">${hosts}</div></div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

/** Every bar of `place`'s first row: its track, fill, label and figure boxes, and its cell's. */
const barsIn = (place) =>
  tab.evaluate((at) => {
    const host = document.querySelector(`[data-place="${at}"]`);
    const box = (element) => {
      const { left, right, width, height } = element.getBoundingClientRect();
      return { left, right, width, height };
    };
    const cell = host.querySelector(':scope tbody > tr:first-child td');
    return {
      cell: box(cell),
      inner: box(cell.querySelector('.fabricate-data-table-progress')),
      bars: [
        ...host.querySelectorAll(':scope tbody > tr:first-child [data-data-table-progress-bar]'),
      ].map((node) => {
        const track = node.querySelector('[role="progressbar"]');
        const label = node.querySelector('.fabricate-data-table-progress-label');
        return {
          row: box(node),
          track: box(track),
          fill: box(track.querySelector('.fab-fill-bar-fill')),
          label: box(label),
          labelCut: label.scrollWidth > label.clientWidth,
          figure: box(node.querySelector('.fabricate-data-table-progress-figure')),
          tagBox: node.querySelector('[data-data-table-progress-tag]')
            ? box(node.querySelector('[data-data-table-progress-tag]'))
            : null,
          tagLineWidth: node.querySelector('[id*="-tag-"]')
            ? node.querySelector('[id*="-tag-"]').getBoundingClientRect().width
            : null,
          figureCut: (() => {
            const figure = node.querySelector('.fabricate-data-table-progress-figure');
            return figure.scrollWidth > figure.clientWidth;
          })(),
        };
      }),
      more: box(
        host.querySelector(':scope tbody > tr:first-child [data-data-table-progress-more]')
      ),
    };
  }, place);

describe('the DataTable progress cell, rendered', () => {
  for (const [place] of PLACES) {
    describe(`in the ${place} layout`, () => {
      it('paints each fill at its value’s share of the track', async () => {
        const { bars } = await barsIn(place);
        assert.equal(bars.length, 3);
        const expected = [0.25, 0.5, 1];
        for (const [index, { track, fill }] of bars.entries()) {
          const inner = track.width - 2;
          assert.ok(
            Math.abs(fill.width - inner * expected[index]) < 1,
            `bar ${index}: ${fill.width}px of ${inner}px`
          );
        }
      });

      it('draws the compact 6px track at a width that holds the fill, on a line of its own', async () => {
        const { bars } = await barsIn(place);
        for (const { track, row } of bars) {
          assert.equal(track.height, TRACK);
          assert.ok(track.width >= 60, `the track is ${track.width}px`);
          assert.ok(track.left >= row.left && track.right <= row.right + 0.01);
        }
        const [first, second] = bars;
        assert.ok(second.row.left === first.row.left, 'the bars share a left edge');
      });

      it('keeps every bar inside its cell, and the long label gives way before the bar', async () => {
        const { cell, bars } = await barsIn(place);
        for (const { row, label } of bars) {
          assert.ok(row.right <= cell.right + 0.01, 'the bar stays in the cell');
          assert.ok(label.width > 0);
        }
        assert.equal(bars[1].labelCut, true, 'the long label is cut');
        assert.equal(bars[0].labelCut, false, 'a short label is not');
      });

      it('draws a tag chip before its label, in the bar’s own row, the label cut only in the 300px table', async () => {
        const { bars } = await barsIn(place);
        const tagged = bars[2];
        assert.ok(tagged.tagBox, 'the tagged bar draws its chip');
        assert.equal(bars[0].tagBox, null);
        assert.equal(tagged.tagLineWidth, 0, "the tag's description line draws no box");
        assert.ok(tagged.tagBox.right <= tagged.label.left + 0.01, 'the label follows the chip');
        assert.ok(tagged.tagBox.right <= tagged.track.left + 0.01, 'the chip clears the track');
        if (place === 'narrow') {
          // 300px leaves the label what the track, figure and chip leave it; it keeps its start.
          assert.ok(tagged.label.width >= 48, `the label keeps ${tagged.label.width}px`);
          assert.ok(tagged.tagBox.width >= 40, 'the chip is never squeezed');
        } else {
          assert.equal(tagged.labelCut, false, 'a short label is not cut by its tag');
        }
      });

      it('holds a 100% figure inside its own column, in its mono face', async () => {
        const { bars } = await barsIn(place);
        assert.equal(bars[2].figureCut, false, 'the 100% figure spills past its column');
        assert.ok(
          bars.every(({ figureCut }) => !figureCut),
          'no figure spills'
        );
        assert.ok(bars[2].figure.right <= bars[2].row.right + 0.01);
      });

      it('lines the figures up on one right edge and puts the more line below the last bar', async () => {
        const { bars, more } = await barsIn(place);
        assert.equal(new Set(bars.map(({ figure }) => Math.round(figure.right))).size, 1);
        assert.ok(more.width > 0);
        assert.ok(more.left <= bars[0].row.left + 0.01, 'the more line starts at the bar edge');
      });
    });
  }

  it('never lets a tag chip overlap the track, at any cell width', async () => {
    for (const place of [...PLACES.map(([name]) => name), TINY[0]]) {
      const tagged = (await barsIn(place)).bars[2];
      assert.ok(tagged.tagBox.right <= tagged.track.left + 0.01, `${place}: the chip overlaps`);
      assert.ok(tagged.tagBox.width >= 40, `${place}: the chip is squeezed`);
    }
  });

  it('shrinks the track, never the figure, as the container narrows', async () => {
    const table = await barsIn('table');
    const narrow = await barsIn('narrow');
    assert.ok(narrow.bars[0].track.width < table.bars[0].track.width);
    assert.equal(narrow.bars[0].figure.width, table.bars[0].figure.width);
  });
});
