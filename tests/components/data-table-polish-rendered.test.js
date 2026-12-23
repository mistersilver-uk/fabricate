/**
 * The published `DataTable`'s caption, text cell and empty message, measured in Chromium on the
 * markup the seam draws, at 900px and 480px: the caption stays in view while the table scrolls
 * sideways, a column's `muted` inks its text cell and a text value's `sub` draws a second line, and
 * a filled table's empty message fills the table; and a selected row's highlight over a sticky
 * first cell, in colour and in forced colours.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { dataTablePage, drawnDataTables } from '../helpers/publishedDataTablePage.js';

const WATCH = resolve(import.meta.dirname, '../../src/ui/svelte/actions/watchOverflow.js');
const WIDE = ['a', 'b', 'c', 'd'].map((key) => ({ key, label: `Wide ${key}`, width: '220px' }));
const ROWS = ['wren', 'idrin'].map((id) => ({
  id,
  name: { text: id, sub: `${id} of the Ashfall Company` },
  a: 'one',
  b: 'two',
  c: 'three',
  d: 'four',
}));
const base = {
  rows: ROWS,
  rowKey: 'id',
  heading: 'Tracking',
  count: 2,
};
const NAME = { key: 'name', label: 'Character', rowHeader: true };

const TABLES = {
  scrolling: { ...base, columns: [NAME, ...WIDE] },
  short: { ...base, columns: [NAME, { key: 'a', label: 'A' }] },
  muted: {
    ...base,
    columns: [{ ...NAME, muted: true }, { key: 'a', label: 'A', muted: true }, WIDE[1]],
  },
  plain: { ...base, columns: [NAME, { key: 'a', label: 'A' }] },
  selected: {
    ...base,
    columns: [NAME, { key: 'a', label: 'A', muted: true }],
    selectedKey: 'wren',
    onSelectRow() {},
  },
  falsy: {
    ...base,
    columns: [
      { ...NAME, muted: 'true' },
      { key: 'a', label: 'A', muted: 1 },
    ],
  },
  pinned: { ...base, columns: [NAME, ...WIDE], selectedKey: 'wren', onSelectRow() {} },
  emptyFill: {
    ...base,
    rows: [],
    count: 0,
    columns: [NAME, WIDE[0]],
    fill: true,
    empty: { title: 'No character matches', hint: 'Try another word.' },
  },
  emptyPlain: {
    ...base,
    rows: [],
    count: 0,
    columns: [NAME, WIDE[0]],
    empty: { title: 'No character matches' },
  },
};

/** What a companion writes to pin a first column, as a low-specificity rule with an opaque ground. */
const COMPANION_PIN =
  '.pinned .fabricate-data-table-cell:first-child{position:sticky;left:0;background:rgb(1,2,3)}';

let browser;
let tab;
const spots = [];

before(async () => {
  const drawn = await drawnDataTables(TABLES, 'fabricate-data-table-polish-');
  const place = (spot, key, width, style = '') => {
    spots.push(spot);
    return `<div data-spot="${spot}" class="${spot.startsWith('pinned') ? 'pinned' : ''}" style="width:${width}px;margin:8px 0;${style}">${drawn[key]}</div>`;
  };
  const sized = [900, 480].flatMap((width) => [
    place(`scrolling-${width}`, 'scrolling', width),
    place(`short-${width}`, 'short', width),
    place(`pinned-${width}`, 'pinned', width, 'position:relative'),
    place(`empty-${width}`, 'emptyFill', width, 'height:360px'),
  ]);
  const html = [
    ...sized,
    place('resized', 'scrolling', 900),
    place('rtl', 'scrolling', 480, 'direction:rtl'),
    place('destroyed', 'scrolling', 480),
    place('muted', 'muted', 900),
    place('plain', 'plain', 900),
    place('selected', 'selected', 900),
    place('falsy', 'falsy', 900),
    place('empty-plain', 'emptyPlain', 900, 'height:360px'),
  ];
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  const page = dataTablePage(html.join('')).replace(
    '</head>',
    `<style>.fabricate-data-table-table{min-width:1000px}[data-spot^="short"] .fabricate-data-table-table,[data-spot="muted"] .fabricate-data-table-table,[data-spot="plain"] .fabricate-data-table-table,[data-spot="selected"] .fabricate-data-table-table,[data-spot="falsy"] .fabricate-data-table-table,[data-spot^="empty"] .fabricate-data-table-table{min-width:0}${COMPANION_PIN}</style></head>`
  );
  await tab.setContent(page, { waitUntil: 'load' });
  // ratchet-exempt(source-pin): the shipped action runs in the page as written, so it reads real layout
  const source = readFileSync(WATCH, 'utf8');
  await tab.addScriptTag({
    type: 'module',
    content: `${source}\nwindow.fabricatePinCaption = pinCaption;`,
  });
  await tab.waitForFunction(() => typeof globalThis.fabricatePinCaption === 'function');
  await tab.evaluate(() => {
    for (const scroll of document.querySelectorAll('.fabricate-data-table-scroll')) {
      const pin = globalThis.fabricatePinCaption(scroll);
      scroll.addEventListener('probe-destroy', () => pin.destroy(), { once: true });
    }
  });
});

after(async () => {
  await browser?.close();
});

/** Where the caption's heading and its box sit against the scroll box, after scrolling `by` sideways. */
const captionAfter = (spot, by) =>
  tab.evaluate(
    async ([at, left]) => {
      const host = document.querySelector(`[data-spot="${at}"]`);
      const scroller = host.querySelector('.fabricate-data-table-scroll');
      const frames = () =>
        new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      scroller.scrollLeft = left;
      await frames();
      const view = scroller.getBoundingClientRect();
      const heading = host.querySelector('.fabricate-data-table-heading').getBoundingClientRect();
      const caption = host.querySelector('caption').getBoundingClientRect();
      return {
        scrollable: scroller.scrollWidth > scroller.clientWidth,
        moved: scroller.scrollLeft,
        headingLeft: heading.left - view.left,
        headingRight: heading.right - view.left,
        captionRight: caption.right - view.left,
        view: view.width,
      };
    },
    [spot, by]
  );

describe('a DataTable caption beside a sideways scroll, rendered', () => {
  for (const width of [900, 480]) {
    it(`keeps its heading in view at ${width}px`, async () => {
      const before = await captionAfter(`scrolling-${width}`, 0);
      assert.ok(before.scrollable, 'scrolls sideways');
      const after = await captionAfter(`scrolling-${width}`, 250);
      assert.ok(after.moved > 100, `scrolled ${after.moved}px`);
      assert.ok(
        Math.abs(after.headingLeft - before.headingLeft) < 1,
        'the heading holds its place'
      );
      assert.ok(after.captionRight <= after.view + 1, 'the caption is no wider than the view');
    });
  }

  it('follows the box when it narrows while scrolled, with no scroll to say so', async () => {
    await captionAfter('resized', 60);
    await tab.evaluate(() => {
      document.querySelector('[data-spot="resized"]').style.width = '480px';
    });
    const after = await captionAfter('resized', 60);
    assert.equal(after.moved, 60, 'still scrolled');
    assert.ok(after.captionRight <= after.view + 1, `${after.captionRight} in ${after.view}`);
  });

  it('keeps its heading in view in a right-to-left table', async () => {
    const before = await captionAfter('rtl', 0);
    const after = await captionAfter('rtl', -250);
    assert.ok(after.moved < -100, `scrolled ${after.moved}px`);
    const fromStart = ({ view, headingRight }) => view - headingRight;
    assert.ok(Math.abs(fromStart(after) - fromStart(before)) < 1, 'the heading holds its place');
  });

  it('stops following once destroyed', async () => {
    const held = () =>
      tab.evaluate(() =>
        document
          .querySelector('[data-spot="destroyed"] .fabricate-data-table-scroll')
          .style.getPropertyValue('--fab-data-table-view')
      );
    await captionAfter('destroyed', 100);
    const width = await held();
    assert.match(width, /px$/);
    await tab.evaluate(() => {
      const host = document.querySelector('[data-spot="destroyed"]');
      host
        .querySelector('.fabricate-data-table-scroll')
        .dispatchEvent(new CustomEvent('probe-destroy'));
      host.style.width = '400px';
    });
    await captionAfter('destroyed', 160);
    assert.equal(await held(), width, 'neither the resize nor the scroll is read');
  });

  it('writes the view’s width only while the table is scrolled sideways, and drops it at the edge', async () => {
    const view = (spot, left, width = '') =>
      tab.evaluate(
        async ([at, scrollTo, boxWidth]) => {
          const frames = () =>
            new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          const host = document.querySelector(`[data-spot="${at}"]`);
          const scroller = host.querySelector('.fabricate-data-table-scroll');
          if (boxWidth) host.style.width = boxWidth;
          scroller.scrollLeft = scrollTo;
          await frames();
          return scroller.style.getPropertyValue('--fab-data-table-view');
        },
        [spot, left, width ?? '']
      );
    assert.equal(await view('scrolling-480', 0), '', 'untouched while nothing has scrolled');
    assert.equal(
      await view('scrolling-480', 250),
      '478px',
      'the 480px box less the frame’s borders'
    );
    assert.equal(await view('scrolling-480', 0), '', 'dropped at the left edge');
    assert.equal(await view('scrolling-480', 250), '478px');
    assert.equal(await view('scrolling-480', 250, '1600px'), '', 'a box grown to fit the table');
    assert.equal(await view('scrolling-480', 0, '480px'), '');
    assert.equal(await view('short-900', 0), '', 'a table that fits is left as it was');
  });

  it('draws a table that does not scroll as before: its caption the table’s width', async () => {
    const result = await captionAfter('short-900', 0);
    assert.ok(!result.scrollable);
    assert.ok(result.captionRight <= result.view + 1);
  });
});

/** A cell's ink and its lines, in the first row of `spot`. */
const cellOf = (spot, column = 0, row = 0) =>
  tab.evaluate(
    ([at, col, index]) => {
      const host = document.querySelector(`[data-spot="${at}"]`);
      const cell = host.querySelectorAll(':scope tbody tr')[index].children[col];
      const sub = cell.querySelector('.fabricate-data-table-text-sub');
      const words = document.createRange();
      words.selectNodeContents(cell.firstChild);
      const probe = (token) => {
        const node = document.createElement('i');
        node.style.color = `var(${token})`;
        host.append(node);
        const ink = getComputedStyle(node).color;
        node.remove();
        return ink;
      };
      return {
        ink: getComputedStyle(cell).color,
        subInk: sub ? getComputedStyle(sub).color : null,
        subText: sub?.textContent ?? null,
        subBelow: sub
          ? sub.getBoundingClientRect().top >= words.getBoundingClientRect().bottom - 1
          : null,
        muted: probe('--fab-text-muted'),
        secondary: probe('--fab-text-secondary'),
        flagged: cell.classList.contains('is-muted'),
      };
    },
    [spot, column, row]
  );

describe('a DataTable text cell, rendered', () => {
  it('inks a muted column’s text in the muted ink, and any other in the secondary', async () => {
    const muted = await cellOf('muted', 1);
    assert.equal(muted.ink, muted.muted);
    const plain = await cellOf('plain', 1);
    assert.equal(plain.ink, plain.secondary);
    assert.ok(!plain.flagged);
  });

  it('mutes only for the literal true', async () => {
    for (const column of [0, 1]) {
      const result = await cellOf('falsy', column);
      assert.ok(!result.flagged, `column ${column}`);
      assert.equal(result.ink, result.secondary);
    }
  });

  it('draws a value’s sub as a second line in the muted ink, under the words', async () => {
    const cell = await cellOf('plain', 0);
    assert.equal(cell.subText, 'wren of the Ashfall Company');
    assert.ok(cell.subBelow, 'on its own line');
    assert.equal(cell.subInk, cell.muted);
  });

  it('inks the second line in the secondary on a selected row, where the muted ink falls short', async () => {
    const cell = await cellOf('selected', 0);
    assert.equal(cell.subInk, cell.secondary);
    const muted = await cellOf('selected', 1);
    assert.equal(muted.ink, muted.secondary);
  });
});

/** The empty panel's box against its scroll box. */
const emptyBoxes = (spot) =>
  tab.evaluate((at) => {
    const host = document.querySelector(`[data-spot="${at}"]`);
    const scroll = host.querySelector('.fabricate-data-table-scroll').getBoundingClientRect();
    const panel = host.querySelector('.manager-empty').getBoundingClientRect();
    const cell = host.querySelector('.fabricate-data-table-status').getBoundingClientRect();
    return {
      gapBelow: scroll.bottom - panel.bottom,
      gapRight: scroll.right - panel.right,
      height: panel.height,
      cellBottom: scroll.bottom - cell.bottom,
    };
  }, spot);

describe('a filled DataTable’s empty message, rendered', () => {
  for (const width of [900, 480]) {
    it(`fills the table’s room at ${width}px`, async () => {
      const boxes = await emptyBoxes(`empty-${width}`);
      assert.ok(boxes.height > 200, `${boxes.height}px tall`);
      assert.ok(boxes.gapBelow >= 0 && boxes.gapBelow <= 14, `${boxes.gapBelow}px above the foot`);
      assert.ok(boxes.gapRight >= 0 && boxes.gapRight <= 14, `${boxes.gapRight}px from the side`);
    });
  }

  it('leaves a table that does not fill its box with the panel’s own height', async () => {
    const boxes = await emptyBoxes('empty-plain');
    assert.ok(boxes.height < 200, `${boxes.height}px tall`);
  });
});

/** The first cell of the selected and of the other row once `spot` is scrolled `by` sideways. */
const pinnedAfter = (spot, by) =>
  tab.evaluate(
    ([at, left]) => {
      const host = document.querySelector(`[data-spot="${at}"]`);
      const scroller = host.querySelector('.fabricate-data-table-scroll');
      host.scrollIntoView({ block: 'center' });
      scroller.scrollLeft = left;
      const cell = host.querySelector(':scope tbody > tr.is-selected > .fabricate-data-table-cell');
      const box = cell.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return {
        topIsCell: cell.contains(top),
        ground: getComputedStyle(cell).backgroundColor,
        wash: getComputedStyle(cell, '::after').backgroundColor,
        position: getComputedStyle(cell).position,
      };
    },
    [spot, by]
  );

describe('a selected DataTable row’s highlight on a sticky first cell, rendered', () => {
  for (const width of [900, 480]) {
    it(`covers the scrolled cells with its wash at ${width}px`, async () => {
      const result = await pinnedAfter(`pinned-${width}`, 250);
      assert.equal(result.position, 'sticky');
      assert.ok(result.topIsCell, 'the pinned cell is what is drawn at its place');
      assert.notEqual(result.wash, 'rgba(0, 0, 0, 0)');
      assert.notEqual(result.ground, 'rgb(1, 2, 3)', 'the companion’s ground does not win');
    });
  }

  it('stays pinned and opaque in forced colours', async () => {
    await tab.emulateMedia({ forcedColors: 'active' });
    try {
      const result = await pinnedAfter('pinned-480', 250);
      assert.equal(result.position, 'sticky');
      assert.ok(result.topIsCell);
      assert.notEqual(result.ground, 'rgba(0, 0, 0, 0)');
    } finally {
      await tab.emulateMedia({ forcedColors: 'none' });
    }
  });
});
