/**
 * The published `TreeTable` held at 192, 366, 546 and 1026px in Chromium, under the module sheet
 * and the fonts pinned: each column's `hideBelow` against the scroll box's own width with its track
 * gone and every cell under its header; the tree column's readable minimum with the check track
 * and a child's indent present; and the search field kept inside its box with the count and
 * actions wrapped below it rather than drawn over it.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import {
  FRAME,
  NARROW_COLUMNS,
  NARROW_WIDTHS,
  drawNarrowPage,
} from '../helpers/treeTableNarrowPage.js';

let browser;
let tab;

before(async () => {
  const page = await drawNarrowPage({ tmpPrefix: 'fabricate-tree-table-narrow-' });
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 1100, height: 600 } });
  await tab.setContent(page, { waitUntil: 'load' });
});

after(async () => {
  await browser?.close();
});

/** The scroll box's width, each header and row cell as drawn or not with its edges, and the tracks. */
const gridAt = (width) =>
  tab.evaluate((at) => {
    const host = document.querySelector(`#t${at}`);
    const scroll = host.querySelector('.fabricate-tree-table-scroll');
    const edges = (node) => {
      const { left, right, width: wide } = node.getBoundingClientRect();
      return {
        left,
        right,
        width: wide,
        text: node.textContent.trim(),
        drawn: getComputedStyle(node).display !== 'none',
      };
    };
    const header = host.querySelector('.fabricate-tree-table-header');
    const rows = [...host.querySelectorAll('[data-tree-table-row]')];
    const tracks = (node) => getComputedStyle(node).gridTemplateColumns.split(' ').length;
    return {
      scrollWidth: scroll.clientWidth,
      overflowX: scroll.scrollWidth - scroll.clientWidth,
      heads: [...header.children].map(edges),
      rows: rows.map((row) => [...row.children].map(edges)),
      headTracks: tracks(header),
      rowTracks: rows.map(tracks),
    };
  }, width);

const drawnOf = (cells) => cells.filter(({ drawn }) => drawn);
const RUNG_OF = Object.freeze(NARROW_COLUMNS.map((column) => column.hideBelow ?? 0));
/** The check track, the tree column's minimum and the last column's 84px: what a 192px table must scroll. */
const KEPT = 36 + 152 + 84;
/** The columns drawn in a scroll box `wide`: the check, then each column whose rung it meets. */
const expectedDrawn = (wide) => [true, ...RUNG_OF.map((rung) => wide >= rung)];

describe('a TreeTable column’s hideBelow, rendered', () => {
  for (const width of NARROW_WIDTHS) {
    it(`draws the columns the ${width}px table’s scroll box meets, in header and every row`, async () => {
      const { scrollWidth, heads, rows } = await gridAt(width);
      assert.equal(scrollWidth, width - FRAME);
      const expected = expectedDrawn(scrollWidth);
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

    it(`gives a hidden column no track and keeps each ${width}px cell under its header`, async () => {
      const { heads, rows, headTracks, rowTracks, overflowX } = await gridAt(width);
      const shown = drawnOf(heads);
      assert.equal(headTracks, shown.length, 'the header has one track per drawn column');
      assert.deepEqual(
        rowTracks,
        rows.map(() => shown.length)
      );
      for (const cells of rows) {
        const drawn = drawnOf(cells);
        assert.equal(drawn.length, shown.length);
        for (const [at, cell] of drawn.entries()) {
          assert.ok(Math.abs(cell.left - shown[at].left) < 0.5, `${width}: column ${at} left`);
          assert.ok(Math.abs(cell.right - shown[at].right) < 0.5, `${width}: column ${at} right`);
        }
      }
      const kept = width - FRAME >= KEPT ? 0 : KEPT - (width - FRAME);
      assert.ok(Math.abs(overflowX - kept) <= 1, `${width}: scrolls ${overflowX}px, not ${kept}px`);
    });
  }

  it('never hides the tree column, whose header and names read in every width', async () => {
    for (const width of NARROW_WIDTHS) {
      const { heads, rows } = await gridAt(width);
      assert.equal(heads[1].drawn && heads[1].text, 'Category', String(width));
      for (const cells of rows) assert.ok(cells[1].drawn && cells[1].text.length > 0);
    }
  });

  it('drops a hidden column from the accessibility tree and keeps the drawn ones', async () => {
    const narrow = await tab.locator('#t366 [role="treegrid"]').ariaSnapshot();
    const wide = await tab.locator('#t1026 [role="treegrid"]').ariaSnapshot();
    for (const name of ['Uses', 'Note', 'Owner', 'Kind']) {
      assert.equal(narrow.includes(name), false, `366: ${name}`);
      assert.equal(wide.includes(name), true, `1026: ${name}`);
    }
    assert.ok(narrow.includes('Category') && narrow.includes('Escort party'));
  });
});

describe('the TreeTable’s tree column, rendered', () => {
  it('keeps its 152px track and each name its minimum at 192px beside the check and a kept column', async () => {
    const { heads, scrollWidth } = await gridAt(192);
    const [check, tree] = heads;
    assert.ok(Math.abs(check.width - 36) < 0.5, 'the check track is 36px');
    assert.ok(
      Math.abs(tree.width - 152) < 0.5,
      'the other column scrolls rather than squeezing it'
    );
    assert.ok(scrollWidth < 36 + 152 + 84, 'the table is narrower than its kept tracks');
    const labels = await tab.evaluate(() =>
      [...document.querySelectorAll('#t192 .fabricate-tree-table-label')].map((node) => ({
        text: node.textContent,
        width: node.getBoundingClientRect().width,
        full: node.scrollWidth,
      }))
    );
    assert.equal(labels.length, 7);
    for (const { text, width, full } of labels) {
      assert.ok(width >= Math.min(56, full) - 1, `${text} is ${width}px wide`);
    }
  });
});

describe('a reorderable TreeTable’s child names, rendered', () => {
  for (const checkable of [true, false]) {
    it(`ellipsizes them inside a 152px tree cell, ${checkable ? 'with' : 'without'} a check column`, async () => {
      const html = await drawNarrowPage({
        tmpPrefix: 'fabricate-tree-table-narrow-grip-',
        props: { reorderable: true, checkable },
        widths: [192],
      });
      const page = await browser.newPage({ viewport: { width: 400, height: 600 } });
      try {
        await page.setContent(html, { waitUntil: 'load' });
        const { past, width } = await page.evaluate(() => {
          const label = document.querySelector(
            '[data-tree-table-row="escort"] .fabricate-tree-table-label'
          );
          const box = label.getBoundingClientRect();
          const name = label.parentElement.getBoundingClientRect();
          return { past: box.right - name.right, width: box.width };
        });
        assert.ok(past <= 0.5, `the name runs ${past}px out of its cell`);
        assert.ok(width >= 39.5, `the name is ${width}px`);
      } finally {
        await page.close();
      }
    });
  }
});

/** The chip beside the parent's name at `width`: drawn whole, or not drawn. */
const chipAt = (width) =>
  tab.evaluate((at) => {
    const host = document.querySelector(`#t${at}`);
    const row = host.querySelector('[data-tree-table-row="work"]');
    const chip = row.querySelector(':scope .fabricate-tree-table-name > .manager-chip');
    const cell = chip.closest('.fabricate-tree-table-cell');
    const label = row.querySelector(':scope .fabricate-tree-table-label');
    const box = chip.getBoundingClientRect();
    const room = cell.getBoundingClientRect();
    return {
      display: getComputedStyle(chip).display,
      whole: box.right <= room.right + 0.5 && chip.scrollWidth <= chip.clientWidth + 1,
      label: label.getBoundingClientRect().width,
      text: label.scrollWidth,
    };
  }, width);

/** The search field's, the count's and the actions' boxes in the table `width` wide, with the slot's. */
const headRowAt = (width) =>
  tab.evaluate((at) => {
    const host = document.querySelector(`#t${at}`);
    const box = (selector) => {
      const node = host.querySelector(selector);
      const { left, right, top, bottom, width: wide } = node.getBoundingClientRect();
      return {
        left,
        right,
        top,
        bottom,
        width: wide,
        overflow: node.scrollWidth - node.clientWidth,
      };
    };
    return {
      slot: box('.fabricate-tree-table-search'),
      field: box('.fabricate-search'),
      input: box('.fabricate-search input'),
      count: box('.fabricate-tree-table-count'),
      actions: box('.fabricate-tree-table-actions'),
      line: box('.fabricate-tree-table-head-line'),
    };
  }, width);

const meet = (one, other) =>
  one.left < other.right - 0.5 &&
  other.left < one.right - 0.5 &&
  one.top < other.bottom - 0.5 &&
  other.top < one.bottom - 0.5;

describe('the TreeTable’s child count chip, rendered', () => {
  it('draws the chip whole or not at all in the tree cell at 192px, and the parent name reads', async () => {
    const found = await chipAt(192);
    assert.ok(found.display === 'none' || found.whole, `${found.display}, whole ${found.whole}`);
    assert.equal(found.display, 'none', 'the cell is too narrow for it beside a name');
    assert.ok(found.label >= Math.min(56, found.text) - 1, `the name is ${found.label}px`);
  });

  for (const width of [366, 1026]) {
    it(`draws the chip whole beside the name at ${width}px`, async () => {
      const found = await chipAt(width);
      assert.equal(found.display === 'none', false);
      assert.equal(found.whole, true);
    });
  }

  it('keeps the child count in the row’s accessible name where the chip is not drawn', async () => {
    const tree = await tab.locator('#t192 [role="treegrid"]').ariaSnapshot();
    assert.match(tree, /Work for others.*3 children/u);
  });
});

describe('the TreeTable’s state word beside a label, rendered', () => {
  const boxesAt = (width, id) =>
    tab.evaluate(
      ([at, row]) => {
        const node = document.querySelector(`#t${at} [data-tree-table-row="${row}"]`);
        const sub = node.querySelector('.fabricate-tree-table-sub');
        const label = node.querySelector('.fabricate-tree-table-label');
        return {
          sub: sub.getBoundingClientRect().width,
          subFull: sub.scrollWidth,
          label: label.getBoundingClientRect().width,
          labelFull: label.scrollWidth,
        };
      },
      [width, id]
    );

  for (const width of [226, 366]) {
    it(`cuts a short state word only once the label is at its floor at ${width}px`, async () => {
      const found = await boxesAt(width, 'state');
      const whole = found.sub >= found.subFull - 0.5;
      const atFloor = found.label <= Math.min(56, found.labelFull) + 1;
      assert.ok(
        whole || atFloor,
        `the word is ${found.sub}px of ${found.subFull}px, the label ${found.label}px`
      );
    });
  }

  for (const width of [192, 366]) {
    it(`ellipsizes a long state line and keeps the label at ${width}px`, async () => {
      const found = await boxesAt(width, 'filtered');
      assert.ok(found.sub < found.subFull, 'the long line is cut');
      assert.ok(found.label >= Math.min(56, found.labelFull) - 1, `the label is ${found.label}px`);
    });
  }
});

describe('the TreeTable’s label, rendered', () => {
  const gapsAt = (width) =>
    tab.evaluate((at) => {
      const gap = (id) => {
        const row = document.querySelector(`#t${at} [data-tree-table-row="${id}"]`);
        const label = row.querySelector('.fabricate-tree-table-label');
        const lock = row.querySelector('.fabricate-tree-table-lock');
        const text = document.createRange();
        text.selectNodeContents(label);
        return {
          gap: lock.getBoundingClientRect().left - label.getBoundingClientRect().right,
          slack: label.getBoundingClientRect().width - text.getBoundingClientRect().width,
        };
      };
      return { short: gap('bounty'), long: gap('exam') };
    }, width);

  for (const width of [366, 1026]) {
    it(`hugs a short name, so its gap to the lock equals a long name’s at ${width}px`, async () => {
      const { short, long } = await gapsAt(width);
      assert.ok(Math.abs(short.gap - long.gap) < 0.5, `${short.gap}px against ${long.gap}px`);
      assert.ok(short.slack < 1 && long.slack < 1, 'a label is no wider than its text');
    });
  }
});

describe('the TreeTable’s search slot, rendered', () => {
  for (const width of NARROW_WIDTHS) {
    it(`keeps the field inside its box and clear of the count and actions at ${width}px`, async () => {
      const { slot, field, input, count, actions, line } = await headRowAt(width);
      assert.ok(field.left >= slot.left - 0.5 && field.right <= slot.right + 0.5, 'in the slot');
      assert.ok(slot.right <= line.right + 0.5, 'the slot is inside the head line');
      assert.ok(input.right <= field.right + 0.5, 'the input is inside the field');
      assert.equal(field.overflow <= 1, true, `the field overflows by ${field.overflow}px`);
      assert.equal(meet(field, count), false, 'the count is not over the field');
      assert.equal(meet(field, actions), false, 'the actions are not over the field');
      assert.ok(field.width >= Math.min(180, line.width - 24) - 0.5, `${field.width}px wide`);
    });
  }

  it('wraps the count and actions below the field once they cannot sit beside its 180px', async () => {
    const narrow = await headRowAt(366);
    assert.ok(narrow.count.top >= narrow.field.bottom - 0.5, 'the count is below the field');
    const wide = await headRowAt(1026);
    assert.ok(wide.count.left >= wide.field.right - 0.5, 'the count is beside the field');
  });
});
