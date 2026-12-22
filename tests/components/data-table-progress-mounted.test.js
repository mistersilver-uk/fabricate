/**
 * The library's `<DataTable>` progress cell on Fabricate's real Svelte runtime: up to three compact
 * `FillBar`s, each a `progressbar` named by its label and carrying its value, the fill's width and
 * tone, the "+N more" line and its count, an empty value, the column's own `moreTemplate` and the
 * localized default, and a sortable column's header. Asserted by a hook, attribute or key, but the
 * wording of the more line, which is the thing the template and the localizer decide.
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

const MORE_KEY = 'FABRICATE.Common.DataTable.ProgressMore';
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
      assert.deepEqual(cells.progressCell(value), { bars: [], more: 0, empty: '' });
    }
  });

  it('rounds a percent to the nearest whole number, not down', () => {
    const { bars } = cells.progressCell({
      bars: [bar('half up', 0.625), bar('almost full', 0.996), bar('just over', 0.004)],
    });
    assert.deepEqual(
      bars.map(({ percent }) => percent),
      [63, 100, 0]
    );
  });

  it('reads empty as the caller’s text, blank when it is not one', () => {
    assert.equal(
      cells.progressCell({ bars: [], empty: 'Nothing underway' }).empty,
      'Nothing underway'
    );
    for (const empty of [undefined, null, '', '  ', {}]) {
      assert.equal(cells.progressCell({ bars: [], empty }).empty, '', String(empty));
    }
  });

  it('reads a bar’s tag as a label, an optional title and a chip tone, and drops one with no label', () => {
    const tags = (...tagged) =>
      cells
        .progressCell({ bars: tagged.map((tag) => ({ ...bar('a', 0.1), tag })) })
        .bars.map(({ tag }) => tag);
    assert.deepEqual(
      tags(
        { label: 'Group', title: 'Group activity', tone: 'info' },
        { label: 'Party', tone: 'ember' },
        { label: '  ', title: 'x' }
      ),
      [
        { label: 'Group', title: 'Group activity', tone: 'info' },
        { label: 'Party', title: '', tone: 'neutral' },
        null,
      ]
    );
    assert.deepEqual(tags('Group', undefined, null), [null, null, null]);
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
    assert.equal(first.hasAttribute('aria-label'), false, 'named by its label, not a copy of it');
    for (const [node, track] of [
      [bars[0], first],
      [bars[1], second],
    ]) {
      const label = node.querySelector('.fabricate-data-table-progress-label');
      assert.ok(label.id, 'the label span carries an id');
      assert.equal(track.getAttribute('aria-labelledby'), label.id);
    }
    assert.equal(
      new Set(bars.map((node) => trackOf(node).getAttribute('aria-labelledby'))).size,
      bars.length,
      'each bar names its own label'
    );
    assert.equal(
      bars[0].querySelector('.fabricate-data-table-progress-label').getAttribute('title'),
      'Tend the Herb Garden'
    );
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

  it('draws a bar’s tag as a list chip before its label, its title the tooltip, neutral unless toned', async () => {
    const target = await mountTable([
      row('a', {
        bars: [
          {
            ...bar('Brew winter ale', 0.4),
            tag: { label: 'Group', title: 'Group activity', tone: 'info' },
          },
          { ...bar('Rest', 0.8), tag: { label: 'Party' } },
          bar('Solo', 0.2),
        ],
      }),
    ]);
    const [grouped, untitled, plain] = barsIn(target);
    const chip = grouped.querySelector('[data-data-table-progress-tag]');
    assert.ok(chip.classList.contains('is-list'), 'the list density');
    assert.ok(chip.classList.contains('is-info'), 'the tag’s own tone');
    assert.ok(
      untitled.querySelector('[data-data-table-progress-tag]').classList.contains('is-neutral'),
      'neutral by default'
    );
    assert.equal(chip.getAttribute('title'), 'Group activity');
    const label = grouped.querySelector('.fabricate-data-table-progress-label');
    assert.ok(label.previousElementSibling === chip.parentElement, 'the label follows the chip');
    assert.equal(
      untitled.querySelector('[data-data-table-progress-tag]').hasAttribute('title'),
      false
    );
    assert.equal(plain.querySelectorAll('[data-data-table-progress-tag]').length, 0);
  });

  it('describes a tagged bar by its tag and title, and an untagged one by nothing', async () => {
    const target = await mountTable([
      row('a', {
        bars: [
          { ...bar('Brew winter ale', 0.4), tag: { label: 'Group', title: 'Group activity' } },
          { ...bar('Rest', 0.8), tag: { label: 'Party' } },
          bar('Solo', 0.2),
        ],
      }),
    ]);
    const [grouped, untitled, plain] = barsIn(target).map(trackOf);
    const describedBy = (track) => {
      const node = target.querySelector(`[id="${track.getAttribute('aria-describedby')}"]`);
      return node?.textContent.trim();
    };
    assert.equal(describedBy(grouped), 'Group: Group activity');
    assert.equal(describedBy(untitled), 'Party');
    assert.equal(plain.hasAttribute('aria-describedby'), false);
  });

  it('draws the empty text as one muted line when the cell draws and counts no bar, and only then', async () => {
    const target = await mountTable([
      row('idle', { bars: [], empty: 'Nothing underway' }),
      row('blank', { bars: [bar(' ', 0.5)], empty: 'Nothing underway' }),
      row('busy', { bars: [bar('Rest', 0.5)], empty: 'Nothing underway' }),
      row('none', { bars: [] }),
      row('counted', { bars: [], more: 2, empty: 'Nothing underway' }),
    ]);
    const lines = [...target.querySelectorAll(':scope tbody > tr')].map((tr) => ({
      empty: tr.querySelectorAll('[data-data-table-progress-empty]').length,
      note: tr
        .querySelector('[data-data-table-progress-empty]')
        ?.classList.contains('fabricate-data-table-progress-note'),
    }));
    assert.deepEqual(lines, [
      { empty: 1, note: true },
      { empty: 1, note: true },
      { empty: 0, note: undefined },
      { empty: 0, note: undefined },
      { empty: 0, note: undefined },
    ]);
    assert.equal(
      target.querySelector('[data-data-table-progress-empty]').textContent,
      'Nothing underway'
    );
  });

  it('draws no bar for a bar with a blank label, nor counts it as more', async () => {
    const target = await mountTable([
      row('a', { bars: [bar('', 0.5), bar(' '.repeat(3), 0.5), bar('Kept', 0.5)] }),
    ]);
    const bars = barsIn(target);
    assert.equal(bars.length, 1);
    assert.equal(target.querySelectorAll('[data-data-table-progress-more]').length, 0);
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

  it('words the more line from the localized default key when the column gives no template', async () => {
    const asked = [];
    const { localize } = globalThis.game.i18n;
    globalThis.game.i18n.localize = (key) => {
      asked.push(key);
      return key === MORE_KEY ? '{count} further' : key;
    };
    try {
      const target = await mountTable([row('a', { bars: [bar('a', 0.1)], more: 3 })]);
      assert.ok(asked.includes(MORE_KEY), 'the default is looked up under its key');
      const more = target.querySelector('[data-data-table-progress-more]');
      assert.equal(more.textContent, '3 further');
    } finally {
      globalThis.game.i18n.localize = localize;
    }
  });

  it('falls back to the localized default for a blank moreTemplate', async () => {
    const asked = [];
    const { localize } = globalThis.game.i18n;
    globalThis.game.i18n.localize = (key) => {
      asked.push(key);
      return key === MORE_KEY ? '{count} further' : key;
    };
    try {
      for (const moreTemplate of ['', ' '.repeat(3), 4, null]) {
        asked.length = 0;
        const columns = [COLUMNS[0], { ...COLUMNS[1], moreTemplate }];
        const target = await mountTable([row('a', { bars: [bar('a', 0.1)], more: 2 })], {
          columns,
        });
        assert.ok(asked.includes(MORE_KEY), `${JSON.stringify(moreTemplate)} falls back`);
        assert.equal(
          target.querySelector('[data-data-table-progress-more]').textContent,
          '2 further'
        );
        harness.remount();
      }
    } finally {
      globalThis.game.i18n.localize = localize;
    }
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
  it('writes aria-sort and a sort button on the column while onSort is passed', async () => {
    const calls = [];
    const target = await mountTable(
      [row('a', { bars: [bar('a', 1)] }), row('b', { bars: [bar('a', 0.1)] })],
      {
        sort: { key: 'work', dir: 'desc' },
        onSort: (next) => {
          calls.push(next);
        },
      }
    );
    const head = target.querySelectorAll(':scope thead th')[1];
    assert.equal(head.getAttribute('aria-sort'), 'descending');
    head.querySelector('button').click();
    assert.deepEqual(calls, [{ key: 'work', dir: 'asc' }]);
    assert.deepEqual(rowKeys(target), ['a', 'b'], 'the table lists the rows as it is given them');
  });
});
