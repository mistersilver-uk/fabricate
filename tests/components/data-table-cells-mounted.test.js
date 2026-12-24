/**
 * The library's `<DataTable>` declarative cells on Fabricate's real Svelte runtime: chip, figure
 * and actions cells, each action's id under the stem, its button and rung, the arguments its press
 * hands `onCellAction`, the focusable unavailable action and its reason, an action press or focus
 * that never selects the row, a row's own `tone`, a string `rowKey`, an actions header's name, a
 * sortable header's order description and the pager copy forwarded from `paginationLabels`.
 * Limit: happy-dom lays out nothing, so the 28px rung is the rendered Chromium suite's.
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
  tmpPrefix: 'fabricate-data-table-cells-',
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

/** A call recorder: `calls` holds each call's arguments. */
function recorder() {
  const calls = [];
  return {
    calls,
    record: (...args) => {
      calls.push(args);
    },
  };
}

const RELEASE = Object.freeze({ id: 'release', label: 'Release', icon: 'fas fa-unlock' });
const RENEW = Object.freeze({ id: 'renew', label: 'Renew' });
const HELD = Object.freeze({
  id: 'transfer',
  label: 'Transfer',
  icon: 'fas fa-right-left',
  disabled: true,
  disabledReason: 'Only the holder can transfer a claim.',
});

const COLUMNS = Object.freeze([
  { key: 'name', label: 'Claim', rowHeader: true },
  { key: 'standing', label: 'Standing', cell: 'chip' },
  { key: 'yield', label: 'Yield', cell: 'figure' },
  { key: 'actions', label: '', cell: 'actions' },
]);

const claim = (id, overrides = {}) => ({
  id,
  name: `Claim ${id}`,
  standing: { text: 'Held', tone: 'positive', icon: 'fas fa-flag' },
  yield: '1,240',
  actions: [RELEASE, RENEW, HELD],
  ...overrides,
});

/** A table over `rows`, its two row callbacks recorded, with `extra` props. */
async function mountTable(rows, extra = {}) {
  const action = recorder();
  const select = recorder();
  const target = await harness.mount({
    columns: COLUMNS,
    rows,
    rowKey: 'id',
    heading: 'Claims',
    idStem: 'claims',
    onCellAction: action.record,
    onSelectRow: select.record,
    ...extra,
  });
  return { target, actions: action.calls, selections: select.calls };
}

const rowOf = (target, index) => target.querySelectorAll(':scope tbody > tr')[index];
/** The texts of the elements `element`'s `aria-describedby` names, in order. */
const descriptions = (element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => element.ownerDocument.querySelector(`[id="${id}"]`)?.textContent.trim());
const actionsIn = (row) => [
  ...row.querySelectorAll(':scope .fabricate-data-table-actions > button'),
];

describe('the DataTable action ids', () => {
  it('joins the stem, the encoded row key and the encoded action id, each a valid selector', async () => {
    const keys = ['a.b', 'a_2Eb', '7f9c1e2a.4b6d-8e0f'];
    const { target } = await mountTable(keys.map((key) => claim(key)));
    const ids = keys.flatMap((key, index) =>
      actionsIn(rowOf(target, index)).map((button) => button.id)
    );
    assert.equal(new Set(ids).size, ids.length, 'no two actions share an id');
    for (const id of ids) {
      assert.match(id, /^claims-[A-Za-z0-9_]+-[A-Za-z0-9_]+$/u);
      assert.equal(target.querySelector(`#${id}`)?.id, id, `${id} is a selector as written`);
    }
    assert.equal(ids[0], cells.actionElementId('claims', 'a.b', 'release'));
  });

  it('keeps the collision pair apart, the dot and the underscore each escaped', () => {
    assert.equal(cells.encodeIdPart('a.b'), 'a_2Eb');
    assert.equal(cells.encodeIdPart('a_2Eb'), 'a_5F2Eb');
    assert.equal(cells.encodeIdPart('ä'), '_C3_A4', 'a character escapes byte by byte');
    assert.equal(cells.encodeIdPart(7), '7', 'a numeric key encodes its digits');
    assert.equal(cells.encodeIdPart('a\tb'), 'a_09b', 'a byte under 16 keeps two digits');
  });

  it('falls back to an instance stem when idStem is blank', async () => {
    const { target } = await mountTable([claim('r1')], { idStem: '' });
    const [button] = actionsIn(rowOf(target, 0));
    assert.ok(button.id.endsWith('-r1-release'), button.id);
    assert.ok(!button.id.startsWith('claims-'), button.id);
  });
});

describe('the DataTable cell model', () => {
  it('draws any cell kind it does not know as text', () => {
    for (const kind of cells.CELL_KINDS) assert.equal(cells.cellKind({ cell: kind }), kind);
    for (const cell of ['bogus', 'Chip', 'toString', undefined]) {
      assert.equal(cells.cellKind({ cell }), 'text', String(cell));
    }
  });

  it('trims a chip’s glyph, so a blank one draws none', () => {
    assert.equal(cells.chipCell({ text: 'Held', icon: '  fas fa-lock ' }).icon, 'fas fa-lock');
    assert.equal(cells.chipCell({ text: 'Held', icon: ' '.repeat(3) }).icon, '');
    assert.equal(cells.chipCell({ text: 'Held', icon: 7 }).icon, '');
  });

  it('reads a figure from a string or a number only', () => {
    assert.equal(cells.figureCell(86), '86');
    assert.equal(cells.figureCell('1,240'), '1,240');
    for (const value of [true, {}, ['1'], null, undefined]) {
      assert.equal(cells.figureCell(value), '', String(value));
    }
  });

  it('disables an action only for disabled true, and keeps its reason only then', () => {
    const [held, loose, open] = cells.actionsCell([
      { id: 'a', label: 'A', disabled: true, disabledReason: 'Why' },
      { id: 'b', label: 'B', disabled: 'yes', disabledReason: 'Why' },
      { id: 'c', label: 'C', disabledReason: 'Why' },
    ]);
    assert.deepEqual([held.disabled, held.disabledReason], [true, 'Why']);
    assert.deepEqual([loose.disabled, loose.disabledReason], [false, '']);
    assert.deepEqual([open.disabled, open.disabledReason], [false, '']);
  });

  it('drops an action given as an array, and reads a glyph or role only from a string', () => {
    const listed = Object.assign(['x'], { id: 'a', label: 'A' });
    const [action, ...rest] = cells.actionsCell([
      listed,
      { id: 'b', label: 'B', icon: { name: 'x' }, role: 3 },
    ]);
    assert.equal(rest.length, 0, 'the array is dropped');
    assert.deepEqual([action.id, action.icon, action.role], ['b', '', '']);
  });

  it('drops a later action whose id’s text form repeats, so 7 and its string are one', () => {
    const kept = cells.actionsCell([
      { id: 7, label: 'A' },
      { id: '7', label: 'B' },
      { id: 'x', label: 'C' },
      { id: 'x', label: 'D' },
      { id: 'y', label: 'E' },
    ]);
    assert.deepEqual(
      kept.map((action) => [action.id, action.label]),
      [
        [7, 'A'],
        ['x', 'C'],
        ['y', 'E'],
      ]
    );
  });

  it('drops an action whose id is whitespace alone, or neither a string nor a number', () => {
    assert.deepEqual(
      cells
        .actionsCell([
          { id: ' ', label: 'A' },
          { id: true, label: 'B' },
          { id: 0, label: 'C' },
        ])
        .map((action) => action.id),
      [0]
    );
  });

  it('encodes two characters outside the basic plane apart, byte by byte', () => {
    assert.notEqual(cells.encodeIdPart('😀'), cells.encodeIdPart('😁'));
    assert.match(cells.encodeIdPart('😀'), /^(_[0-9A-F]{2}){4}$/);
  });

  it('sets each row’s data from the attributes over what the row already holds', () => {
    const rows = [{ id: 'r1', data: { 'data-kept': 'k', 'data-row': 'old' } }];
    const [row] = cells.withRowData(rows, (each, index) => ({ 'data-row': `${each.id}:${index}` }));
    assert.deepEqual(row.data, { 'data-kept': 'k', 'data-row': 'r1:0' });
    assert.notEqual(row, rows[0], 'a shallow copy');
    assert.equal(rows[0].data['data-row'], 'old', 'the passed row is unchanged');
  });
});

describe('the DataTable action buttons', () => {
  it('draws an icon action as a 28px IconButton named by its label, and a worded one as a 28px Button', async () => {
    const { target } = await mountTable([claim('r1')]);
    const [icon, worded] = actionsIn(rowOf(target, 0));
    assert.ok(icon.classList.contains('fabricate-icon-button'));
    assert.ok(icon.classList.contains('is-size-28'));
    assert.equal(icon.getAttribute('aria-label'), RELEASE.label);
    assert.ok(worded.classList.contains('fabricate-button'));
    assert.ok(worded.classList.contains('is-size-28'));
    assert.equal(worded.textContent.trim(), RENEW.label);
  });

  it('hands onCellAction the row key and the action id, and nothing else', async () => {
    const { target, actions } = await mountTable([claim('r1'), claim('r2')]);
    actionsIn(rowOf(target, 1))[1].click();
    assert.deepEqual(actions, [['r2', 'renew']]);
  });

  it('keeps an unavailable action focusable, describes it by its reason and calls nothing', async () => {
    const { target, actions } = await mountTable([claim('r1')]);
    const held = actionsIn(rowOf(target, 0))[2];
    assert.equal(held.disabled, false, 'never the disabled attribute');
    assert.equal(held.getAttribute('aria-disabled'), 'true');
    assert.ok(held.classList.contains('is-unavailable'));
    held.focus();
    assert.ok(target.ownerDocument.activeElement === held, 'it takes focus');
    assert.deepEqual(descriptions(held), ['Claim r1', HELD.disabledReason]);
    const tip = held.getAttribute('data-tooltip-text');
    assert.ok(tip.startsWith(HELD.label), 'its name leads its tooltip');
    assert.ok(tip.endsWith(HELD.disabledReason), 'its reason follows');
    held.click();
    assert.deepEqual(actions, []);
  });

  it('draws an available action with no reason and no aria-disabled, described by its row alone', async () => {
    const { target } = await mountTable([claim('r1')]);
    const [icon] = actionsIn(rowOf(target, 0));
    assert.equal(icon.getAttribute('aria-disabled'), null);
    assert.deepEqual(descriptions(icon), ['Claim r1']);
    assert.equal(icon.getAttribute('data-tooltip-text'), RELEASE.label);
    assert.ok(!icon.classList.contains('is-unavailable'));
  });

  it('describes an available action by its description, and an unavailable one by its reason first', async () => {
    const OPEN = { ...RENEW, description: 'Opens the claim ledger.' };
    const SPARE = { id: 'spare', label: 'Spare', disabled: true, description: 'Spares the claim.' };
    const WHY = { ...HELD, description: 'Moves the claim.' };
    const { target } = await mountTable([claim('r1', { actions: [OPEN, SPARE, WHY] })]);
    const [open, spare, held] = actionsIn(rowOf(target, 0));
    assert.deepEqual(descriptions(open), ['Claim r1', OPEN.description]);
    assert.equal(open.getAttribute('aria-disabled'), null, 'a description leaves it available');
    assert.deepEqual(descriptions(spare), ['Claim r1', SPARE.description]);
    assert.deepEqual(descriptions(held), ['Claim r1', HELD.disabledReason]);
    assert.equal(cells.actionsCell([{ id: 'a', label: 'A', description: ' ' }])[0].description, '');
  });

  it('hands over a key from the rowKey function and a numeric action id, each as passed', async () => {
    const rows = [{ ...claim('r1'), n: 7, actions: [{ id: 3, label: 'Survey' }] }];
    const { target, actions } = await mountTable(rows, { rowKey: (row) => row.n });
    const [survey] = actionsIn(rowOf(target, 0));
    assert.equal(survey.id, 'claims-7-3');
    survey.click();
    assert.deepEqual(actions, [[7, 3]]);
  });

  it('drops an action with no id or no label', async () => {
    const { target } = await mountTable([
      claim('r1', { actions: [RELEASE, { label: 'Nameless' }, { id: 'blank', label: ' ' }] }),
    ]);
    assert.deepEqual(
      actionsIn(rowOf(target, 0)).map((button) => button.id),
      ['claims-r1-release']
    );
  });
});

describe('the DataTable row selection beside actions', () => {
  it('selects a row by a press on a plain cell, handing the row', async () => {
    const rows = [claim('r1')];
    const { target, selections } = await mountTable(rows);
    rowOf(target, 0).querySelector('th').click();
    assert.equal(selections.length, 1);
    assert.equal(selections[0].length, 1, 'one argument');
    assert.equal(selections[0][0].id, 'r1');
  });

  it('never selects a row by a press or by focus inside its actions cell', async () => {
    const { target, selections, actions } = await mountTable([claim('r1')]);
    const [icon, worded, held] = actionsIn(rowOf(target, 0));
    icon.click();
    worded.click();
    held.click();
    held.focus();
    assert.deepEqual(selections, []);
    assert.equal(actions.length, 2);
  });

  it('selects a row by focus entering it outside its actions cell', async () => {
    const { target, selections } = await mountTable([claim('r1')]);
    const row = rowOf(target, 0);
    row.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    assert.equal(selections.length, 1);
  });

  it('reads a string rowKey as the field naming each row', async () => {
    const { target } = await mountTable([claim('r1'), claim('r2')], { selectedKey: 'r2' });
    assert.ok(rowOf(target, 1).classList.contains('is-selected'));
    assert.ok(!rowOf(target, 0).classList.contains('is-selected'));
  });
});

describe('the DataTable chip and figure cells', () => {
  it('draws a chip on a published tone with its glyph, and a withheld tone untoned', async () => {
    const { target } = await mountTable([
      claim('r1'),
      claim('r2', { standing: { text: 'Lapsed', tone: 'muted' } }),
      claim('r3', { standing: 'Open' }),
    ]);
    const chipIn = (index) =>
      rowOf(target, index).querySelector(':scope .fabricate-data-table-cell .manager-chip');
    assert.ok(chipIn(0).classList.contains('is-positive'));
    assert.ok(chipIn(0).querySelector('i.fa-flag'));
    assert.ok(!chipIn(1).classList.contains('is-muted'), 'a withheld tone draws untoned');
    assert.equal(chipIn(2).textContent.trim(), 'Open', 'a string chip is its text');
  });

  it('draws no chip for an empty value', async () => {
    const { target } = await mountTable([claim('r1', { standing: null })]);
    assert.ok(rowOf(target, 0).querySelector('.manager-chip') === null, 'no chip');
  });

  it('draws a figure end-aligned in the mono face, as passed', async () => {
    const { target } = await mountTable([claim('r1')]);
    const figure = rowOf(target, 0).querySelectorAll('td')[1];
    assert.ok(figure.classList.contains('is-mono'));
    assert.ok(figure.classList.contains('is-align-end'));
    assert.equal(figure.textContent.trim(), '1,240');
  });

  it('draws every chip tone the module offers as Chip’s own tone, which drops any it lacks', async () => {
    const rows = cells.CHIP_CELL_TONES.map((tone) =>
      claim(tone, { standing: { text: tone, tone } })
    );
    const { target } = await mountTable(rows);
    for (const [index, tone] of cells.CHIP_CELL_TONES.entries()) {
      const chip = rowOf(target, index).querySelector(':scope .manager-chip');
      assert.ok(chip.classList.contains(`is-${tone}`), tone);
    }
  });

  it('draws an array of chips as one run in order, and a single chip bare as before', async () => {
    const run = ['Ingotwort', { text: 'Ember salt', tone: 'accent' }, ' ', { text: 'Ash' }];
    const { target } = await mountTable([claim('r1', { standing: run }), claim('r2')]);
    const runIn = (index) =>
      rowOf(target, index).querySelector(
        ':scope .fabricate-data-table-cell .fabricate-data-table-chips'
      );
    const chips = [...runIn(0).querySelectorAll(':scope > .manager-chip')];
    assert.deepEqual(
      chips.map((chip) => chip.textContent.trim()),
      ['Ingotwort', run[1].text, run[3].text],
      'a chip that draws nothing is dropped'
    );
    assert.ok(chips[1].classList.contains('is-accent'));
    assert.ok(
      chips.every((chip) => chip.classList.contains('is-row')),
      'each is a row chip'
    );
    assert.ok(!runIn(1), 'one chip draws no run');
    assert.equal(rowOf(target, 1).querySelectorAll('.manager-chip').length, 1);
  });

  it('draws a text cell’s chip run after its words', async () => {
    const name = { text: 'Ashfall', chip: [{ text: 'Held', tone: 'positive' }, 'Group'] };
    const { target } = await mountTable([claim('r1', { name })]);
    const pair = rowOf(target, 0).querySelector(':scope .fabricate-data-table-text-chip');
    const run = pair.querySelector(':scope > .fabricate-data-table-chips');
    assert.equal(pair.firstChild.textContent, name.text, 'the words come first');
    assert.equal(run.querySelectorAll(':scope > .manager-chip').length, 2);
  });

  it('reads a chip run item by item, and any other value as one chip', () => {
    assert.deepEqual(cells.chipsCell(['a', null, { text: 'b', tone: 'info' }]), [
      cells.chipCell('a'),
      cells.chipCell({ text: 'b', tone: 'info' }),
    ]);
    assert.deepEqual(cells.chipsCell('a'), [cells.chipCell('a')]);
    for (const value of [null, undefined, ' ', [], [' ']]) {
      assert.deepEqual(cells.chipsCell(value), [], String(value));
    }
  });

  it('reads a chip’s text from a string or a number, and a tone only from its list', () => {
    assert.equal(cells.chipCell({ text: 'x', tone: 'muted' }).tone, '');
    assert.equal(cells.chipCell({ text: ' ' }), null);
    assert.equal(
      cells.chipCell({ text: '', icon: 'fas fa-flag' }),
      null,
      'a glyph alone names nothing'
    );
    assert.deepEqual(cells.chipCell(3), { text: '3', tone: '', icon: '' });
  });
});

describe('the DataTable headers and copy', () => {
  it('names an unlabelled actions header by actionsLabel', async () => {
    const { target } = await mountTable([claim('r1')], { actionsLabel: 'Claim actions' });
    const head = target.querySelectorAll(':scope thead th')[3];
    assert.equal(head.getAttribute('aria-label'), 'Claim actions');
  });

  it('names an unlabelled actions header by Fabricate’s own word with no actionsLabel', async () => {
    const { target } = await mountTable([claim('r1')]);
    const head = target.querySelectorAll(':scope thead th')[3];
    assert.ok(head.getAttribute('aria-label')?.trim(), 'the header is named');
  });

  it('describes a sortable header by the order its press applies, only where sortLabels says', async () => {
    const labels = { ascending: 'Sorts A to Z', descending: 'Sorts Z to A' };
    const sortable = COLUMNS.map((column, index) =>
      index === 0 ? { ...column, sortable: true } : column
    );
    const sorts = recorder();
    const { target } = await mountTable([claim('r1')], {
      columns: sortable,
      sort: { key: 'name', dir: 'asc' },
      onSort: sorts.record,
      sortLabels: labels,
    });
    const button = target.querySelector('.fabricate-data-table-sort');
    const described = target.ownerDocument.querySelector(
      `[id="${button.getAttribute('aria-describedby')}"]`
    );
    assert.equal(described.textContent, labels.descending);
    button.click();
    assert.deepEqual(sorts.calls, [[{ key: 'name', dir: 'desc' }]]);
    harness.remount();
    const bare = await mountTable([claim('r1')], { columns: sortable, onSort: sorts.record });
    const plain = bare.target.querySelector('.fabricate-data-table-sort');
    assert.equal(plain.getAttribute('aria-describedby'), null);
  });

  it('writes a row’s own tone, and nothing for a tone outside the two', async () => {
    const { target } = await mountTable([
      claim('r1', { tone: 'danger' }),
      claim('r2', { tone: 'info' }),
      claim('r3', { tone: 'warning' }),
    ]);
    assert.ok(rowOf(target, 0).classList.contains('is-tone-danger'));
    assert.ok(rowOf(target, 1).classList.contains('is-tone-info'));
    assert.ok([...rowOf(target, 2).classList].every((name) => !name.startsWith('is-tone-')));
  });

  it('forwards every pager word paginationLabels holds', async () => {
    const labels = {
      ariaLabel: 'Claim pages',
      navLabel: 'Claim page navigation',
      perPageAriaLabel: 'Claims per page',
      previousLabel: 'Earlier claims',
      nextLabel: 'Later claims',
      perPageLabel: 'Per page',
      rangeTemplate: '{first}–{last} of {total} claims',
      pageTemplate: 'Sheet {page} of {total}',
    };
    const { target } = await mountTable([claim('r1'), claim('r2')], {
      count: 12,
      perPage: 2,
      perPageOptions: [2, 4],
      paginationLabels: labels,
    });
    const pager = target.querySelector('.fabricate-pagination');
    assert.equal(pager.getAttribute('aria-label'), labels.ariaLabel);
    assert.equal(pager.querySelector('nav').getAttribute('aria-label'), labels.navLabel);
    const names = [...pager.querySelectorAll(':scope nav button')].map((button) =>
      button.getAttribute('aria-label')
    );
    assert.deepEqual(names, [labels.previousLabel, labels.nextLabel]);
    assert.equal(
      pager.querySelector('[role="radiogroup"]').getAttribute('aria-label'),
      labels.perPageAriaLabel
    );
    assert.ok(pager.textContent.includes('1–2 of 12 claims'));
    assert.ok(pager.textContent.includes('Sheet 1 of 6'));
  });
});

describe('the DataTable drawn callback', () => {
  /** A recorder of each `onRowsDrawn` call, with how many rows the document held as it ran. */
  function drawnRecorder() {
    const calls = [];
    const record = (keys) => {
      const drawn = harness.target?.querySelectorAll(':scope tbody > tr.fabricate-data-table-row');
      calls.push({ keys, drawn: drawn?.length ?? 0 });
    };
    return { calls, record };
  }
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  it('reports every drawn row once per mount, after the rows are in the document', async () => {
    const { calls, record } = drawnRecorder();
    await mountTable([claim('b'), claim('a')], { onRowsDrawn: record });
    await settle();
    assert.deepEqual(calls, [{ keys: ['b', 'a'], drawn: 2 }]);
  });

  it('reports once per update that changes the drawn keys, and not for one that keeps them', async () => {
    const { calls, record } = drawnRecorder();
    await mountTable([claim('a')], { onRowsDrawn: record });
    await harness.setProps({ heading: 'Held claims' });
    await harness.setProps({ rows: [claim('a', { yield: '9' })] });
    await settle();
    assert.equal(calls.length, 1, 'the same keys in the same order report nothing');
    await harness.setProps({ rows: [claim('a'), claim('c')] });
    await settle();
    assert.deepEqual(calls.at(-1), { keys: ['a', 'c'], drawn: 2 });
    await harness.setProps({ loading: true });
    await settle();
    assert.deepEqual(calls.at(-1), { keys: [], drawn: 0 }, 'a loading table draws no rows');
    assert.equal(calls.length, 3);
  });

  it('reports keys from the rowKey function, as it returns them', async () => {
    const { calls, record } = drawnRecorder();
    await mountTable([{ ...claim('r1'), n: 7 }], { rowKey: (row) => row.n, onRowsDrawn: record });
    await settle();
    assert.deepEqual(calls[0].keys, [7]);
  });

  it('runs no pending call after the table is destroyed', async () => {
    const { calls, record } = drawnRecorder();
    await mountTable([claim('a')], { onRowsDrawn: record });
    // The update draws and queues its call synchronously; the destroy lands before it runs.
    const updating = harness.setProps({ rows: [claim('b')] });
    harness.remount();
    await updating;
    await settle();
    assert.deepEqual(
      calls.map(({ keys }) => keys),
      [['a']]
    );
  });

  it('drops a call cancelled before it ran, and reports keys again only once they differ', async () => {
    const calls = [];
    const record = (keys) => {
      calls.push(keys);
    };
    const report = cells.rowsDrawnReporter();
    report(record, () => ['a'])();
    report(record, () => ['b']);
    await settle();
    assert.equal(
      report(record, () => ['b']),
      undefined,
      'the keys last reported queue nothing'
    );
    report(record, () => ['b', 'a']);
    await settle();
    assert.deepEqual(calls, [['b'], ['b', 'a']]);
  });

  it('counts a number key and its text form as different keys', async () => {
    const calls = [];
    const record = (keys) => {
      calls.push(keys);
    };
    const report = cells.rowsDrawnReporter();
    report(record, () => [1]);
    await settle();
    report(record, () => ['1']);
    await settle();
    assert.deepEqual(calls, [[1], ['1']]);
  });

  it('reads no keys while no callback is passed, and reports them once one is', async () => {
    let read = 0;
    const keysOf = () => {
      read += 1;
      return ['a'];
    };
    const report = cells.rowsDrawnReporter();
    for (const none of [null, undefined, true]) assert.equal(report(none, keysOf), undefined);
    assert.equal(read, 0, 'no work without a function');
    const calls = [];
    report((keys) => {
      calls.push(keys);
    }, keysOf);
    await settle();
    assert.deepEqual(calls, [['a']]);
  });

  it('reports the rows then drawn when an update first passes the callback', async () => {
    const { calls, record } = drawnRecorder();
    await mountTable([claim('a'), claim('b')]);
    await harness.setProps({ onRowsDrawn: record });
    await settle();
    assert.deepEqual(calls, [{ keys: ['a', 'b'], drawn: 2 }]);
  });
});
