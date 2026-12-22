/**
 * The published `DataTable`'s identity cell and the layout it leans on, measured in Chromium on the
 * markup the seam draws: a long name cutting before its column falls below its floor, art that
 * cannot draw falling back, the row-header button's focus ring enclosing the tile, the second line's
 * ink on every row ground, the first column never hidden, a table with a rung in a flex row, and the
 * sideways scroll cue, drawn only while content is hidden past an edge and over every row ground.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { dataTablePage, drawnDataTables } from '../helpers/publishedDataTablePage.js';

const LONG = 'Wren Ashdown of the Ashfall Company, Keeper of the Herb Garden';
const LONG_SUB = 'Ashfall Company, on the long road home to Brindle';
const OTHERS = Object.freeze([
  { key: 'underway', label: 'Underway', cell: 'figure' },
  { key: 'awaiting', label: 'Awaiting action' },
  { key: 'last', label: 'Last seen' },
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
      { key: 'last', label: 'Last seen', hideBelow: 640 },
      { key: 'who', label: 'Character', cell: 'identity', hideBelow: 900 },
      { key: 'awaiting', label: 'Awaiting action' },
    ],
    rows: [row('wren', { label: 'Wren' })],
    rowKey: 'id',
    heading: 'Tracking',
  },
  // A table with a rung, for the flex row and the block.
  rung: table({}, [row('wren', { label: 'Wren' })], {
    columns: [
      { key: 'who', label: 'Character', cell: 'identity', rowHeader: true },
      { key: 'last', label: 'Last seen', hideBelow: 480 },
    ],
  }),
};

const SPOTS = [
  ...['plain', 'width', 'floor', 'floorButton'].flatMap((key) =>
    [1200, 420, 300].map((width) => [key, width])
  ),
  ['art', 900],
  ['grounds', 900],
  ['grounds', 300],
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
    `<div data-spot="block" style="width:900px">${drawn.rung}</div>`,
    `<div data-spot="shrink" style="display:flex;width:900px"><div style="flex:0 1 auto">${drawn.grounds}</div></div>`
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
    it(`cuts with an ellipsis, keeping its full text as title, rather than widen a ${key} column`, async () => {
      for (const width of [420, 300]) {
        const at = await longAt(`${key}-${width}`);
        assert.ok(at.shown < at.full, `${width}: the label is cut`);
        assert.equal(at.title, LONG);
        assert.equal(at.scrolls, false, `${width}: the name does not push the table wider`);
      }
    });
  }

  for (const key of ['floor', 'floorButton']) {
    it(`holds a ${key} column at its floor, cutting the name, and scrolls the table below it`, async () => {
      for (const width of [420, 300]) {
        const at = await longAt(`${key}-${width}`);
        assert.ok(Math.abs(at.column - 192) < 0.5, `${width}: the column is ${at.column}px`);
        assert.ok(at.shown < at.full && at.shown > 100, `${width}: the label shows ${at.shown}px`);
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

describe('the sideways scroll cue, rendered', () => {
  /** Each edge cue's opacity in the spot's scroll box, scrolled to `to` ('start', 'middle' or 'end'). */
  const cuesAt = (spot, to) =>
    tab.evaluate(
      async ([at, place]) => {
        const scroll = document.querySelector(`[data-spot="${at}"] .fabricate-data-table-scroll`);
        const range = scroll.scrollWidth - scroll.clientWidth;
        scroll.scrollLeft = { start: 0, middle: range / 2, end: range }[place];
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const opacity = (pseudo) => Number(getComputedStyle(scroll, pseudo).opacity);
        return { range, before: opacity('::before'), after: opacity('::after') };
      },
      [spot, to]
    );

  it('shades only the edge content is hidden past, at the start, the middle and the end', async () => {
    assert.deepEqual(await cuesAt('floor-300', 'start'), { range: 112, before: 0, after: 1 });
    assert.deepEqual(await cuesAt('floor-300', 'middle'), { range: 112, before: 1, after: 1 });
    assert.deepEqual(await cuesAt('floor-300', 'end'), { range: 112, before: 1, after: 0 });
    await cuesAt('floor-300', 'start');
  });

  it('draws no cue on a table that fits', async () => {
    assert.deepEqual(await cuesAt('floor-1200', 'start'), { range: 0, before: 0, after: 0 });
  });

  it('starts the cue only where the engine can drive it, or its last keyframe would never leave', async () => {
    const parents = await tab.evaluate(() => {
      const found = [];
      const walk = (rules) => {
        for (const rule of rules) {
          if (rule.style?.animationTimeline.startsWith('scroll')) {
            const parent = rule.parentRule;
            found.push(parent instanceof CSSSupportsRule ? parent.conditionText : 'unguarded');
          }
          if (rule.cssRules) walk(rule.cssRules);
        }
      };
      for (const sheet of document.styleSheets) walk(sheet.cssRules);
      return [...new Set(found)];
    });
    assert.deepEqual(parents, ['(animation-timeline: scroll())']);
  });

  /**
   * The spot's scroll box photographed, with the cue as shipped or with its rules taken away. No
   * element takes the pointer meanwhile, and the pointer the hover check left on a row is moved,
   * so a hover ground Chromium re-applies on its own timer never differs between the two shots.
   * The shot stops 12px short of the box's top and bottom, inside the frame's 11px radius, whose
   * corners Chromium anti-aliases a few levels apart from one composite to the next; both side
   * edges, where a cue would draw, are photographed down every row.
   */
  async function shot(spot, cue) {
    const still = await tab.addStyleTag({ content: '* { pointer-events: none !important; }' });
    await tab.mouse.move(0, 0);
    const off = cue
      ? null
      : await tab.addStyleTag({
          content: `.fabricate-data-table .fabricate-data-table-scroll { display: block !important; }
            .fabricate-data-table .fabricate-data-table-scroll::before,
            .fabricate-data-table .fabricate-data-table-scroll::after { display: none !important; }`,
        });
    const box = tab.locator(`[data-spot="${spot}"] .fabricate-data-table-scroll`);
    await box.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await box.boundingBox();
    const image = await tab.screenshot({ clip: { x, y: y + 12, width, height: height - 24 } });
    await off?.evaluate((node) => node.remove());
    await still.evaluate((node) => node.remove());
    return image;
  }

  it('leaves a table that fits pixel for pixel as it was', async () => {
    for (const spot of ['floor-1200', 'grounds-900', 'plain-420', 'first-300', 'shrink']) {
      assert.ok((await shot(spot, true)).equals(await shot(spot, false)), spot);
    }
  });

  it('draws over a selected or toned row, which never covers it', async () => {
    assert.equal((await cuesAt('grounds-300', 'start')).after, 1, 'the table scrolls');
    for (const index of [1, 2, 3]) {
      const clip = await tab.evaluate((at) => {
        const scroll = document.querySelector(
          '[data-spot="grounds-300"] .fabricate-data-table-scroll'
        );
        const box = scroll.querySelectorAll(':scope tbody tr')[at].getBoundingClientRect();
        const edge = scroll.getBoundingClientRect().right;
        return { x: edge - 12, y: box.top + 2, width: 12, height: box.height - 4 };
      }, index);
      const cued = await tab.screenshot({ clip });
      const off = await tab.addStyleTag({
        content:
          '.fabricate-data-table .fabricate-data-table-scroll::after { display: none !important; }',
      });
      const bare = await tab.screenshot({ clip });
      await off.evaluate((node) => node.remove());
      assert.ok(!cued.equals(bare), `row ${index}: the row's ground covers the cue`);
    }
    const edge = await tab.evaluate(() => {
      const scroll = document.querySelector(
        '[data-spot="grounds-300"] .fabricate-data-table-scroll'
      );
      const style = getComputedStyle(scroll, '::after');
      return { zIndex: style.zIndex, position: style.position };
    });
    assert.deepEqual(edge, { zIndex: '1', position: 'sticky' });
  });
});
