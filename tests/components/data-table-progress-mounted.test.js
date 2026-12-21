/**
 * The library's `<DataTable>` progress cell on Fabricate's real Svelte runtime: up to three compact
 * `FillBar`s, each a `progressbar` named by its label and carrying its value, the fill's width and
 * tone, the "+N more" line and its count, an empty value, the column's own `moreTemplate`, and a
 * sortable column ordered by `progressMean`. Everything is asserted by a hook, attribute or key.
 * Limit: happy-dom lays out nothing, so the bar's drawn width is the rendered suite's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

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
  tmpPrefix: 'fabricate-data-table-progress-',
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

before(async () => {
  await harness.setup();
  cells = await harness.loadRawModule(CELLS);
});
after(() => harness.teardown());
afterEach(() => harness.remount());

const bar = (label, value, tone = '') => (tone ? { label, value, tone } : { label, value });

const COLUMNS = Object.freeze([
  { key: 'name', label: 'Character', rowHeader: true },
  { key: 'work', label: 'Work', cell: 'progress', sortable: true },
]);

const row = (id, work) => ({ id, name: `Character ${id}`, work, data: { 'data-row-id': id } });

const mountTable = (rows, extra = {}) =>
  harness.mount({ columns: COLUMNS, rows, rowKey: 'id', heading: 'Tracking', ...extra });

const rowKeys = (target) =>
  [...target.querySelectorAll(':scope tbody > tr')].map((tr) => tr.getAttribute('data-row-id'));
const barsIn = (target) => [...target.querySelectorAll('[data-data-table-progress-bar]')];
const trackOf = (barNode) => barNode.querySelector('[role="progressbar"]');
const fillOf = (barNode) => trackOf(barNode).querySelector('.fab-fill-bar-fill');

describe('the progress cell model', () => {
  it('clamps each value to 0..1, rounds its percent and drops a bar with no label', () => {
    const { bars, more } = cells.progressCell({
      bars: [bar('Under', -2), bar('Over', 4), bar('Half', 0.5), bar('  ', 0.9), null, 'x'],
    });
    assert.deepEqual(
      bars.map(({ label, value, percent }) => [label, value, percent]),
      [
        ['Under', 0, 0],
        ['Over', 1, 100],
        ['Half', 0.5, 50],
      ]
    );
    assert.equal(more, 0);
  });

  it('draws three bars and counts every other as more, beside the caller’s own more', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((label) => bar(label, 0.1));
    assert.deepEqual(
      cells.progressCell({ bars: five }).bars.map(({ label }) => label),
      ['a', 'b', 'c']
    );
    assert.equal(cells.progressCell({ bars: five }).more, 2);
    assert.equal(cells.progressCell({ bars: five.slice(0, 3), more: 4 }).more, 4);
    assert.equal(cells.progressCell({ bars: five, more: 4 }).more, 6);
    for (const more of [-1, 1.5, '2', NaN, null]) {
      assert.equal(cells.progressCell({ bars: five.slice(0, 1), more }).more, 0, String(more));
    }
  });

  it('keeps a FillBar tone and blanks any other', () => {
    const { bars } = cells.progressCell({
      bars: [bar('a', 0.2, 'info'), bar('b', 0.2, 'ember'), bar('c', 0.2)],
    });
    assert.deepEqual(
      bars.map(({ tone }) => tone),
      ['info', '', '']
    );
  });

  it('draws nothing for a value that is not a progress value', () => {
    for (const value of [undefined, null, 4, 'x', {}, { bars: 'x' }, { bars: [] }]) {
      assert.deepEqual(cells.progressCell(value), { bars: [], more: 0 });
    }
  });

  it('sorts by the mean of every bar, the undrawn ones too, and 0 for none', () => {
    assert.equal(cells.progressMean({ bars: [bar('a', 1), bar('b', 0.5)] }), 0.75);
    assert.equal(
      cells.progressMean({ bars: [bar('a', 1), bar('b', 1), bar('c', 1), bar('d', 0)] }),
      0.75
    );
    assert.equal(cells.progressMean({ bars: [bar('a', 3)] }), 1);
    assert.equal(cells.progressMean({ bars: [] }), 0);
    assert.equal(cells.progressMean(undefined), 0);
  });

  it('names progress among the cell kinds', () => {
    assert.ok(cells.CELL_KINDS.includes('progress'));
    assert.equal(cells.cellKind({ cell: 'progress' }), 'progress');
  });
});

describe('the DataTable progress cell', () => {
  it('draws one compact bar a task, each a progressbar named by its label', async () => {
    const target = await mountTable([
      row('a', { bars: [bar('Tend the Herb Garden', 0.62, 'accent'), bar('Forge blades', 1)] }),
    ]);
    const bars = barsIn(target);
    assert.equal(bars.length, 2);
    const [first, second] = bars.map(trackOf);
    assert.equal(first.getAttribute('aria-label'), 'Tend the Herb Garden');
    assert.equal(second.getAttribute('aria-label'), 'Forge blades');
    assert.deepEqual(
      [first, second].map((track) => [
        track.getAttribute('aria-valuemin'),
        track.getAttribute('aria-valuemax'),
        track.getAttribute('aria-valuenow'),
      ]),
      [
        ['0', '100', '62'],
        ['0', '100', '100'],
      ]
    );
    assert.ok(first.classList.contains('is-sm'), 'a compact FillBar');
  });

  it('paints each fill at its value in its tone', async () => {
    const target = await mountTable([
      row('a', { bars: [bar('One', 0.25, 'info'), bar('Two', 0.8), bar('Three', 1, 'success')] }),
    ]);
    const bars = barsIn(target);
    assert.deepEqual(
      bars.map((node) => fillOf(node).getAttribute('style')),
      ['width: 25%;', 'width: 80%;', 'width: 100%;']
    );
    assert.deepEqual(
      bars.map((node) => trackOf(node).getAttribute('data-fill-bar-tone')),
      ['info', 'success', 'success']
    );
  });

  it('hides the percent figure from assistive technology and names the label for sight', async () => {
    const target = await mountTable([row('a', { bars: [bar('Long task name', 0.4)] })]);
    const [node] = barsIn(target);
    assert.equal(
      node.querySelector('.fabricate-data-table-progress-figure').getAttribute('aria-hidden'),
      'true'
    );
    assert.equal(
      node.querySelector('.fabricate-data-table-progress-label').getAttribute('title'),
      'Long task name'
    );
  });

  it('draws three bars and counts the rest as more, from the caller’s count and the extras', async () => {
    const four = ['a', 'b', 'c', 'd'].map((label) => bar(label, 0.5));
    const target = await mountTable([
      row('a', { bars: four.slice(0, 3), more: 2 }),
      row('b', { bars: four }),
      row('c', { bars: four.slice(0, 2) }),
    ]);
    const lines = [...target.querySelectorAll(':scope tbody > tr')].map((tr) => ({
      bars: tr.querySelectorAll('[data-data-table-progress-bar]').length,
      more: tr
        .querySelector('[data-data-table-progress-more]')
        ?.getAttribute('data-data-table-progress-more'),
    }));
    assert.deepEqual(lines, [
      { bars: 3, more: '2' },
      { bars: 3, more: '1' },
      { bars: 2, more: undefined },
    ]);
  });

  it('draws no bar and no more line for a row with nothing underway', async () => {
    const target = await mountTable([row('a', { bars: [] }), row('b', undefined)]);
    assert.equal(barsIn(target).length, 0);
    assert.equal(target.querySelectorAll('[data-data-table-progress-more]').length, 0);
    assert.equal(target.querySelectorAll('[data-data-table-progress]').length, 2);
  });

  it('words the more line from the column’s moreTemplate, with its count', async () => {
    const columns = [COLUMNS[0], { ...COLUMNS[1], moreTemplate: '{count} de plus' }];
    const target = await mountTable([row('a', { bars: [bar('a', 0.1)], more: 7 })], { columns });
    const more = target.querySelector('[data-data-table-progress-more]');
    assert.equal(more.getAttribute('data-data-table-progress-more'), '7');
    assert.ok(more.textContent.startsWith('7'), 'the template places the count');
  });

  it('keeps the row’s own selection and actions behaviour', async () => {
    const picked = [];
    const target = await mountTable([row('a', { bars: [bar('a', 0.1)] })], {
      onSelectRow: (selected) => {
        picked.push(selected.id);
      },
    });
    target.querySelector('[data-data-table-progress-bar]').click();
    assert.deepEqual(picked, ['a']);
  });
});

describe('a sortable progress column', () => {
  const ROWS = [
    row('low', { bars: [bar('a', 0.1), bar('b', 0.2)] }),
    row('high', { bars: [bar('a', 1), bar('b', 0.8)] }),
    row('none', { bars: [] }),
    row('mid', { bars: [bar('a', 0.5), bar('b', 0.5), bar('c', 0.5), bar('d', 0.5)] }),
  ];
  const ordered = (dir) =>
    ROWS.toSorted(
      (left, right) =>
        (cells.progressMean(left.work) - cells.progressMean(right.work)) * (dir === 'asc' ? 1 : -1)
    );

  it('writes aria-sort and a sort button on the column while onSort is passed', async () => {
    const calls = [];
    const target = await mountTable(ordered('desc'), {
      sort: { key: 'work', dir: 'desc' },
      onSort: (next) => {
        calls.push(next);
      },
    });
    const head = target.querySelectorAll(':scope thead th')[1];
    assert.equal(head.getAttribute('aria-sort'), 'descending');
    head.querySelector('button').click();
    assert.deepEqual(calls, [{ key: 'work', dir: 'asc' }]);
  });

  it('lists the rows in the order of their mean, either way', async () => {
    const down = await mountTable(ordered('desc'), { sort: { key: 'work', dir: 'desc' } });
    assert.deepEqual(rowKeys(down), ['high', 'mid', 'low', 'none']);
    harness.remount();
    const up = await mountTable(ordered('asc'), { sort: { key: 'work', dir: 'asc' } });
    assert.deepEqual(rowKeys(up), ['none', 'low', 'mid', 'high']);
  });
});
