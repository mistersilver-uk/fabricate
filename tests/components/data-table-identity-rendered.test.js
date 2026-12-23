/**
 * The published `DataTable`'s identity cell and the layout it leans on, measured in Chromium on the
 * markup the seam draws: a long name wrapping before its column falls below its floor, art that
 * cannot draw falling back, the row-header button's focus ring enclosing the tile, the second line's
 * ink on every row ground, the first column never hidden, and a table with a rung in a flex
 * row.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { dataTablePage, drawnDataTables } from '../helpers/publishedDataTablePage.js';

const LONG = 'Wren Ashdown of the Ashfall Company, Keeper of the Herb Garden';
const LONG_SUB = 'Ashfall Company, on the long road home to Brindle';
const OTHERS = Object.freeze([
  { key: 'underway', label: 'Now', cell: 'figure' },
  { key: 'awaiting', label: 'Awaits' },
  { key: 'last', label: 'Seen' },
]);
const row = (id, who, extra = {}) => ({
  id,
  who,
  underway: '3',
  awaiting: 'Choose a reward for the caravan',
  last: 'Day 14',
  ...extra,
});
const table = (who, rows, extra = {}) => ({
  columns: [
    { key: 'who', label: 'Character', cell: 'identity', rowHeader: true, ...who },
    ...OTHERS,
  ],
  rows,
  rowKey: 'id',
  heading: 'Tracking',
  ...extra,
});

const FLOOR = '12rem';
const LONG_ROWS = [row('wren', { label: LONG, sub: LONG_SUB })];
const TABLES = {
  // A 60-character name, with no width, a preferred width, and a floor, each as a button too.
  plain: table({}, LONG_ROWS),
  width: table({ width: FLOOR }, LONG_ROWS),
  floor: table({ width: FLOOR, minWidth: FLOOR }, LONG_ROWS),
  floorButton: table({ width: FLOOR, minWidth: FLOOR }, LONG_ROWS, { onSelectRow() {} }),
  // Art that cannot draw: a missing image, a video, and a record's missing image over its glyph.
  art: table({}, [
    row('missing', { label: 'Wren Ashdown', art: 'icons/fabricate-missing-portrait.webp' }),
    row('video', { label: 'Idrin Vale', art: 'actors/idrin.webm' }),
    row('record', { label: 'Forge', icon: 'fas fa-hammer', art: 'icons/fabricate-missing.webp' }),
  ]),
  // Every row ground: plain, selected, info- and danger-toned; a hover is pointed at below.
  grounds: table(
    { minWidth: FLOOR },
    [
      row('plain', { label: 'Wren', sub: 'Ashfall Company' }),
      row('selected', { label: 'Idrin', sub: 'No party' }),
      row('info', { label: 'Quill', sub: 'Ashfall Company' }, { tone: 'info' }),
      row('danger', { label: 'Orrin', sub: 'Lost on the road' }, { tone: 'danger' }),
    ],
    { selectedKey: 'selected', onSelectRow() {} }
  ),
  // A first column that is no row header, stating a rung it must ignore.
  first: {
    columns: [
      { key: 'last', label: 'Seen', hideBelow: 640 },
      { key: 'who', label: 'Character', cell: 'identity', hideBelow: 900 },
      { key: 'awaiting', label: 'Awaits' },
    ],
    rows: [row('wren', { label: 'Wren' })],
    rowKey: 'id',
    heading: 'Tracking',
  },
  // A table with a rung, for the flex row and the block.
  rung: table({}, [row('wren', { label: 'Wren' })], {
    columns: [
      { key: 'who', label: 'Character', cell: 'identity', rowHeader: true },
      { key: 'last', label: 'Seen', hideBelow: 480 },
    ],
  }),
};

const SPOTS = [
  ...['plain', 'width', 'floor', 'floorButton'].flatMap((key) =>
    [1200, 480, 420, 300].map((width) => [key, width])
  ),
  ['art', 900],
  ['grounds', 900],
  ['first', 300],
];

let browser;
let tab;

before(async () => {
  const drawn = await drawnDataTables(TABLES, 'fabricate-data-table-identity-rendered-');
  const hosts = SPOTS.map(
    ([key, width]) =>
      `<div data-spot="${key}-${width}" style="width:${width}px">${drawn[key]}</div>`
  );
  hosts.push(
    `<div data-spot="flex" style="display:flex;width:900px"><div style="flex:none;width:200px"></div>${drawn.rung}</div>`,
    `<div data-spot="block" style="width:900px">${drawn.rung}</div>`
  );
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  await tab.setContent(dataTablePage(hosts.join('')), { waitUntil: 'load' });
  // The missing images' `error` arrives after the page's own load.
  await tab.waitForFunction(() =>
    [...document.querySelectorAll('[data-spot="art-900"] img')].every((img) => img.complete)
  );
});

after(async () => {
  await browser?.close();
});

/** The spot's row-header cell, its identity's label and the scroll box, as drawn. */
const longAt = (spot) =>
  tab.evaluate((at) => {
    const host = document.querySelector(`[data-spot="${at}"]`);
    const label = host.querySelector('.fabricate-data-table-identity-label');
    const scroll = host.querySelector('.fabricate-data-table-scroll');
    return {
      column: host.querySelector(':scope tbody th').getBoundingClientRect().width,
      shown: label.clientWidth,
      full: label.scrollWidth,
      height: label.getBoundingClientRect().height,
      title: label.title,
      scrolls: scroll.scrollWidth > scroll.clientWidth,
    };
  }, spot);

describe('a long identity name, rendered', () => {
  it('draws in full where the table has the room', async () => {
    const wide = await longAt('plain-1200');
    assert.equal(wide.shown, wide.full, 'nothing is cut at 1200px');
  });

  for (const key of ['plain', 'width']) {
    it(`wraps onto more lines, cutting nothing, rather than widen a ${key} column`, async () => {
      const one = (await longAt('plain-1200')).height;
      for (const width of [480, 420, 300]) {
        const at = await longAt(`${key}-${width}`);
        assert.ok(width > 300 || at.height > one * 1.5, `${width}: the label wraps`);
        assert.ok(at.full <= at.shown, `${width}: nothing of the label is cut`);
        assert.equal(at.title, LONG);
        assert.equal(at.scrolls, false, `${width}: the name does not push the table wider`);
      }
    });
  }

  for (const key of ['floor', 'floorButton']) {
    it(`holds a ${key} column at its floor, wrapping the name, and scrolls the table below it`, async () => {
      const one = (await longAt('plain-1200')).height;
      for (const width of [480, 420, 300]) {
        const at = await longAt(`${key}-${width}`);
        assert.ok(Math.abs(at.column - 192) < 0.5, `${width}: the column is ${at.column}px`);
        assert.ok(width > 300 || at.height > one * 1.5, `${width}: the label wraps`);
        assert.ok(at.full <= at.shown && at.shown > 100, `${width}: all ${at.shown}px show`);
        assert.equal(
          at.scrolls,
          width === 300,
          `${width}: the table scrolls only under its floors`
        );
      }
    });
  }
});

describe('identity art that cannot draw, rendered', () => {
  // The page is the seam's static markup, so a missing image's `error` has no listener here: the
  // mounted suite proves that fallback, and the View Lab case draws it live.
  it('draws the initials for a video, never an image', async () => {
    const tile = await tab.evaluate(() => {
      const node = document.querySelectorAll('[data-spot="art-900"] .fab-avatar')[1];
      return [node.dataset.avatar, Boolean(node.querySelector('img'))];
    });
    assert.deepEqual(tile, ['initials', false]);
  });
});

describe('an identity row header’s focus ring, rendered', () => {
  it('encloses the 28px tile and both lines, inside the cell', async () => {
    const button = tab.locator('[data-spot="floorButton-1200"] [data-data-table-select]');
    await button.focus();
    const boxes = await button.evaluate((node) => ({
      button: node.getBoundingClientRect().toJSON(),
      tile: node.querySelector('.fab-avatar').getBoundingClientRect().toJSON(),
      text: node
        .querySelector('.fabricate-data-table-identity-text')
        .getBoundingClientRect()
        .toJSON(),
      cell: node.closest('th').getBoundingClientRect().toJSON(),
      display: getComputedStyle(node).display,
    }));
    assert.equal(boxes.display, 'inline-flex');
    for (const part of [boxes.tile, boxes.text]) {
      assert.ok(part.top >= boxes.button.top - 0.5 && part.bottom <= boxes.button.bottom + 0.5);
      assert.ok(part.left >= boxes.button.left - 0.5 && part.right <= boxes.button.right + 0.5);
    }
    assert.ok(boxes.button.right <= boxes.cell.right + 0.5, 'the button stays in its cell');
  });
});

describe('an identity’s second line on every row ground, rendered', () => {
  const inks = () =>
    tab.evaluate(() => {
      const host = document.querySelector('[data-spot="grounds-900"]');
      const probe = (token) => {
        const span = document.createElement('span');
        span.style.color = `var(${token})`;
        host.append(span);
        const colour = getComputedStyle(span).color;
        span.remove();
        return colour;
      };
      return {
        rows: Object.fromEntries(
          [...host.querySelectorAll(':scope tbody tr')].map((tr, index) => [
            ['plain', 'selected', 'info', 'danger'][index],
            getComputedStyle(tr.querySelector('.fabricate-data-table-identity-sub')).color,
          ])
        ),
        muted: probe('--fab-text-muted'),
        secondary: probe('--fab-text-secondary'),
      };
    });

  it('inks muted on the table’s own ground and secondary on a selected or toned row', async () => {
    const { rows, muted, secondary } = await inks();
    assert.deepEqual(rows, {
      plain: muted,
      selected: secondary,
      info: secondary,
      danger: secondary,
    });
  });

  it('inks secondary on a hovered row', async () => {
    await tab.hover('[data-spot="grounds-900"] tbody tr:first-child td:last-child');
    const { rows, secondary } = await inks();
    assert.equal(rows.plain, secondary);
    await tab.mouse.move(0, 0);
  });
});

describe('a DataTable’s first column and its box, rendered', () => {
  it('never hides the first column, row header or not, whatever rung it states', async () => {
    const drawn = await tab.evaluate(() =>
      [...document.querySelectorAll('[data-spot="first-300"] thead th')].map(
        (th) => getComputedStyle(th).display !== 'none'
      )
    );
    assert.deepEqual(drawn, [true, false, true]);
  });

  it('takes its share of a flex row, and the whole of a block, with a rung', async () => {
    const widths = await tab.evaluate(() =>
      ['flex', 'block'].map(
        (spot) =>
          document
            .querySelector(`[data-spot="${spot}"] .fabricate-data-table`)
            .getBoundingClientRect().width
      )
    );
    assert.deepEqual(widths, [700, 900]);
  });
});
