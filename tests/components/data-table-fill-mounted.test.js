/**
 * The library's `<DataTable>` filling its box, on Fabricate's real Svelte runtime: `fill` marking
 * the root and making its scroll box a named, keyboard-reachable region only while it overflows,
 * `pagerPersistent` drawing the pager over too few rows to page, `headingHidden` keeping the
 * heading and count as the name while drawing neither, a text cell's chip beside its words, the
 * empty state's action glyph, and a table that states none of them drawing as before.
 * Limit: happy-dom lays out nothing, so overflow is reported through a stubbed observer here and
 * measured in Chromium by the rendered suite.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createRawSnippet } from '../../node_modules/svelte/src/index-client.js';
import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const DATA_TABLE = 'src/ui/svelte/components/DataTable.svelte';
const CELLS = 'src/ui/svelte/util/dataTableCells.js';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-data-table-fill-',
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/utils/scalars.js',
    CELLS,
  ],
  compiledModules: [
    'src/ui/svelte/components/IconButton.svelte',
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    ...PAGINATION_COMPILED_MODULES,
    DATA_TABLE,
  ],
  componentPath: DATA_TABLE,
});

let cells;
/** Every observer the table makes, so a test can report a size change to it. */
let observers;

class FakeResizeObserver {
  constructor(callback) {
    this.callback = callback;
    this.watched = new Set();
    observers.push(this);
  }

  observe(node) {
    this.watched.add(node);
  }

  disconnect() {
    this.watched.clear();
  }
}

before(async () => {
  await harness.setup();
  cells = await harness.loadRawModule(CELLS);
});
after(() => harness.teardown());
afterEach(() => harness.remount());

const COLUMNS = Object.freeze([
  { key: 'name', label: 'Character', rowHeader: true, sortable: true },
  { key: 'underway', label: 'Underway' },
]);
const rowsOf = (length) =>
  Array.from({ length }, (_, index) => ({
    id: `r${index}`,
    name: `Row ${index}`,
    underway: String(index),
  }));
const base = (extra = {}) => ({
  columns: COLUMNS,
  rows: rowsOf(3),
  rowKey: 'id',
  heading: 'Characters',
  count: 3,
  ...extra,
});

/** Mounts the table with a stubbed observer, so a test decides when its scroll box overflows. */
async function mountWatched(props) {
  observers = [];
  const view = globalThis.document.defaultView;
  const real = view.ResizeObserver;
  view.ResizeObserver = FakeResizeObserver;
  try {
    return await harness.mount(props);
  } finally {
    view.ResizeObserver = real;
  }
}

const scrollOf = (root) => root.querySelector('.fabricate-data-table-scroll');

/** Gives the scroll box a scroll height past its own and reports the change, as a browser would. */
async function overflow(root, extra) {
  const scroll = scrollOf(root);
  Object.defineProperties(scroll, {
    clientHeight: { configurable: true, value: 200 },
    scrollHeight: { configurable: true, value: 200 + extra },
  });
  const watching = observers.filter((observer) => observer.watched.has(scroll));
  assert.ok(watching.length > 0, 'the scroll box is observed');
  for (const observer of watching) observer.callback([]);
  await harness.setProps({});
}

const nameOf = (root, element) =>
  element
    .getAttribute('aria-labelledby')
    .split(' ')
    .map((id) => root.querySelector(`[id="${id}"]`).textContent.trim())
    .join(' ');

describe('a DataTable that fills its box', () => {
  it('marks its root, and only when asked', async () => {
    const filled = await harness.mount(base({ fill: true }));
    assert.ok(filled.querySelector('.fabricate-data-table').classList.contains('is-fill'));
    harness.remount();
    for (const fill of [undefined, false, 'true', 1]) {
      const root = await harness.mount(base({ fill }));
      assert.ok(
        !root.querySelector('.fabricate-data-table').classList.contains('is-fill'),
        `${fill} is not true`
      );
      harness.remount();
    }
  });

  it('adds no tab stop while nothing overflows', async () => {
    const root = await mountWatched(base({ fill: true }));
    const scroll = scrollOf(root);
    assert.ok(!scroll.hasAttribute('tabindex'));
    assert.ok(!scroll.hasAttribute('role'));
    assert.ok(!scroll.hasAttribute('aria-labelledby'));
  });

  it('is a named region and a tab stop while it overflows, and gives both up when it fits', async () => {
    const root = await mountWatched(base({ fill: true }));
    await overflow(root, 2);
    const scroll = scrollOf(root);
    assert.equal(scroll.getAttribute('tabindex'), '0');
    assert.equal(scroll.getAttribute('role'), 'region');
    assert.equal(scroll.dataset.keyboardFocus, 'true');
    assert.equal(nameOf(root, scroll), 'Characters 3', 'named as the table is');
    await overflow(root, 0);
    assert.ok(!scroll.hasAttribute('tabindex'), 'a box that fits again is no stop');
    assert.ok(!scroll.hasAttribute('role'));
  });

  it('watches the table as well as its box, so rows arriving in a box of one height are noticed', async () => {
    const root = await mountWatched(base({ fill: true }));
    const scroll = scrollOf(root);
    const watching = observers.find((observer) => observer.watched.has(scroll));
    assert.ok(watching.watched.has(scroll.firstElementChild));
  });

  it('takes one pixel for rounding, not for an overflow', async () => {
    const root = await mountWatched(base({ fill: true }));
    await overflow(root, 1);
    assert.ok(!scrollOf(root).hasAttribute('tabindex'));
  });

  it('stays a stop while it holds focus, though its rows come to fit, until focus leaves', async () => {
    const root = await mountWatched(base({ fill: true }));
    await overflow(root, 100);
    const scroll = scrollOf(root);
    scroll.focus();
    await overflow(root, 0);
    assert.equal(scroll.getAttribute('tabindex'), '0', 'focus keeps its place');
    assert.ok(scroll.ownerDocument.activeElement === scroll);
    scroll.blur();
    await harness.setProps({});
    assert.ok(!scroll.hasAttribute('tabindex'), 'no stop once focus has left');
  });

  it('stops watching when fill is turned off', async () => {
    const root = await mountWatched(base({ fill: true }));
    const scroll = scrollOf(root);
    await harness.setProps({ fill: false });
    assert.ok(observers.every((observer) => !observer.watched.has(scroll)));
  });

  it('counts a sideways overflow too', async () => {
    const root = await mountWatched(base({ fill: true }));
    const scroll = scrollOf(root);
    Object.defineProperties(scroll, {
      clientWidth: { configurable: true, value: 300 },
      scrollWidth: { configurable: true, value: 420 },
    });
    for (const observer of observers) observer.callback([]);
    await harness.setProps({});
    assert.equal(scroll.getAttribute('tabindex'), '0');
  });

  it('watches nothing and adds no stop without fill, however far it overflows', async () => {
    const root = await mountWatched(base());
    const scroll = scrollOf(root);
    assert.ok(
      observers.every((observer) => !observer.watched.has(scroll)),
      'an unfilled table observes nothing'
    );
    Object.defineProperty(scroll, 'scrollHeight', { configurable: true, value: 900 });
    await harness.setProps({});
    assert.ok(!scroll.hasAttribute('tabindex'));
  });
});

describe('a DataTable scrolled sideways', () => {
  const VIEW = '--fab-data-table-view';

  it('holds its caption to the view’s width while scrolled, and lets go at the left edge', async () => {
    const root = await harness.mount(base());
    const scroll = scrollOf(root);
    Object.defineProperty(scroll, 'clientWidth', { configurable: true, value: 300 });
    assert.equal(scroll.style.getPropertyValue(VIEW), '', 'nothing before a scroll');
    for (const [left, held] of [
      [120, '300px'],
      [0, ''],
    ]) {
      scroll.scrollLeft = left;
      scroll.dispatchEvent(new Event('scroll'));
      assert.equal(scroll.style.getPropertyValue(VIEW), held, `at ${left}`);
    }
  });
});

describe('a DataTable whose pager persists', () => {
  const pager = (root) => root.querySelector('.fabricate-pagination');

  it('draws its pager over rows too few to page', async () => {
    const root = await harness.mount(base({ perPage: 10, pagerPersistent: true }));
    assert.ok(pager(root), 'three rows under a page of ten keep the pager');
    assert.ok(pager(root).querySelector('nav'), 'with its arrows');
  });

  it('draws none without it, and none without perPage', async () => {
    const unpersisted = await harness.mount(base({ perPage: 10 }));
    assert.ok(!pager(unpersisted));
    harness.remount();
    const unpaged = await harness.mount(base({ pagerPersistent: true }));
    assert.ok(!pager(unpaged), 'perPage 0 draws no pager, persistent or not');
  });
});

describe('a DataTable whose heading is hidden', () => {
  const search = createRawSnippet(() => ({ render: () => '<input data-probe-search="" />' }));

  it('keeps the heading and count as its name, drawing neither', async () => {
    const root = await harness.mount(base({ headingHidden: true }));
    const table = root.querySelector('table');
    assert.equal(nameOf(root, table), 'Characters 3');
    const caption = root.querySelector('caption');
    assert.ok(caption.classList.contains('visually-hidden'), 'a bare caption draws nothing');
  });

  it('still draws a search or a hint in its caption, hiding only the heading and count', async () => {
    for (const extra of [{ search }, { hint: 'Every character in the world' }]) {
      const root = await harness.mount(base({ headingHidden: true, ...extra }));
      const caption = root.querySelector('caption');
      assert.ok(!caption.classList.contains('visually-hidden'));
      for (const part of ['heading', 'count']) {
        const node = root.querySelector(`.fabricate-data-table-${part}`);
        assert.ok(node.classList.contains('visually-hidden'), part);
      }
      assert.equal(nameOf(root, root.querySelector('table')), 'Characters 3');
      harness.remount();
    }
  });

  it('draws both when not asked', async () => {
    const root = await harness.mount(base({ headingHidden: 'yes', search }));
    assert.equal(root.querySelectorAll('.visually-hidden').length, 0);
  });
});

describe('a text cell with a chip beside its words', () => {
  const LIMIT = Object.freeze({ text: 'At limit', tone: 'warning', icon: 'fas fa-gauge' });

  it('reads { text, chip }, its chip as a chip cell reads one or a run', () => {
    assert.deepEqual(cells.textCell({ text: 3, chip: LIMIT }), {
      text: '3',
      chips: [cells.chipCell(LIMIT)],
      sub: '',
    });
    assert.deepEqual(cells.textCell({ text: 'Idle', chip: '  ' }), {
      text: 'Idle',
      chips: [],
      sub: '',
    });
    assert.deepEqual(cells.textCell({ chip: 'Busy' }), {
      text: '',
      chips: [cells.chipCell('Busy')],
      sub: '',
    });
    assert.deepEqual(cells.textCell({ text: 2, chip: [LIMIT, ' ', 'Group'] }).chips, [
      cells.chipCell(LIMIT),
      cells.chipCell('Group'),
    ]);
    assert.deepEqual(cells.textCell({ text: 'Wren', sub: '  Ashfall  ' }).sub, 'Ashfall');
    for (const sub of [7, ' '.repeat(3), null, {}]) {
      assert.equal(cells.textCell({ text: 'Wren', sub }).sub, sub === 7 ? '7' : '', String(sub));
    }
    for (const value of ['Idle', 4, null, undefined]) {
      assert.deepEqual(
        cells.textCell(value),
        { text: value ?? '', chips: [], sub: '' },
        String(value)
      );
    }
  });

  it('marks a column muted only for a text column given the literal true', () => {
    const classes = (column) => cells.cellClass('cell', column, 1).split(' ');
    assert.ok(classes({ key: 'a', muted: true }).includes('is-muted'));
    for (const muted of ['true', 1, false, undefined]) {
      assert.ok(!classes({ key: 'a', muted }).includes('is-muted'), String(muted));
    }
    for (const cell of ['chip', 'figure', 'actions', 'progress', 'identity']) {
      assert.ok(!classes({ key: 'a', cell, muted: true }).includes('is-muted'), cell);
    }
  });

  it('draws the words, then the chip, in a row-header button that still selects', async () => {
    const rows = rowsOf(2).map((row, index) =>
      index === 0 ? { ...row, name: { text: row.name, chip: LIMIT } } : row
    );
    const selected = [];
    const root = await harness.mount(
      base({
        rows,
        selectedKey: 'r0',
        onSelectRow: (row) => {
          selected.push(row.id);
        },
        sort: { key: 'name', dir: 'asc' },
        onSort() {},
      })
    );
    const header = root.querySelector(':scope tbody th[scope="row"]');
    const button = header.querySelector('[data-data-table-select]');
    assert.equal(button.getAttribute('aria-current'), 'true');
    const pair = button.querySelector('.fabricate-data-table-text-chip');
    assert.ok(pair, 'the words and the chip sit together');
    assert.ok(pair.textContent.trim().startsWith(rows[0].name.text), 'the words come first');
    const chip = pair.querySelector('.manager-chip');
    assert.ok(chip, 'a chip follows the words');
    assert.ok(chip.textContent.includes(LIMIT.text));
    assert.ok(
      root.querySelector(':scope th[aria-sort="ascending"] button'),
      'sorting is unchanged'
    );
    root.querySelectorAll('[data-data-table-select]')[1].click();
    assert.deepEqual(selected, ['r1']);
    const plain = root.querySelectorAll(':scope tbody th[scope="row"]')[1];
    assert.ok(!plain.querySelector('.fabricate-data-table-text-chip'), 'a string draws no pair');
  });

  it('draws the words alone when the chip is blank', async () => {
    const rows = [{ id: 'a', name: 'A', underway: { text: '0', chip: { text: ' ' } } }];
    const root = await harness.mount(base({ rows }));
    const cell = root.querySelector(':scope tbody td');
    assert.equal(cell.textContent.trim(), '0');
    assert.ok(!cell.querySelector('.manager-chip'));
  });
});

describe('an empty DataTable`s action glyph', () => {
  const empty = (action) => ({ icon: 'fas fa-users', title: 'No characters', action });

  it('draws the action with its icon', async () => {
    const root = await harness.mount(
      base({ rows: [], empty: empty({ label: 'Clear', icon: 'fas fa-xmark' }), onEmptyAction() {} })
    );
    const glyph = root.querySelector(':scope .fabricate-data-table-status button i');
    assert.ok(glyph, 'the button draws a glyph');
    assert.ok(glyph.classList.contains('fa-xmark'));
    assert.equal(glyph.getAttribute('aria-hidden'), 'true');
  });

  it('draws no glyph without one, or with one that is not text', async () => {
    for (const icon of [undefined, 4, '']) {
      const root = await harness.mount(
        base({ rows: [], empty: empty({ label: 'Clear', icon }), onEmptyAction() {} })
      );
      assert.ok(root.querySelector(':scope .fabricate-data-table-status button'));
      assert.ok(!root.querySelector(':scope .fabricate-data-table-status button i'), String(icon));
      harness.remount();
    }
  });
});

describe('a DataTable that states none of the new members', () => {
  const drawn = (root) => root.innerHTML.replaceAll(/\bc\d+-/g, 'id-');

  it('draws as one that states each of them off', async () => {
    const props = base({ perPage: 10, empty: null });
    const before = drawn(await harness.mount(props));
    harness.remount();
    const after = drawn(
      await harness.mount({ ...props, fill: false, pagerPersistent: false, headingHidden: false })
    );
    assert.equal(after, before);
  });
});
