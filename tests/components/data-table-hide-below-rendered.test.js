/**
 * The published `DataTable`'s `hideBelow` rungs, `minWidth` floor and identity cell, measured in
 * Chromium on the markup the seam draws, under the module sheet and the components' own styles: the
 * same table held at each rung's width and one pixel under it, which columns its header and cells
 * draw, that each drawn cell stays under its own header, what the accessibility tree reads, that the
 * row header is never hidden; a progress column held at its floor at 800 and 480px, the table
 * scrolling instead, a hidden column adding no floor, and a bar's figure kept in its cell; and the
 * identity cell's 28px tile, label weight and muted sub.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium, firefox } from 'playwright';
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
  tmpPrefix: 'fabricate-data-table-hide-below-rendered-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

const RUNGS = Object.freeze([480, 640, 900, 1024]);
/** Each column's own width, so a hidden column's `col` left behind would shift a later one's. */
const WIDTH_OF = Object.freeze({ r480: 70, r640: 80, r900: 100, r1024: 110, note: 120 });
/** The row header states a rung it must ignore; each later column hides at its own rung. */
const COLUMNS = Object.freeze([
  { key: 'who', label: 'Character', cell: 'identity', rowHeader: true, hideBelow: 480 },
  ...RUNGS.map((rung) => ({
    key: `r${rung}`,
    label: `Below ${rung}`,
    hideBelow: rung,
    width: `${WIDTH_OF[`r${rung}`]}px`,
  })),
  { key: 'note', label: 'Note', width: `${WIDTH_OF.note}px` },
]);
const cellsOf = (id) => Object.fromEntries(RUNGS.map((rung) => [`r${rung}`, `${id} ${rung}`]));
const ROWS = Object.freeze([
  {
    id: 'wren',
    who: { label: 'Wren Ashdown', sub: 'Ashfall Company', icon: 'fas fa-leaf' },
    ...cellsOf('wren'),
    note: 'Wren note',
  },
  { id: 'idrin', who: { label: 'Idrin' }, ...cellsOf('idrin'), note: 'Idrin note' },
]);
/** The wrapper's width is the host's less the frame's two 1px borders. */
const FRAME = 2;
const WIDTHS = Object.freeze([
  1200,
  ...RUNGS.flatMap((rung) => [rung + FRAME, rung + FRAME - 1]),
  300,
]);

/** A Tracking table whose progress column holds a group-tagged bar, as the premium board draws it. */
const PROGRESS_FLOOR = '15rem';
/** The Note column sits mid-table, so a floor it left behind would push the later columns along. */
const trackingColumns = ({ floor = true, note = true } = {}) => [
  { key: 'who', label: 'Character', cell: 'identity', rowHeader: true },
  { key: 'underway', label: 'Underway', cell: 'figure' },
  ...(note ? [{ key: 'note', label: 'Note', hideBelow: 640, minWidth: '20rem' }] : []),
  { key: 'awaiting', label: 'Awaiting action' },
  {
    key: 'work',
    label: 'Progress',
    cell: 'progress',
    width: PROGRESS_FLOOR,
    ...(floor && { minWidth: PROGRESS_FLOOR }),
  },
];
const TRACKING_ROWS = Object.freeze([
  {
    id: 'wren',
    who: { label: 'Wren Ashdown', sub: 'Ashfall Company' },
    underway: '3',
    awaiting: 'Choose a reward for the caravan',
    work: {
      bars: [
        { label: 'Tend the Herb Garden', value: 0.25, tone: 'accent' },
        {
          label: 'Forge blades for the guild caravan',
          value: 1,
          tone: 'info',
          tag: { label: 'Group', title: 'Group activity', tone: 'info' },
        },
      ],
    },
    note: 'Wren note',
  },
]);
/** Each Tracking table by its key: with the floor, without it, and with the floor and no Note. */
const TRACKING = Object.freeze({
  floor: trackingColumns(),
  loose: trackingColumns({ floor: false }),
  bare: trackingColumns({ note: false }),
});
const TRACKING_WIDTHS = Object.freeze([800, 480, 300]);

let browser;
let tab;
/** The whole page, so a second engine can draw the same tables. */
let page = '';

function tableCss() {
  const path = resolve(repoRoot, 'src/ui/svelte/components/DataTable.svelte');
  // ratchet-exempt(source-pin): the table's compiled style block is this page's stylesheet, read as Svelte would inject it
  return compile(readFileSync(path, 'utf8'), { filename: path, css: 'external' }).css.code;
}

/** The markup the seam draws for one table's `props`. */
async function drawnMarkup(ui, shells, props) {
  const target = fabricateTarget(shells);
  const handle = ui.mount('DataTable', { target, props });
  await settle();
  const markup = target.innerHTML;
  handle.destroy();
  return markup;
}

before(async () => {
  const shells = [];
  let markup;
  const tracking = {};
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report() {} });
    markup = await drawnMarkup(ui, shells, {
      columns: COLUMNS,
      rows: ROWS,
      rowKey: 'id',
      heading: 'Tracking',
      onSelectRow: () => {},
      selectedKey: 'idrin',
    });
    for (const [key, columns] of Object.entries(TRACKING)) {
      tracking[key] = await drawnMarkup(ui, shells, {
        columns,
        rows: TRACKING_ROWS,
        rowKey: 'id',
        heading: 'Tracking',
      });
    }
  } finally {
    for (const shell of shells) shell.remove();
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  const head = renderedPageHead([
    'Avatar',
    'Chip',
    'ChipFrame',
    'DataTableIdentity',
    'DataTableProgress',
    'EmptyState',
    'FillBar',
    'Medallion',
  ]).replace('</head>', `<style>${tableCss()}</style></head>`);
  const hosts = [
    ...WIDTHS.map((width) => `<div data-width="${width}" style="width:${width}px">${markup}</div>`),
    ...Object.entries(tracking).flatMap(([key, html]) =>
      TRACKING_WIDTHS.map(
        (width) => `<div data-tracking="${key}-${width}" style="width:${width}px">${html}</div>`
      )
    ),
  ].join('');
  page = `${head}<body class="game"><div class="fabricate fabricate-app">${hosts}</div></body></html>`;
  await tab.setContent(page, { waitUntil: 'load' });
});

after(async () => {
  await browser?.close();
});

/** The wrapper's width, and each column's header and body cells as drawn or not, with their edges. */
const columnsAt = (width) =>
  tab.evaluate((at) => {
    const host = document.querySelector(`[data-width="${at}"]`);
    const drawn = (node) => getComputedStyle(node).display !== 'none';
    const edges = (node) => {
      const { left, right } = node.getBoundingClientRect();
      return { left, right, drawn: drawn(node) };
    };
    return {
      wrapper: host.querySelector('.fabricate-data-table-scroll').getBoundingClientRect().width,
      heads: [...host.querySelectorAll(':scope thead th')].map(edges),
      rows: [...host.querySelectorAll(':scope tbody > tr')].map((tr) =>
        [...tr.children].map(edges)
      ),
    };
  }, width);

describe('a DataTable column’s hideBelow, rendered', () => {
  for (const width of WIDTHS) {
    it(`draws each column at a ${width}px frame by its rung, and never hides the row header`, async () => {
      const { wrapper, heads, rows } = await columnsAt(width);
      assert.equal(wrapper, width - FRAME);
      const expected = [true, ...RUNGS.map((rung) => wrapper >= rung), true];
      assert.deepEqual(
        heads.map(({ drawn }) => drawn),
        expected
      );
      for (const cells of rows) {
        assert.deepEqual(
          cells.map(({ drawn }) => drawn),
          expected
        );
      }
    });
  }

  it('keeps every drawn cell under its own header, at its own width, when columns are hidden', async () => {
    for (const width of WIDTHS) {
      if (width <= 400) continue;
      const { heads } = await columnsAt(width);
      for (const [index, column] of COLUMNS.entries()) {
        if (!heads[index].drawn || !WIDTH_OF[column.key]) continue;
        const drawnWidth = heads[index].right - heads[index].left;
        assert.ok(Math.abs(drawnWidth - WIDTH_OF[column.key]) < 1, `${width}: ${column.key}`);
      }
    }
    for (const width of WIDTHS) {
      const { heads, rows } = await columnsAt(width);
      for (const cells of rows) {
        for (const [index, cell] of cells.entries()) {
          if (!cell.drawn) continue;
          assert.ok(Math.abs(cell.left - heads[index].left) < 0.5, `${width}: column ${index}`);
          assert.ok(Math.abs(cell.right - heads[index].right) < 0.5, `${width}: column ${index}`);
        }
      }
    }
  });

  it('drops a hidden column’s header and cells from the accessibility tree together', async () => {
    for (const width of [RUNGS[1] + FRAME - 1, 300]) {
      const tree = await tab.locator(`[data-width="${width}"] table`).ariaSnapshot();
      const wrapper = width - FRAME;
      for (const rung of RUNGS) {
        const shown = wrapper >= rung;
        for (const name of [`Below ${rung}`, `wren ${rung}`, `idrin ${rung}`]) {
          assert.equal(tree.includes(name), shown, `${width}: ${name}`);
        }
      }
      for (const name of ['Character', 'Note', 'Wren note', 'Idrin note']) {
        assert.ok(tree.includes(name), `${width}: ${name}`);
      }
    }
  });
});

describe('the DataTable identity cell, rendered', () => {
  const identityAt = (width) =>
    tab.evaluate((at) => {
      const host = document.querySelector(`[data-width="${at}"]`);
      return [...host.querySelectorAll('[data-data-table-identity]')].map((node) => {
        const tile = node.querySelector('.fab-avatar, .fab-medallion');
        const label = node.querySelector('.fabricate-data-table-identity-label');
        const sub = node.querySelector('.fabricate-data-table-identity-sub');
        const button = node.closest('button');
        const probe = (token) => {
          const span = document.createElement('span');
          span.style.color = `var(${token})`;
          node.append(span);
          const colour = getComputedStyle(span).color;
          span.remove();
          return colour;
        };
        const box = (element) => element.getBoundingClientRect().toJSON();
        return {
          tile: box(tile),
          label: { ...box(label), weight: getComputedStyle(label).fontWeight },
          labelColour: getComputedStyle(label).color,
          sub: sub ? { ...box(sub), colour: getComputedStyle(sub).color } : null,
          text: probe('--fab-text'),
          muted: probe('--fab-text-muted'),
          inButton: button ? button.contains(node) : false,
          button: button ? box(button) : null,
          cell: box(node.closest('th')),
        };
      });
    }, width);

  it('draws a 28px tile, then the label at weight 600 in the text ink over a muted sub', async () => {
    const [wren, idrin] = await identityAt(1200);
    for (const cell of [wren, idrin]) {
      assert.equal(cell.tile.width, 28);
      assert.equal(cell.tile.height, 28);
      assert.equal(cell.label.weight, '600');
      assert.equal(cell.labelColour, cell.text);
      assert.ok(cell.label.left >= cell.tile.right, 'the label follows the tile');
    }
    assert.equal(wren.sub.colour, wren.muted);
    assert.ok(wren.sub.top >= wren.label.bottom - 0.5, 'the sub is its own line');
    assert.equal(idrin.sub, null);
  });

  it('draws the identity inside the row header’s selection button, inside its cell', async () => {
    for (const width of [1200, 300]) {
      for (const cell of await identityAt(width)) {
        assert.ok(cell.inButton, 'the identity is the button’s content');
        assert.ok(
          cell.button.right <= cell.cell.right + 0.5,
          `${width}: the button stays in its cell`
        );
        assert.ok(cell.tile.right <= cell.cell.right, `${width}: the tile stays in its cell`);
      }
    }
  });
});

describe('a DataTable column’s minWidth, rendered', () => {
  /** One Tracking table's frame, scroll box, progress header and each bar's figure and cell. */
  const trackingAt = (key, width) =>
    tab.evaluate((at) => {
      const host = document.querySelector(`[data-tracking="${at}"]`);
      const scroll = host.querySelector('.fabricate-data-table-scroll');
      const heads = [...host.querySelectorAll(':scope thead th')];
      const cols = [...host.querySelectorAll(':scope col')];
      const progress = heads.find((th) => th.textContent.trim() === 'Progress');
      const cell = host.querySelector('[data-data-table-progress]').closest('td');
      const box = (element) => element.getBoundingClientRect().toJSON();
      return {
        scroll: { client: scroll.clientWidth, content: scroll.scrollWidth },
        table: box(host.querySelector('table')).width,
        progress: {
          ...box(progress),
          floor: Number.parseFloat(getComputedStyle(cols[heads.indexOf(progress)]).minWidth) || 0,
          cellFloor: Number.parseFloat(getComputedStyle(cell).minWidth) || 0,
          sizing: getComputedStyle(cell).boxSizing,
          headFloor: Number.parseFloat(getComputedStyle(progress).minWidth) || 0,
          headSizing: getComputedStyle(progress).boxSizing,
        },
        cell: box(cell),
        figures: [...cell.querySelectorAll('.fabricate-data-table-progress-figure')].map(box),
        tags: [...cell.querySelectorAll('[data-data-table-progress-tag]')].map(box),
      };
    }, `${key}-${width}`);

  for (const width of [800, 480, 300]) {
    it(`holds a progress column at its floor in a ${width}px frame, scrolling the table instead`, async () => {
      const floored = await trackingAt('floor', width);
      assert.equal(floored.progress.floor, 240, 'the floor is the column’s 15rem minWidth');
      assert.equal(floored.progress.cellFloor, 240, 'and each of its cells’ own');
      assert.equal(floored.progress.sizing, 'border-box', 'padding included');
      assert.equal(floored.progress.headFloor, 240, 'and its header’s');
      assert.equal(floored.progress.headSizing, 'border-box', 'its header’s padding included');
      if (width === 300) {
        assert.ok(
          Math.abs(floored.progress.width - 240) < 0.5,
          `a scrolled table gives the column its floor, padding inside it: ${floored.progress.width}`
        );
      }
      assert.ok(
        floored.progress.width >= floored.progress.floor - 0.5,
        `${width}: the column is ${floored.progress.width}px of its ${floored.progress.floor}px floor`
      );
      assert.equal(
        floored.scroll.content > floored.scroll.client,
        width === 300,
        `${width}: the table scrolls in its box only under its floors`
      );
    });
  }

  it('lets the same column, unfloored, be crushed below its preferred width at 300px', async () => {
    const loose = await trackingAt('loose', 300);
    assert.ok(loose.progress.width < 240, `${loose.progress.width}px`);
  });

  for (const width of [480, 300]) {
    it(`adds no floor for the column hidden in a ${width}px frame`, async () => {
      const floored = await trackingAt('floor', width);
      const bare = await trackingAt('bare', width);
      assert.ok(Math.abs(floored.table - bare.table) < 0.5, `${width}: the hidden Note adds width`);
    });
  }

  it('keeps every bar’s figure and tag inside its cell at any width, floored or not', async () => {
    for (const key of ['floor', 'loose']) {
      for (const width of TRACKING_WIDTHS) {
        const { cell, figures, tags } = await trackingAt(key, width);
        assert.equal(figures.length, 2);
        for (const figure of figures) {
          assert.ok(figure.right <= cell.right + 0.5, `${key} ${width}: a figure leaves its cell`);
          assert.ok(figure.left >= cell.left - 0.5, `${key} ${width}: a figure leaves its cell`);
        }
        for (const tag of tags) {
          assert.ok(tag.right <= cell.right + 0.5, `${key} ${width}: the tag leaves its cell`);
        }
      }
    }
  });

  it('gives a column with no minWidth no floor, as before', async () => {
    assert.equal((await trackingAt('loose', 480)).progress.floor, 0);
  });
});

/** Whether this machine's Playwright has its Firefox, which CI does not install. */
const FIREFOX = existsSync(firefox.executablePath());

describe('a DataTable column’s minWidth, rendered in Firefox', () => {
  it(
    'holds the floor and adds none for a hidden column, as Chromium does',
    { skip: FIREFOX ? false : 'this Playwright has no Firefox' },
    async () => {
      const engine = await firefox.launch();
      try {
        const sheet = await engine.newPage({ viewport: { width: 1300, height: 900 } });
        await sheet.setContent(page, { waitUntil: 'load' });
        const measure = (at) =>
          sheet.evaluate((spot) => {
            const host = document.querySelector(`[data-tracking="${spot}"]`);
            const heads = [...host.querySelectorAll(':scope thead th')];
            const progress = heads.find((th) => th.textContent.trim() === 'Progress');
            return {
              column: progress.getBoundingClientRect().width,
              table: host.querySelector('table').getBoundingClientRect().width,
            };
          }, at);
        for (const width of [800, 480, 300]) {
          const floored = await measure(`floor-${width}`);
          assert.ok(floored.column > 239.5, `${width}: ${floored.column}`);
        }
        const atFloor = await measure('floor-300');
        assert.ok(
          Math.abs(atFloor.column - 240) < 0.5,
          `the floor is the whole column, padding included: ${atFloor.column}`
        );
        const loose = await measure('loose-300');
        assert.ok(loose.column < 240, `unfloored, ${loose.column}`);
        for (const width of [480, 300]) {
          const floored = await measure(`floor-${width}`);
          const bare = await measure(`bare-${width}`);
          assert.ok(
            Math.abs(floored.table - bare.table) < 0.5,
            `${width}: the hidden Note adds width`
          );
        }
        const cue = await sheet.evaluate(() => {
          const box = document.querySelector(
            '[data-tracking="floor-800"] .fabricate-data-table-scroll'
          );
          return {
            driven: CSS.supports('animation-timeline', 'scroll()'),
            drawn: ['::before', '::after'].map((edge) => getComputedStyle(box, edge).content),
          };
        });
        if (!cue.driven) assert.deepEqual(cue.drawn, ['none', 'none'], 'no cue it cannot drive');
      } finally {
        await engine.close();
      }
    }
  );
});
