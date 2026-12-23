/**
 * The published `DataTable` filling its box, measured in Chromium on the markup the seam draws:
 * the frame taking a block's, a flex column's and a grid row's height, few rows leaving it full
 * height with the pager at its foot, many rows scrolling beneath a header that stays at the top on
 * an opaque ground over selected and toned rows while the pager and footer stay at the bottom,
 * the overflow watch reading real layout, the scroll box's inset focus ring, a hidden heading
 * drawing nothing while naming the table, and a text cell's chip on its words' line.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { dataTablePage, drawnDataTables } from '../helpers/publishedDataTablePage.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const WATCH = resolve(repoRoot, 'src/ui/svelte/actions/watchOverflow.js');

const COLUMNS = Object.freeze([
  { key: 'who', label: 'Character', cell: 'identity', rowHeader: true },
  { key: 'underway', label: 'Underway' },
  { key: 'awaiting', label: 'Awaiting action' },
]);
const LIMIT = Object.freeze({ text: 'At limit', tone: 'warning' });
const rowsOf = (length) =>
  Array.from({ length }, (_, index) => ({
    id: `r${index}`,
    who: { label: `Character ${index}`, sub: 'Ashfall Company' },
    underway: index === 1 ? { text: '3', chip: LIMIT } : String(index % 4),
    awaiting: 'Reported done',
    ...(index % 5 === 2 && { tone: index % 10 === 2 ? 'info' : 'danger' }),
  }));
const table = (length, extra = {}) => ({
  columns: COLUMNS,
  rows: rowsOf(length),
  rowKey: 'id',
  heading: 'Characters',
  count: length,
  fill: true,
  perPage: 50,
  pagerPersistent: true,
  ...extra,
});

const TABLES = {
  few: table(3),
  many: table(40, { selectedKey: 'r7', onSelectRow() {} }),
  hidden: table(3, { headingHidden: true }),
  plain: table(3, { fill: false, pagerPersistent: false }),
  emptyHidden: table(0, { headingHidden: true, empty: { title: 'No character matches' } }),
  emptyDrawn: table(0, { empty: { title: 'No character matches' } }),
};

const BOX = 420;
/** Each spot by its key: the table, and the box it is placed in. */
const SPOTS = {
  'few-block': ['few', `height:${BOX}px`],
  'few-flex': ['few', `height:${BOX}px;display:flex;flex-direction:column`],
  'few-grid': ['few', `height:${BOX}px;display:grid;grid-template-rows:60px 1fr`],
  'many-block': ['many', `height:${BOX}px`],
  'many-flex': ['many', `height:${BOX}px;display:flex;flex-direction:column`],
  hidden: ['hidden', `height:${BOX}px`],
  plain: ['plain', `height:${BOX}px`],
  'empty-hidden': ['emptyHidden', `height:${BOX}px`],
  'empty-drawn': ['emptyDrawn', `height:${BOX}px`],
};
/** A grid box's first row and a flex box's first item: a toolbar above the table. */
const TOOLBAR = '<div style="flex:none;height:60px"></div>';

let browser;
let tab;

before(async () => {
  const drawn = await drawnDataTables(TABLES, 'fabricate-data-table-fill-rendered-');
  const hosts = Object.entries(SPOTS).map(([spot, [key, style]]) => {
    const toolbar = /flex|grid/u.test(style) ? TOOLBAR : '';
    return `<div data-spot="${spot}" style="width:900px;margin:8px 0;${style}">${toolbar}${drawn[key]}</div>`;
  });
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  await tab.setContent(dataTablePage(hosts.join('')), { waitUntil: 'load' });
});

after(async () => {
  await browser?.close();
});

/** The spot's box, frame, scroll box, header row, pager and footer edges, as drawn. */
const geometryOf = (spot) =>
  tab.evaluate((at) => {
    const host = document.querySelector(`[data-spot="${at}"]`);
    const rect = (node) => node?.getBoundingClientRect().toJSON() ?? null;
    const scroll = host.querySelector('.fabricate-data-table-scroll');
    return {
      host: rect(host),
      frame: rect(host.querySelector('.fabricate-data-table')),
      scroll: rect(scroll),
      head: rect(host.querySelector(':scope thead th')),
      pager: rect(host.querySelector('.fabricate-pagination')),
      overflows: scroll.scrollHeight > scroll.clientHeight,
      scrollTop: scroll.scrollTop,
      range: scroll.scrollHeight - scroll.clientHeight,
    };
  }, spot);

const scrollTo = (spot, share) =>
  tab.evaluate(
    ([at, part]) => {
      const scroll = document.querySelector(`[data-spot="${at}"] .fabricate-data-table-scroll`);
      scroll.scrollTop = Math.round((scroll.scrollHeight - scroll.clientHeight) * part);
    },
    [spot, share]
  );

describe('a filled DataTable, rendered', () => {
  it('takes the height of a block, and of the room a flex column or grid row leaves it', async () => {
    const block = await geometryOf('few-block');
    assert.equal(block.frame.height, BOX, 'a block of 420px');
    for (const spot of ['few-flex', 'few-grid']) {
      const { frame, host } = await geometryOf(spot);
      assert.equal(frame.height, BOX - 60, `${spot}: the room under a 60px toolbar`);
      assert.equal(frame.bottom, host.bottom, `${spot}: down to the box's foot`);
    }
  });

  it('leaves the frame full height over few rows, its pager at the foot', async () => {
    const { frame, scroll, pager, overflows } = await geometryOf('few-block');
    assert.ok(!overflows, 'three rows fit');
    assert.ok(pager, 'the persistent pager is drawn');
    assert.equal(pager.bottom, frame.bottom - 1, 'the pager sits on the frame`s bottom border');
    assert.equal(scroll.bottom, pager.top, 'the scroll box takes all the room above it');
    const heights = (spot) =>
      tab.evaluate(
        (at) =>
          [...document.querySelectorAll(`[data-spot="${at}"] tbody tr`)].map(
            (row) => row.getBoundingClientRect().height
          ),
        spot
      );
    assert.deepEqual(await heights('few-block'), await heights('plain'), 'rows keep their height');
  });

  it('draws an unfilled table at its content`s height, whatever its box', async () => {
    const { frame } = await geometryOf('plain');
    assert.ok(frame.height < BOX - 50, `${frame.height}px is the rows' own height`);
  });

  it('scrolls many rows beneath a header that stays at the top, the pager staying at the bottom', async () => {
    for (const spot of ['many-block', 'many-flex']) {
      const unscrolled = await geometryOf(spot);
      assert.ok(unscrolled.overflows, `${spot}: forty rows overflow`);
      assert.ok(unscrolled.frame.bottom <= unscrolled.host.bottom, `${spot}: inside its box`);
      await scrollTo(spot, 0.5);
      const scrolled = await geometryOf(spot);
      assert.ok(scrolled.scrollTop > 0, `${spot}: it scrolled`);
      assert.equal(scrolled.head.top, scrolled.scroll.top, `${spot}: the header holds the top`);
      assert.equal(scrolled.pager.bottom, scrolled.frame.bottom - 1, `${spot}: the pager holds`);
      assert.deepEqual(scrolled.frame, unscrolled.frame, `${spot}: the frame never moves`);
      await scrollTo(spot, 0);
    }
  });

  it('draws its header on an opaque ground over every row scrolled beneath it', async () => {
    const spot = 'many-block';
    // A clip of the page where the header cells are drawn now, since an element screenshot would
    // scroll the rows back to rest.
    const header = async () => {
      const clip = await tab.evaluate(
        ([at, CORNER]) => {
          const cells = [...document.querySelectorAll(`[data-spot="${at}"] thead th`)];
          const first = cells[0].getBoundingClientRect();
          const last = cells.at(-1).getBoundingClientRect();
          // Whole pixels inside the frame's 11px corners: a fractional edge, and the corner's
          // anti-aliased clip, blend with the row drawn past them.
          const top = Math.ceil(first.top);
          const left = Math.ceil(first.left) + CORNER;
          return {
            x: left,
            y: top,
            width: Math.floor(last.right) - CORNER - left,
            height: Math.floor(first.bottom) - top,
          };
        },
        [spot, 11]
      );
      return tab.screenshot({ clip });
    };
    await tab.evaluate(
      (at) => document.querySelector(`[data-spot="${at}"]`).scrollIntoView(),
      spot
    );
    // Scrolls the row keyed `key` up under the header, which then stands over its top.
    const underHeader = (key) =>
      tab.evaluate(
        ([at, rowKey]) => {
          const host = document.querySelector(`[data-spot="${at}"]`);
          const scroll = host.querySelector('.fabricate-data-table-scroll');
          const head = host.querySelector(':scope thead th').getBoundingClientRect();
          const row = host.querySelectorAll(':scope tbody tr')[Number(rowKey.slice(1))];
          scroll.scrollTop += Math.round(row.getBoundingClientRect().top - head.top);
        },
        [spot, key]
      );
    // An untoned row under the header is the reference, so each image is taken stuck at one place.
    await underHeader('r4');
    const resting = await header();
    // Each of the selected, info- and danger-toned rows in turn sits under the header.
    for (const key of ['r7', 'r2', 'r12']) {
      await underHeader(key);
      const hit = await tab.evaluate((at) => {
        const head = document.querySelector(`[data-spot="${at}"] thead th`);
        const box = head.getBoundingClientRect();
        return document.elementFromPoint(box.left + 4, box.top + box.height / 2) === head;
      }, spot);
      assert.ok(hit, `${key}: the header, not the row, is under the pointer`);
      assert.ok((await header()).equals(resting), `${key}: the header draws as over a plain row`);
    }
    await scrollTo(spot, 0);
  });
});

describe('the overflow watch, on real layout', () => {
  it('reports many rows as overflowing, few as fitting, and a box grown to fit them', async () => {
    // ratchet-exempt(source-pin): the shipped action runs in the page as written, so it reads real layout
    const source = readFileSync(WATCH, 'utf8');
    await tab.addScriptTag({
      type: 'module',
      content: `${source}\nwindow.fabricateWatchOverflow = watchOverflow;`,
    });
    await tab.waitForFunction(() => typeof globalThis.fabricateWatchOverflow === 'function');
    const reports = await tab.evaluate(async () => {
      const seen = {};
      for (const spot of ['few-block', 'many-block']) {
        const scroll = document.querySelector(`[data-spot="${spot}"] .fabricate-data-table-scroll`);
        seen[spot] = [];
        globalThis.fabricateWatchOverflow(scroll, (overflowing) => {
          seen[spot].push(overflowing);
        });
      }
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      document.querySelector('[data-spot="many-block"]').style.height = '4000px';
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      return seen;
    });
    assert.equal(reports['few-block'].at(-1), false);
    assert.equal(reports['many-block'][0], true);
    assert.equal(reports['many-block'].at(-1), false, 'a box tall enough for every row fits');
    await tab.evaluate(() => {
      document.querySelector('[data-spot="many-block"]').style.height = '420px';
    });
  });

  it('notices rows added to and taken from a box that keeps its height', async () => {
    const reports = await tab.evaluate(async () => {
      const painted = () =>
        new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const scroll = document.querySelector('[data-spot="few-block"] .fabricate-data-table-scroll');
      const body = scroll.querySelector('tbody');
      const seen = [];
      globalThis.fabricateWatchOverflow(scroll, (overflowing) => {
        seen.push(overflowing);
      });
      await painted();
      const added = Array.from({ length: 20 }, () => body.rows[0].cloneNode(true));
      body.append(...added);
      await painted();
      const grown = seen.at(-1);
      for (const row of added) row.remove();
      await painted();
      return { first: seen[0], grown, emptied: seen.at(-1) };
    });
    assert.deepEqual(reports, { first: false, grown: true, emptied: false });
  });

  it('follows content swapped in after it began watching, and what that content grows to', async () => {
    const reports = await tab.evaluate(async () => {
      const painted = () =>
        new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const sized = (height) => {
        const part = document.createElement('div');
        part.style.height = `${height}px`;
        return part;
      };
      const box = sized(100);
      box.style.overflow = 'auto';
      box.append(sized(50));
      document.body.append(box);
      const seen = [];
      const watch = globalThis.fabricateWatchOverflow(box, (overflowing) => {
        seen.push(overflowing);
      });
      await painted();
      const read = [seen.at(-1)];
      const second = sized(300);
      box.replaceChildren(second);
      await painted();
      read.push(seen.at(-1));
      second.style.height = '60px';
      await painted();
      read.push(seen.at(-1));
      watch.destroy();
      const reported = seen.length;
      box.replaceChildren(sized(300));
      await painted();
      box.remove();
      return { read, afterDestroy: seen.length - reported };
    });
    assert.deepEqual(reports, { read: [false, true, false], afterDestroy: 0 });
  });
});

/** The accent, and the drawn pixel just inside each edge of the focused scroll box. */
async function ringPixels() {
  // eslint-disable-next-line unicorn/prefer-uint8array-base64 -- Node 22 has no Uint8Array#toBase64.
  const shot = (await tab.screenshot()).toString('base64');
  return tab.evaluate(async (data) => {
    const scroll = document.activeElement;
    const { left, right, top, bottom } = scroll.getBoundingClientRect();
    // Under the frame's rounded corner, which clips the ring's outermost pixel.
    const header = scroll.querySelector(':scope thead th').getBoundingClientRect().height - 3;
    const canvas = document.createElement('canvas');
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    const drawing = canvas.getContext('2d', { willReadFrequently: true });
    const at = (x, y) => [...drawing.getImageData(Math.floor(x), Math.floor(y), 1, 1).data];
    drawing.fillStyle = getComputedStyle(scroll).getPropertyValue('--fab-accent').trim();
    drawing.fillRect(0, 0, 1, 1);
    const accent = at(0, 0);
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    drawing.drawImage(image, 0, 0);
    const middle = (left + right) / 2;
    return {
      accent,
      edges: {
        top: at(middle, top + 1),
        'left of the header': at(left + 1, top + header),
        'right of the header': at(right - 1, top + header),
        'left of the rows': at(left + 1, (top + bottom) / 2),
        bottom: at(middle, bottom - 1),
      },
    };
  }, shot);
}

describe('a filled DataTable`s scroll box, focused from the keyboard', () => {
  it('draws the accent ring inside the frame on every side, over the held header', async () => {
    // The component writes the stop while it overflows (`data-table-fill-mounted.test.js`).
    await tab.evaluate(() => {
      const scroll = document.querySelector(
        '[data-spot="many-block"] .fabricate-data-table-scroll'
      );
      scroll.setAttribute('tabindex', '0');
      for (const control of document.querySelectorAll('button, input, [tabindex]')) {
        if (control !== scroll) control.setAttribute('tabindex', '-1');
      }
    });
    await tab.keyboard.press('Tab');
    const focused = await tab.evaluate(
      () =>
        document.activeElement.classList.contains('fabricate-data-table-scroll') &&
        document.activeElement.matches(':focus-visible')
    );
    assert.ok(focused, 'Tab lands on the scroll box');
    assert.equal((await geometryOf('many-block')).scrollTop, 0, 'at rest before the key');
    await tab.keyboard.press('PageDown');
    // The keyboard scrolls it: the wait fails the test if it never moves.
    await tab.waitForFunction(() => document.activeElement.scrollTop > 0, undefined, {
      timeout: 2000,
    });
    const { accent, edges } = await ringPixels();
    for (const [edge, pixel] of Object.entries(edges)) {
      assert.deepEqual(pixel, accent, `${edge}: the ring is drawn over the scrolled table`);
    }
  });
});

describe('a hidden heading, rendered', () => {
  it('draws no caption band, and still names the table', async () => {
    const { scroll, head } = await geometryOf('hidden');
    assert.equal(head.top, scroll.top, 'the header row opens the frame');
    const named = tab.locator('[data-spot="hidden"]').getByRole('table', { name: 'Characters 3' });
    assert.equal(await named.count(), 1);
  });

  it('gives the header row a spacing step above and below its labels, and leaves a drawn heading`s header as it was', async () => {
    const room = (spot) =>
      tab.evaluate((at) => {
        const head = document.querySelector(`[data-spot="${at}"] thead th`);
        const words = document.createRange();
        words.selectNodeContents(head);
        const cell = head.getBoundingClientRect();
        const text = words.getBoundingClientRect();
        const { paddingTop, paddingBottom } = getComputedStyle(head);
        return {
          above: Math.round(text.top - cell.top),
          below: Math.round(cell.bottom - text.bottom),
          paddingTop,
          paddingBottom,
        };
      }, spot);
    const hidden = await room('hidden');
    assert.equal(hidden.paddingTop, '12px', 'the third spacing step above');
    assert.equal(hidden.paddingBottom, '12px', 'and below');
    assert.ok(
      Math.abs(hidden.above - hidden.below) <= 1,
      `labels centred: ${JSON.stringify(hidden)}`
    );
    const drawn = await room('few-block');
    assert.deepEqual([drawn.paddingTop, drawn.paddingBottom], ['0px', '8px']);
  });
});

describe('an empty DataTable`s panel, rendered', () => {
  it('stands a spacing step under the frame`s top with no heading drawn, and right under a drawn one', async () => {
    const above = (spot) =>
      tab.evaluate((at) => {
        const cell = document.querySelector(`[data-spot="${at}"] .fabricate-data-table-status`);
        const panel = cell.firstElementChild.getBoundingClientRect();
        return panel.top - cell.getBoundingClientRect().top;
      }, spot);
    assert.equal(await above('empty-hidden'), 12);
    assert.equal(await above('empty-drawn'), 0);
  });
});

describe('a text cell`s chip, rendered', () => {
  it('sits after the words on their line, inside the cell', async () => {
    const pair = await tab.evaluate(() => {
      const host = document.querySelector('[data-spot="few-block"]');
      const cell = host.querySelectorAll(':scope tbody tr')[1].querySelectorAll(':scope td')[0];
      const chip = cell.querySelector('.manager-chip').getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(cell.querySelector('.fabricate-data-table-text-chip').firstChild);
      const words = range.getBoundingClientRect();
      const box = cell.getBoundingClientRect();
      return {
        after: chip.left - words.right,
        middle: Math.abs(chip.top + chip.height / 2 - (words.top + words.height / 2)),
        inside: chip.right <= box.right && chip.left >= box.left,
      };
    });
    assert.ok(pair.after >= 4 && pair.after <= 12, `${pair.after}px between the words and chip`);
    assert.ok(pair.middle <= 2, 'on one line');
    assert.ok(pair.inside);
  });
});
