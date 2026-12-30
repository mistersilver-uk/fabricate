/**
 * The published `TreeTable`, measured in Chromium on the markup the seam draws, under the module
 * sheet and its closure's own styles: rows at the 38px rung with the check, tree and figure tracks
 * on one grid, a child's name half a glyph tile in from its parent's with its guide running down from
 * the parent's chevron to just short of the child's glyph, and the last child's guide closing at the row's middle;
 * one tab stop that Tab reaches and leaves, its keyboard ring drawn inside the row; a narrow table
 * that keeps its tracks and ellipsizes a long name rather than widening the page; a muted row's
 * dimmed glyph; and a fixed-height pane whose rows scroll under a heading line and column header
 * that hold.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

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
  tmpPrefix: 'fabricate-tree-table-rendered-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

/** The row rung, the check track, the chevron and the figure track, in px. */
const ROW = 38;
const CHECK = 36;
const CHEVRON = 22;
const FIGURE = 84;
/** How far a child's glyph and name stand in from its parent's: half the 22px glyph tile. */
const INDENT = 11;

const LONG = 'A very long custom category name that cannot fit in a narrow table at all';
const COLUMNS = Object.freeze([
  { key: 'category', label: 'Category', rowHeader: true },
  { key: 'uses', label: 'Activities', cell: 'figure' },
]);
const ROWS = Object.freeze([
  { id: 'work', label: 'Work for others', icon: 'fas fa-folder', locked: true, uses: 9 },
  { id: 'commission', parentId: 'work', label: 'Commission', icon: 'fas fa-tag', uses: 4 },
  { id: 'escort', parentId: 'work', label: 'Escort', icon: 'fas fa-tag', muted: true, sub: 'Off' },
  { id: 'special', parentId: 'work', label: LONG, icon: 'fas fa-tag', uses: 1 },
  { id: 'travel', label: 'Travel', icon: 'fas fa-tag', locked: true, uses: 2 },
]);

let browser;
let tab;

before(async () => {
  const shells = [];
  let markup;
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report() {} });
    const props = {
      rows: ROWS,
      columns: COLUMNS,
      ariaLabel: 'Categories',
      checkable: true,
      checkedIds: ['work', 'commission', 'special', 'travel'],
      selectedKey: 'work',
      onSelectRow() {},
      lockedLabel: 'Built in',
    };
    const wide = fabricateTarget(shells);
    const narrow = fabricateTarget(shells);
    const pane = fabricateTarget(shells);
    const many = Array.from({ length: 12 }, (_, at) => ({
      id: `extra-${at}`,
      label: `Extra ${at}`,
      uses: at,
    }));
    const handles = [
      ui.mount('TreeTable', { target: wide, props: { ...props, idStem: 'wide' } }),
      ui.mount('TreeTable', { target: narrow, props: { ...props, idStem: 'narrow' } }),
      ui.mount('TreeTable', {
        target: pane,
        props: {
          ...props,
          rows: [...ROWS, ...many],
          checkable: false,
          heading: 'Categories',
          count: '17 categories',
          idStem: 'pane',
        },
      }),
    ];
    await settle();
    markup = [wide.innerHTML, narrow.innerHTML, pane.innerHTML];
    for (const handle of handles) handle.destroy();
  } finally {
    for (const shell of shells) shell.remove();
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const head = renderedPageHead([
    'Chip',
    'ChipFrame',
    'Medallion',
    'SelectionCheckbox',
    'EmptyState',
  ]);
  await tab.setContent(
    `${head}<body class="game"><div class="fabricate fabricate-app">` +
      `<button id="before">Before</button>` +
      `<div id="wide" style="width:720px;padding:16px">${markup[0]}</div>` +
      `<button id="between">Between</button>` +
      `<div id="narrow" style="width:300px;padding:16px">${markup[1]}</div>` +
      `<div id="pane" style="width:720px;height:300px;display:flex;flex-direction:column">${markup[2]}</div>` +
      `</div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

/** The box of each named part of the row `id` in the table under `#<at>`. */
const rowBoxes = (at, id) =>
  tab.evaluate(
    ([scope, key]) => {
      const row = document.querySelector(`#${scope} [data-tree-table-row="${key}"]`);
      const box = (element) => {
        if (!element) return null;
        const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
        return { left, right, top, bottom, width, height };
      };
      const cells = [...row.children].map(box);
      return {
        row: box(row),
        cells,
        chevron: box(row.querySelector('[data-tree-table-chevron]')),
        guide: box(row.querySelector('.fabricate-tree-table-guide')),
        glyph: box(row.querySelector('.fab-medallion')),
        elbow: Number.parseFloat(
          getComputedStyle(row.querySelector('.fabricate-tree-table-guide') ?? row, '::after').top
        ),
        label: box(row.querySelector('.fabricate-tree-table-label')),
        labelScroll: row.querySelector('.fabricate-tree-table-label')?.scrollWidth ?? 0,
      };
    },
    [at, id]
  );

describe('the TreeTable, rendered', () => {
  it('draws each row at the 38px rung on one grid of check, tree and figure tracks', async () => {
    const parent = await rowBoxes('wide', 'work');
    const child = await rowBoxes('wide', 'commission');
    for (const { row, cells } of [parent, child]) {
      assert.equal(Math.round(row.height), ROW);
      assert.equal(Math.round(cells[0].width), CHECK, 'the check track');
      assert.equal(Math.round(cells.at(-1).width), FIGURE, 'the figure track');
    }
    assert.equal(parent.cells[1].left, child.cells[1].left, 'the tree track starts alike');
  });

  it('sets a child’s name in half a glyph from its parent’s, its guide running from the chevron’s axis to its glyph', async () => {
    const parent = await rowBoxes('wide', 'work');
    const first = await rowBoxes('wide', 'commission');
    assert.equal(Math.round(parent.chevron.width), CHEVRON);
    assert.equal(first.label.left - parent.label.left, INDENT, 'the child’s name is set in');
    assert.equal(first.glyph.left - parent.glyph.left, INDENT, 'and its glyph with it');
    const short = first.glyph.left - first.guide.right;
    assert.ok(short > 0 && short <= 8, `the guide ends just short of the glyph: ${short}`);
    const leaf = await rowBoxes('wide', 'travel');
    assert.equal(leaf.label.left, parent.label.left, 'a top-level leaf is not set in');
    const axis = parent.chevron.left + parent.chevron.width / 2;
    assert.ok(Math.abs(first.guide.left - axis) <= 1, 'the guide starts under the chevron');
    assert.ok(
      first.guide.top < first.row.top,
      'the first child’s guide reaches up into its parent'
    );
  });

  it('runs the guide from the chevron’s axis when the tree is the first cell, past its inset', async () => {
    const parent = await rowBoxes('pane', 'work');
    const first = await rowBoxes('pane', 'commission');
    assert.equal(parent.cells[0].left, parent.row.left, 'the tree is the first cell');
    const axis = parent.chevron.left + parent.chevron.width / 2;
    assert.ok(Math.abs(first.guide.left - axis) <= 1, 'the guide starts under the chevron');
    assert.equal(first.label.left - parent.label.left, INDENT, 'the child’s name is set in');
  });

  it('meets the middle of each child’s glyph with its elbow, the first child’s included', async () => {
    for (const id of ['commission', 'escort']) {
      const { guide, glyph, elbow } = await rowBoxes('wide', id);
      const off = guide.top + elbow - (glyph.top + glyph.height / 2);
      assert.ok(Math.abs(off) <= 1.5, `${id}’s elbow is ${off}px off its glyph’s middle`);
    }
  });

  it('closes the last child’s guide at its row’s middle, and runs a middle child’s full height', async () => {
    const middle = await rowBoxes('wide', 'escort');
    const last = await rowBoxes('wide', 'special');
    assert.ok(Math.abs(middle.guide.bottom - middle.row.bottom) <= 1, 'a middle guide runs on');
    const centre = last.row.top + last.row.height / 2;
    assert.ok(Math.abs(last.guide.bottom - centre) <= 1, 'the last guide stops at the middle');
  });

  it('holds one tab stop that Tab reaches and leaves, its ring drawn inside the row', async () => {
    await tab.focus('#before');
    await tab.keyboard.press('Tab');
    const reached = await tab.evaluate(() => ({
      key: document.activeElement?.dataset.treeTableRow,
      ring: getComputedStyle(document.activeElement).outlineStyle,
      offset: Number.parseFloat(getComputedStyle(document.activeElement).outlineOffset),
    }));
    assert.equal(reached.key, 'work', 'the selected row holds the stop');
    assert.equal(reached.ring, 'solid', 'the keyboard ring is drawn');
    assert.ok(reached.offset < 0, 'inside the row, so the scroll box never clips it');
    await tab.keyboard.press('Tab');
    assert.equal(await tab.evaluate(() => document.activeElement?.id), 'between');
  });

  it('keeps its tracks in a narrow table and ellipsizes a long name, never widening the page', async () => {
    const last = await rowBoxes('narrow', 'special');
    assert.equal(Math.round(last.cells[0].width), CHECK);
    assert.equal(Math.round(last.cells.at(-1).width), FIGURE);
    assert.ok(last.labelScroll > last.label.width, 'the name is cut, not wrapped');
    assert.ok(last.label.right <= last.cells[1].right + 0.5, 'the name stays inside its cell');
    const overflow = await tab.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    assert.equal(overflow, 0, 'the page never scrolls sideways');
    const ellipsis = await tab.evaluate(
      () =>
        getComputedStyle(
          document.querySelector(
            '#narrow [data-tree-table-row="special"] .fabricate-tree-table-label'
          )
        ).textOverflow
    );
    assert.equal(ellipsis, 'ellipsis');
  });

  it('dims a muted row’s glyph with its name', async () => {
    const glyphColour = (id) =>
      tab.evaluate(
        (key) =>
          getComputedStyle(
            document.querySelector(`#wide [data-tree-table-row="${key}"] .fab-medallion`)
          ).color,
        id
      );
    assert.notEqual(await glyphColour('escort'), await glyphColour('commission'));
  });

  it('scrolls the rows of a fixed-height pane under a heading line and column header that hold', async () => {
    const parts = () =>
      tab.evaluate(() => {
        const root = document.querySelector('#pane .fabricate-tree-table');
        const top = (selector) => root.querySelector(selector).getBoundingClientRect().top;
        return {
          root: root.getBoundingClientRect(),
          headLine: top('.fabricate-tree-table-head-line'),
          header: top('.fabricate-tree-table-header'),
          scroll: top('.fabricate-tree-table-scroll'),
          row: top('[data-tree-table-row="travel"]'),
          scrollable:
            root.querySelector('.fabricate-tree-table-scroll').scrollHeight >
            root.querySelector('.fabricate-tree-table-scroll').clientHeight,
        };
      });
    const before = await parts();
    assert.equal(
      Math.round(before.root.height),
      300,
      'a column flex target of a set height holds the table to it'
    );
    assert.ok(before.scrollable, 'the rows overflow the pane and scroll');
    await tab.evaluate(() => {
      document.querySelector('#pane .fabricate-tree-table-scroll').scrollTop = 120;
    });
    const scrolled = await parts();
    assert.equal(scrolled.headLine, before.headLine, 'the heading line holds');
    assert.equal(Math.round(scrolled.header), Math.round(scrolled.scroll), 'the header sticks');
    assert.ok(scrolled.row < before.row - 100, 'the rows move under it');
  });
});
