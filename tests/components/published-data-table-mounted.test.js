/**
 * The published `DataTable` on Fabricate's real Svelte runtime, through a fresh seam registered
 * with the adapter's own table, with no localizer: the names its sort buttons, actions, arrows and
 * page sizes take, the arguments each of its five callbacks hands over, a row selected by a press
 * and by focus but never from an actions cell, a page turn and a size choice, its two slots, the
 * row `data` the seam reduces to its hooks, the drawn callback, the private props a mount refuses and the Fabricate
 * window root it requires. Asserted by hook and prop, never by English the table supplies.
 * Limit: happy-dom lays out nothing, so the table's look and its 28px action rung are the View
 * Lab's and the rendered Chromium suite's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { englishOf } from '../helpers/manager/managerLocalization.js';
import { recorder } from '../helpers/publishedComponentFakes.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  companionTarget,
  fabricateTarget,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const REFUSAL = 'Fabricate | published components: ';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-data-table-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let escaped;
let targets;
let handles;
let stopRecording;

const ui = () =>
  shippedSeam({
    ...seamParts,
    report: (...args) => {
      reports.push(args);
    },
  });

before(async () => {
  await harness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components };
  stopRecording = recordEscapes((error) => {
    escaped.push(error);
  });
});

after(() => {
  stopRecording();
  return harness.teardown();
});

beforeEach(() => {
  reports = [];
  escaped = [];
  targets = [];
  handles = [];
});

afterEach(() => {
  for (const handle of handles) handle.destroy();
  for (const shell of targets) shell.remove();
  assert.deepEqual(reports, [], 'the seam reported nothing');
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
});

const RELEASE = Object.freeze({ id: 'release', label: 'Release claim', icon: 'fas fa-unlock' });
const RENEW = Object.freeze({ id: 'renew', label: 'Renew' });
const HELD = Object.freeze({
  id: 'transfer',
  label: 'Transfer claim',
  icon: 'fas fa-right-left',
  disabled: true,
  disabledReason: 'Only the holder can transfer a claim.',
});
const COLUMNS = Object.freeze([
  { key: 'name', label: 'Claim', rowHeader: true, sortable: true },
  { key: 'standing', label: 'Standing', cell: 'chip' },
  { key: 'yield', label: 'Yield', cell: 'figure', sortable: true },
  { key: 'actions', label: '', cell: 'actions' },
]);
const PAGER = Object.freeze({
  ariaLabel: 'Claim pages',
  navLabel: 'Claim page navigation',
  previousLabel: 'Earlier claims',
  nextLabel: 'Later claims',
  perPageLabel: 'Per page',
  rangeTemplate: '{first}–{last} of {total} claims',
  pageTemplate: 'Sheet {page} of {total}',
});

const claim = (id, overrides = {}) => ({
  id,
  name: `Claim ${id}`,
  standing: { text: 'Held', tone: 'positive' },
  yield: '1,240',
  actions: [RELEASE, RENEW, HELD],
  ...overrides,
});

/** A table mounted with `props` over two claims, its five callbacks recorded. */
function mountTable(props = {}, target = fabricateTarget(targets)) {
  const calls = {
    sort: recorder(),
    page: recorder(),
    perPage: recorder(),
    select: recorder(),
    action: recorder(),
  };
  const all = {
    columns: COLUMNS,
    rows: [claim('r1'), claim('r2')],
    rowKey: 'id',
    heading: 'Claims',
    idStem: 'claims',
    sort: { key: 'name', dir: 'asc' },
    onSort: calls.sort.record,
    onPageChange: calls.page.record,
    onPerPageChange: calls.perPage.record,
    onSelectRow: calls.select.record,
    onCellAction: calls.action.record,
    ...props,
  };
  const handle = ui().mount('DataTable', { target, props: all });
  handles.push(handle);
  const recorded = Object.fromEntries(Object.entries(calls).map(([key, { calls: c }]) => [key, c]));
  return { target, handle, props: all, calls: recorded };
}

const rowsIn = (target) => [...target.querySelectorAll(':scope tbody > tr')];
const actionsIn = (row) => [
  ...row.querySelectorAll(':scope .fabricate-data-table-actions > button'),
];
/** The texts of the elements `element`'s `aria-describedby` names, in order. */
const descriptions = (element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => element.ownerDocument.querySelector(`[id="${id}"]`)?.textContent.trim());
/** Focus moved onto `element`, which fires `focusin` on its row as a browser's does. */
const focusIn = (element) => element.focus();

describe('the published DataTable names', () => {
  it('names each sort button by its column label and each action by its label', () => {
    const { target } = mountTable();
    const sorts = [...target.querySelectorAll('.fabricate-data-table-sort')];
    assert.deepEqual(
      sorts.map((button) => button.textContent.trim()),
      [COLUMNS[0].label, COLUMNS[2].label]
    );
    const [icon, worded, held] = actionsIn(rowsIn(target)[0]);
    assert.equal(icon.getAttribute('aria-label'), RELEASE.label);
    assert.equal(worded.textContent.trim(), RENEW.label);
    assert.equal(held.getAttribute('aria-label'), HELD.label);
  });

  it('names an unlabelled actions header by actionsLabel, and by Fabricate’s own word without it', () => {
    const named = mountTable({ actionsLabel: 'Claim actions' });
    const head = (target) => target.querySelectorAll(':scope thead th')[3];
    assert.equal(head(named.target).getAttribute('aria-label'), 'Claim actions');
    const bare = mountTable();
    assert.equal(
      head(bare.target).getAttribute('aria-label'),
      englishOf('FABRICATE.Common.DataTable.Actions')
    );
  });

  it('names the pager’s arrows by paginationLabels, and each page size by its numeral', () => {
    const { target } = mountTable({
      count: 12,
      perPage: 2,
      perPageOptions: [2, 4],
      paginationLabels: PAGER,
    });
    const pager = target.querySelector('.fabricate-pagination');
    assert.deepEqual(
      [...pager.querySelectorAll(':scope nav button')].map((button) =>
        button.getAttribute('aria-label')
      ),
      [PAGER.previousLabel, PAGER.nextLabel]
    );
    assert.deepEqual(
      [...pager.querySelectorAll('input[type="radio"]')].map((radio) =>
        radio.closest('label').textContent.trim()
      ),
      ['2', '4']
    );
  });

  it('describes a sortable header by sortLabels, the order its press applies', () => {
    const labels = { ascending: 'Sorts A to Z', descending: 'Sorts Z to A' };
    const { target } = mountTable({ sortLabels: labels });
    const [sorted, other] = target.querySelectorAll('.fabricate-data-table-sort');
    const description = (button) =>
      target.ownerDocument.querySelector(`[id="${button.getAttribute('aria-describedby')}"]`)
        ?.textContent;
    assert.equal(description(sorted), labels.descending);
    assert.equal(description(other), labels.ascending);
  });

  it('describes an unavailable action by its row header, then its reason, and keeps it focusable', () => {
    const { target } = mountTable();
    const held = actionsIn(rowsIn(target)[0])[2];
    assert.equal(held.getAttribute('aria-disabled'), 'true');
    assert.equal(held.disabled, false);
    assert.deepEqual(descriptions(held), ['Claim r1', HELD.disabledReason]);
  });

  it('describes each available action by its own row’s header cell alone', () => {
    const { target } = mountTable();
    for (const [index, row] of rowsIn(target).entries()) {
      const [icon, worded] = actionsIn(row);
      assert.deepEqual(descriptions(icon), [`Claim r${index + 1}`]);
      assert.deepEqual(descriptions(worded), [`Claim r${index + 1}`]);
    }
  });

  it('describes an action by no row header where no column is one', () => {
    const columns = COLUMNS.map((column) => ({ ...column, rowHeader: false }));
    const { target } = mountTable({ columns });
    const [icon, , held] = actionsIn(rowsIn(target)[0]);
    assert.equal(icon.getAttribute('aria-describedby'), null);
    assert.deepEqual(descriptions(held), [HELD.disabledReason]);
  });

  it('shows an icon action’s label as its tooltip, and an unavailable one’s label then its reason', () => {
    const { target } = mountTable();
    const [icon, worded, held] = actionsIn(rowsIn(target)[0]);
    assert.equal(icon.getAttribute('data-tooltip-text'), RELEASE.label);
    assert.equal(worded.getAttribute('data-tooltip-text'), null, 'a worded action draws its name');
    assert.equal(
      held.getAttribute('data-tooltip-text'),
      englishOf('FABRICATE.Common.DataTable.ActionTooltip', {
        name: HELD.label,
        reason: HELD.disabledReason,
      })
    );
  });

  it('names a labelled actions column’s header by its label, not by actionsLabel', () => {
    const columns = COLUMNS.map((column) =>
      column.cell === 'actions' ? { ...column, label: 'Manage' } : column
    );
    const { target } = mountTable({ columns, actionsLabel: 'Claim actions' });
    const head = target.querySelectorAll(':scope thead th')[3];
    assert.equal(head.getAttribute('aria-label'), null);
    assert.equal(head.textContent.trim(), 'Manage');
  });
});

describe('a worded unavailable action in the published DataTable', () => {
  const LAPSED = Object.freeze({
    id: 'renew',
    label: 'Renew',
    disabled: true,
    disabledReason: 'A lapsed claim cannot be renewed.',
  });

  it('writes aria-disabled, stays focusable, is described by its reason and calls nothing', async () => {
    const { target, calls } = mountTable({ rows: [claim('r1', { actions: [LAPSED] })] });
    const [renew] = actionsIn(rowsIn(target)[0]);
    assert.ok(renew.textContent.trim().startsWith(LAPSED.label));
    assert.equal(renew.getAttribute('aria-disabled'), 'true');
    assert.equal(renew.disabled, false);
    assert.notEqual(renew.tabIndex, -1);
    assert.deepEqual(descriptions(renew), ['Claim r1', LAPSED.disabledReason]);
    assert.equal(renew.getAttribute('data-tooltip-text'), LAPSED.disabledReason);
    renew.click();
    await settle();
    assert.deepEqual(calls.action, []);
  });
});

describe('the published DataTable callbacks', () => {
  it('hands onCellAction the row key and the action id, two arguments', async () => {
    const { target, calls } = mountTable();
    actionsIn(rowsIn(target)[1])[0].click();
    await settle();
    assert.deepEqual(calls.action, [['r2', 'release']]);
    actionsIn(rowsIn(target)[0])[2].click();
    await settle();
    assert.deepEqual(calls.action, [['r2', 'release']], 'an unavailable action calls nothing');
  });

  it('hands onSort one argument, the column key and the order a press applies', async () => {
    const { target, calls } = mountTable();
    const [sorted, other] = target.querySelectorAll('.fabricate-data-table-sort');
    sorted.click();
    other.click();
    await settle();
    assert.deepEqual(calls.sort, [[{ key: 'name', dir: 'desc' }], [{ key: 'yield', dir: 'asc' }]]);
  });

  it('hands a numeric row key and a numeric action id over as passed', async () => {
    const rows = [{ ...claim('r1'), id: 7, actions: [{ id: 3, label: 'Survey' }] }];
    const { target, calls } = mountTable({ rows });
    actionsIn(rowsIn(target)[0])[0].click();
    await settle();
    assert.deepEqual(calls.action, [[7, 3]]);
  });

  it('draws an action once where a later one repeats its id’s text form', () => {
    const actions = [
      { id: 7, label: 'Survey' },
      { id: '7', label: 'Survey again' },
      { id: 'x', label: 'Stake' },
      { id: 'x', label: 'Stake again' },
    ];
    const { target } = mountTable({ rows: [claim('r1', { actions })] });
    const buttons = actionsIn(rowsIn(target)[0]);
    assert.deepEqual(
      buttons.map((button) => button.textContent.trim()),
      ['Survey', 'Stake']
    );
    assert.equal(new Set(buttons.map((button) => button.id)).size, 2);
  });

  it('writes each action id under idStem, encoded and unique', () => {
    const { target } = mountTable({ rows: [claim('a.b'), claim('a_2Eb')] });
    const ids = rowsIn(target).flatMap((row) => actionsIn(row).map((button) => button.id));
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.equal(target.querySelector(`#${id}`)?.id, id);
  });
});

describe('the published DataTable selects a row', () => {
  it('hands onSelectRow one argument, the row, on a press or on focus entering it', async () => {
    const { target, calls } = mountTable();
    rowsIn(target)[0].querySelector('th').click();
    rowsIn(target)[1].dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await settle();
    assert.deepEqual(
      calls.select.map((args) => [args.length, args[0].id]),
      [
        [1, 'r1'],
        [1, 'r2'],
      ]
    );
  });

  it('selects nothing from a press or focus in an actions cell', async () => {
    const { target, calls } = mountTable();
    const [icon, , held] = actionsIn(rowsIn(target)[0]);
    icon.click();
    focusIn(held);
    await settle();
    assert.deepEqual(calls.select, []);
  });

  it('selects nothing from a press on an actions cell’s own padding', async () => {
    const { target, calls } = mountTable();
    rowsIn(target)[0].querySelector(':scope > .is-actions').click();
    await settle();
    assert.deepEqual(calls.select, []);
  });

  it('draws the row header as a button, the keyboard path to selection, carrying aria-current', async () => {
    const { target, handle, props, calls } = mountTable({ selectedKey: 'r2' });
    const picks = rowsIn(target).map((row) => row.querySelector(':scope > th > button'));
    assert.deepEqual(
      picks.map((button) => [button.type, button.textContent.trim()]),
      [
        ['button', 'Claim r1'],
        ['button', 'Claim r2'],
      ]
    );
    assert.deepEqual(
      picks.map((button) => button.getAttribute('aria-current')),
      [null, 'true']
    );
    focusIn(picks[0]);
    picks[0].click();
    await settle();
    assert.deepEqual(
      calls.select.map((args) => [args.length, args[0].id]),
      [
        [1, 'r1'],
        [1, 'r1'],
      ]
    );
    handle.update({ ...props, selectedKey: 'r1' });
    await settle();
    assert.deepEqual(
      picks.map((button) => button.getAttribute('aria-current')),
      ['true', null]
    );
  });

  it('draws the row header as its text where no onSelectRow is passed', () => {
    const { target } = mountTable({ onSelectRow: undefined });
    const header = rowsIn(target)[0].querySelector(':scope > th');
    assert.ok(header.querySelector('button') === null, 'no button');
    assert.equal(header.textContent.trim(), 'Claim r1');
  });

  it('draws the row selectedKey names as selected, keyed by the rowKey field', async () => {
    const { target, handle, props } = mountTable({ selectedKey: 'r2' });
    assert.deepEqual(
      rowsIn(target).map((row) => row.classList.contains('is-selected')),
      [false, true]
    );
    handle.update({ ...props, selectedKey: 'r1' });
    await settle();
    assert.deepEqual(
      rowsIn(target).map((row) => row.classList.contains('is-selected')),
      [true, false]
    );
  });
});

describe('a page turn in the published DataTable', () => {
  it('hands onPageChange the next index and onPerPageChange the size, one argument each', async () => {
    const { target, calls } = mountTable({
      count: 12,
      perPage: 2,
      perPageOptions: [2, 4],
      paginationLabels: PAGER,
    });
    const [, next] = target.querySelectorAll(':scope .fabricate-pagination nav button');
    next.click();
    await settle();
    assert.deepEqual(calls.page, [[1]]);
    const four = [
      ...target.querySelectorAll(':scope .fabricate-pagination input[type="radio"]'),
    ].find((radio) => radio.value === '4');
    four.click();
    await settle();
    assert.deepEqual(calls.perPage, [[4]]);
  });
});

describe('the published DataTable rows and states', () => {
  it('writes only a row’s data hooks on its row, and leaves the caller’s rows unchanged', () => {
    const data = { 'data-claim': 'r1', 'data-action': 'close', class: 'x', onclick: 'y' };
    const rows = [claim('r1', { data: { ...data, 'data-shape': { a: 1 } } }), claim('r2')];
    const { target, calls } = mountTable({ rows });
    const [row] = rowsIn(target);
    assert.equal(row.getAttribute('data-claim'), data['data-claim']);
    for (const name of ['data-action', 'data-shape', 'onclick']) {
      assert.ok(!row.hasAttribute(name), name);
    }
    assert.ok(!row.classList.contains('x'));
    assert.deepEqual(
      rows[0].data,
      { ...data, 'data-shape': { a: 1 } },
      'the caller’s row is untouched'
    );
    row.querySelector('td').click();
    assert.deepEqual(calls.select[0][0].data, { 'data-claim': data['data-claim'] });
  });

  it('reports a throw from onRowsDrawn as a callback failure, and still reports later rows', async () => {
    const drawn = [];
    const onRowsDrawn = (keys) => {
      drawn.push(keys);
      throw new Error('companion bug');
    };
    const { handle, props } = mountTable({ onRowsDrawn });
    await settle();
    assert.deepEqual(
      reports.map(([, name, key]) => [name, key]),
      [['DataTable', 'onRowsDrawn']]
    );
    handle.update({ ...props, rows: [claim('r3')] });
    await settle();
    assert.deepEqual(drawn, [['r1', 'r2'], ['r3']]);
    assert.equal(reports.length, 2);
    reports.length = 0;
  });

  it('reports the rows then drawn when an update first passes onRowsDrawn', async () => {
    const drawn = [];
    const { handle, props } = mountTable();
    await settle();
    handle.update({
      ...props,
      onRowsDrawn: (keys) => {
        drawn.push(keys);
      },
    });
    await settle();
    assert.deepEqual(drawn, [['r1', 'r2']]);
  });

  it('reports the drawn rows after the mount and after an update that changes them', async () => {
    const drawn = [];
    const onRowsDrawn = (keys) => {
      drawn.push({ keys, rows: rowsIn(target).length });
    };
    const { target, handle, props } = mountTable({ onRowsDrawn });
    assert.deepEqual(drawn, [], 'not while the mount draws');
    await settle();
    assert.deepEqual(drawn, [{ keys: ['r1', 'r2'], rows: 2 }]);
    handle.update({ ...props, selectedKey: 'r1' });
    await settle();
    assert.equal(drawn.length, 1, 'an update that keeps the rows reports nothing');
    handle.update({ ...props, rows: [claim('r3')] });
    assert.equal(drawn.length, 1, 'not while the update draws');
    await settle();
    assert.deepEqual(drawn.at(-1), { keys: ['r3'], rows: 1 });
  });

  it('writes a row’s tone, info or danger', () => {
    const { target } = mountTable({ rows: [claim('r1', { tone: 'danger' }), claim('r2')] });
    assert.ok(rowsIn(target)[0].classList.contains('is-tone-danger'));
    assert.ok([...rowsIn(target)[1].classList].every((name) => !name.startsWith('is-tone-')));
  });

  it('draws its empty state from icon, title and hint', () => {
    const empty = { icon: 'fas fa-flag', title: 'No claims yet.', hint: 'Stake one.' };
    const { target } = mountTable({ rows: [], empty });
    const status = target.querySelector('.fabricate-data-table-status');
    assert.ok(status.textContent.includes(empty.title));
    assert.ok(status.textContent.includes(empty.hint));
  });

  it('draws the empty state’s action as a Button inside it, calling onEmptyAction with no argument', async () => {
    const pressed = recorder();
    const empty = {
      title: 'No claims match.',
      action: { label: 'Clear the search', icon: 'fas fa-x' },
    };
    const { target } = mountTable({ rows: [], empty, onEmptyAction: pressed.record });
    await settle();
    const status = target.querySelector('.fabricate-data-table-status');
    const button = status.querySelector(':scope .manager-empty button');
    assert.ok(Boolean(button), 'the action is drawn inside the Empty panel');
    assert.equal(button.textContent.trim(), empty.action.label);
    button.click();
    assert.deepEqual(pressed.calls, [[]], 'one press, no argument');
  });

  for (const [claim, props] of [
    ['no onEmptyAction', { empty: { title: 'None', action: { label: 'Clear' } } }],
    [
      'a blank label',
      { empty: { title: 'None', action: { label: '  ' } }, onEmptyAction: () => {} },
    ],
  ]) {
    it(`draws no empty action for ${claim}`, async () => {
      const { target } = mountTable({ rows: [], ...props });
      await settle();
      assert.ok(!target.querySelector(':scope .fabricate-data-table-status button'), 'no button');
    });
  }

  it('draws error as an alert and loading as a status', () => {
    const failed = mountTable({ error: 'The claims could not load' });
    assert.equal(
      failed.target.querySelector('[role="alert"]')?.textContent,
      'The claims could not load'
    );
    const loading = mountTable({ loading: true });
    assert.ok(loading.target.querySelector(':scope .fabricate-data-table-status [role="status"]'));
  });

  it('draws the search and footer slots for the companion to fill', async () => {
    const { target, handle } = mountTable({ search: true, footer: true });
    await settle();
    const search = handle.slot('search');
    const footer = handle.slot('footer');
    assert.ok(target.querySelector('.fabricate-data-table-search').contains(search));
    assert.ok(target.querySelector('.fabricate-data-table-footer').contains(footer));
  });
});

describe('the published DataTable root and refusals', () => {
  it('is refused in a companion’s shell with no Fabricate window ancestor', () => {
    const target = companionTarget(targets);
    assert.throws(() => mountTable({}, target), {
      name: 'TypeError',
      message: `${REFUSAL}DataTable needs a Fabricate window ancestor`,
    });
    assert.equal(target.childNodes.length, 0);
  });

  for (const [claim, props, message] of [
    ['the rowKey function form', { rowKey: (row) => row.id }, '"rowKey" must not hold a function'],
    [
      'an empty state’s other member',
      { empty: { title: 'None', onAction: 'x' } },
      '"empty.onAction" is not a member of "empty"',
    ],
    [
      'an empty action that is no object',
      { empty: { title: 'None', action: 'Clear' } },
      '"empty.action" must be a plain object',
    ],
    ['a cell snippet', { cell: true }, '"cell" is not a data attribute'],
    ['a row tone function', { rowTone: 'danger' }, '"rowTone" is not a data attribute'],
    ['a class', { class: 'x' }, '"class" is not a data attribute'],
  ]) {
    it(`refuses ${claim}, drawing nothing`, () => {
      const target = fabricateTarget(targets);
      assert.throws(() => mountTable(props, target), {
        name: 'TypeError',
        message: `${REFUSAL}${message}`,
      });
      assert.equal(target.childNodes.length, 0);
    });
  }
});
