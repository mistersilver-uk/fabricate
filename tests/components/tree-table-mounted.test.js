/**
 * `<TreeTable>`: parent and child rows in a treegrid, opened and closed, selected and checked, by
 * pointer and by keyboard, with locked rows and child counts told in words.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createRawSnippet, flushSync } from '../../node_modules/svelte/src/index-client.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const TREE_TABLE = 'src/ui/svelte/components/TreeTable.svelte';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-tree-table-',
  compiledModules: [
    'Button',
    'Chip',
    'EmptyState',
    'IconButton',
    'Medallion',
    'SelectionCheckbox',
    'TreeTable',
  ].map((name) => `src/ui/svelte/components/${name}.svelte`),
  componentPath: TREE_TABLE,
});

const ROWS = Object.freeze([
  { id: 'work', label: 'Work for others', icon: 'fas fa-folder', locked: true, uses: 0 },
  { id: 'bounty', parentId: 'work', label: 'Bounty', icon: 'fas fa-tag', locked: true, uses: 1 },
  { id: 'escort', parentId: 'work', label: 'Escort', locked: true, muted: true, sub: 'Off' },
  { id: 'learn', label: 'Learning', icon: 'fas fa-folder', locked: true, uses: 0 },
  { id: 'guild', parentId: 'learn', label: 'Guild examination', uses: 1 },
  { id: 'travel', label: 'Travel', uses: 4, state: { text: 'Hidden', tone: 'warning' } },
]);
const COLUMNS = Object.freeze([
  { key: 'label', label: 'Category', rowHeader: true },
  { key: 'state', label: 'State', cell: 'chip' },
  { key: 'uses', label: 'Activities', cell: 'figure' },
]);

function recorder() {
  const calls = [];
  const record = (...args) => {
    calls.push(args);
  };
  return { calls, record };
}

const mount = (props = {}) =>
  harness.mount({ rows: ROWS, columns: COLUMNS, ariaLabel: 'Categories', ...props });

const grid = (target) => target.querySelector('[role="treegrid"]');
const rowsOf = (target) => [
  ...target.querySelectorAll(':scope [role="treegrid"] > [data-tree-table-row]'),
];
const rowOf = (target, id) => rowsOf(target).find((row) => row.dataset.treeTableRow === id);
const shownIds = (target) => rowsOf(target).map((row) => row.dataset.treeTableRow);
const textOf = (node) => node.textContent.replaceAll(/\s+/g, ' ').trim();
const chevronOf = (row) => row.querySelector('button[aria-expanded]');
const boxOf = (row) => row.querySelector('input[type="checkbox"]');

/** The focused row's key, so a failing assertion prints a word rather than a DOM element. */
const focusedRow = (target) => target.ownerDocument.activeElement?.dataset?.treeTableRow ?? '';

function press(row, key) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  row.dispatchEvent(event);
  flushSync();
  return event;
}

/** The rows again as a new array whose only change is one `sub`, as a caller's refresh sends. */
const refreshedRows = () => ROWS.map((row) => (row.id === 'travel' ? { ...row, sub: 'Now' } : row));

describe('TreeTable', () => {
  let restoreI18n = () => {};
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  describe('the TreeTable rows and states', () => {
    it('is a treegrid named by ariaLabel, each parent followed by its children', async () => {
      const target = await mount();
      assert.equal(grid(target).getAttribute('aria-label'), 'Categories');
      assert.deepEqual(shownIds(target), ['work', 'bounty', 'escort', 'learn', 'guild', 'travel']);
      assert.deepEqual(
        rowsOf(target).map((row) => [
          row.getAttribute('aria-level'),
          row.getAttribute('aria-posinset'),
          row.getAttribute('aria-setsize'),
        ]),
        [
          ['1', '1', '3'],
          ['2', '1', '2'],
          ['2', '2', '2'],
          ['1', '2', '3'],
          ['2', '1', '1'],
          ['1', '3', '3'],
        ]
      );
      const header = rowOf(target, 'work').querySelector('[role="rowheader"]');
      assert.ok(header.textContent.includes(ROWS[0].label), 'the tree cell is the row header');
      assert.deepEqual(
        [...target.querySelectorAll('[role="columnheader"]')].map((th) => textOf(th)),
        COLUMNS.map((column) => column.label)
      );
    });

    it('marks a parent expanded or collapsed, and a row with no children neither', async () => {
      const target = await mount({ expandedIds: ['learn'] });
      assert.deepEqual(shownIds(target), ['work', 'learn', 'guild', 'travel']);
      assert.equal(rowOf(target, 'work').getAttribute('aria-expanded'), 'false');
      assert.equal(rowOf(target, 'learn').getAttribute('aria-expanded'), 'true');
      assert.ok(!rowOf(target, 'travel').hasAttribute('aria-expanded'));
      assert.ok(!chevronOf(rowOf(target, 'travel')), 'a leaf draws no chevron');
    });
  });

  describe('the TreeTable names, checks and selection', () => {
    it('opens a closed parent from its chevron, reporting the state asked for', async () => {
      const { calls, record } = recorder();
      const selects = recorder();
      const target = await mount({
        expandedIds: [],
        onToggle: record,
        onSelectRow: selects.record,
      });
      const chevron = chevronOf(rowOf(target, 'work'));
      assert.equal(
        chevron.getAttribute('aria-label'),
        rendered('FABRICATE.Common.TreeTable.Expand', { name: ROWS[0].label })
      );
      assert.equal(chevron.getAttribute('tabindex'), '-1', 'the chevron is no tab stop');
      chevron.click();
      flushSync();
      assert.deepEqual(calls, [['work', true]]);
      assert.deepEqual(selects.calls, [], 'a chevron press never selects');
      assert.equal(focusedRow(target), 'work', 'the pressed row takes focus');
      assert.deepEqual(shownIds(target), ['work', 'bounty', 'escort', 'learn', 'travel']);
      assert.equal(rowOf(target, 'work').getAttribute('aria-expanded'), 'true');
    });

    it('keeps an uncontrolled close across a rows update, and opens a parent the rows add', async () => {
      const target = await mount();
      chevronOf(rowOf(target, 'work')).click();
      flushSync();
      await harness.setProps({ rows: refreshedRows() });
      assert.deepEqual(shownIds(target), ['work', 'learn', 'guild', 'travel'], 'work stays closed');
      await harness.setProps({
        rows: [
          ...refreshedRows(),
          { id: 'trade', label: 'Trade' },
          { id: 'ship', parentId: 'trade', label: 'Ship' },
        ],
      });
      assert.deepEqual(shownIds(target), ['work', 'learn', 'guild', 'travel', 'trade', 'ship']);
    });

    it('keeps a controlled toggle across a rows update until expandedIds is passed again', async () => {
      const target = await mount({ expandedIds: ['work', 'learn'] });
      chevronOf(rowOf(target, 'work')).click();
      flushSync();
      await harness.setProps({ rows: refreshedRows() });
      assert.equal(
        rowOf(target, 'work').getAttribute('aria-expanded'),
        'false',
        'the toggle holds'
      );
      await harness.setProps({ expandedIds: ['work', 'learn'] });
      assert.equal(rowOf(target, 'work').getAttribute('aria-expanded'), 'true', 'the prop resyncs');
      assert.deepEqual(shownIds(target), ['work', 'bounty', 'escort', 'learn', 'guild', 'travel']);
    });

    it('names a row by its label, lock, count and note, never by its chevron’s verb, and describes it by its other cells', async () => {
      const columns = COLUMNS.map((column) =>
        column.key === 'uses'
          ? { ...column, cellLabel: { one: '{count} activity', other: '{count} activities' } }
          : column
      );
      const target = await mount({ idStem: 'cats', columns });
      const read = (id, attribute) =>
        rowOf(target, id)
          .getAttribute(attribute)
          .split(' ')
          .map((part) => textOf(target.ownerDocument.querySelector(`#${part}`)));
      const names = (id) => read(id, 'aria-labelledby');
      assert.deepEqual(
        read('travel', 'aria-describedby'),
        [ROWS[5].state.text, '4 activities'],
        'the state chip, then the figure with its unit'
      );
      assert.deepEqual(names('travel'), [ROWS[5].label], 'the compared cells stay out of the name');
      assert.deepEqual(names('work'), [
        ROWS[0].label,
        rendered('FABRICATE.Common.TreeTable.Locked'),
        rendered('FABRICATE.Common.TreeTable.ChildCount', { count: 2 }),
      ]);
      assert.deepEqual(names('guild'), [ROWS[4].label]);
      assert.deepEqual(
        names('escort'),
        [ROWS[2].label, rendered('FABRICATE.Common.TreeTable.Locked'), ROWS[2].sub],
        'an off row says so'
      );
    });

    it('swaps a parent’s glyph for its iconOpen while it is open', async () => {
      const rows = ROWS.map((row) =>
        row.id === 'work' ? { ...row, iconOpen: 'fas fa-folder-open' } : row
      );
      const target = await mount({ rows });
      const glyph = (id) =>
        [...(rowOf(target, id).querySelector(':scope .fab-medallion i')?.classList ?? [])]
          .filter((name) => name.startsWith('fa'))
          .join(' ');
      assert.equal(glyph('work'), 'fas fa-folder-open');
      assert.equal(glyph('learn'), ROWS[3].icon, 'a row without iconOpen keeps its icon');
      chevronOf(rowOf(target, 'work')).click();
      flushSync();
      assert.equal(glyph('work'), ROWS[0].icon);
    });

    it('reads a figure by its column’s cellLabel, filling {count} and hiding the words', async () => {
      const mountWith = (cellLabel) =>
        mount({
          columns: COLUMNS.map((column) =>
            column.key === 'uses' ? { ...column, cellLabel } : column
          ),
        });
      const cellOf = (target, id) => rowOf(target, id).querySelectorAll('[role="gridcell"]')[1];
      const reads = (target, id) => textOf(cellOf(target, id));
      const drawn = (target, id) => {
        const copy = cellOf(target, id).cloneNode(true);
        for (const hidden of copy.querySelectorAll('.visually-hidden')) hidden.remove();
        return textOf(copy);
      };
      const pair = await mountWith({ one: '{count} activity', other: '{count} activities' });
      assert.equal(reads(pair, 'travel'), '4 activities');
      assert.equal(reads(pair, 'bounty'), '1 activity');
      assert.equal(drawn(pair, 'travel'), '4', 'only the figure is drawn');
      assert.equal(reads(pair, 'escort'), '', 'a row with no figure reads no unit');
      const around = await mountWith('used {count} times');
      assert.equal(reads(around, 'travel'), 'used 4 times');
      assert.equal(drawn(around, 'travel'), '4');
      const bare = await mountWith('activities');
      assert.equal(reads(bare, 'travel'), '4 activities', 'a bare word reads after the figure');
    });

    it('counts a parent’s children in a chip, by the caller’s template or the localized one', async () => {
      const own = await mount({ childCountTemplate: { one: 'one: {count}', other: 'n: {count}' } });
      const chipText = (target, id) => textOf(rowOf(target, id).querySelector('.manager-chip'));
      assert.equal(chipText(own, 'work'), 'n: 2');
      assert.equal(chipText(own, 'learn'), 'one: 1');
      assert.ok(
        !rowOf(own, 'travel').querySelector(':scope .is-tree .manager-chip'),
        'a leaf has none'
      );
      await harness.remount();
      const localizedCount = await mount();
      assert.equal(
        chipText(localizedCount, 'work'),
        rendered('FABRICATE.Common.TreeTable.ChildCount', { count: 2 })
      );
      assert.equal(
        chipText(localizedCount, 'learn'),
        rendered('FABRICATE.Common.TreeTable.ChildCountOne', { count: 1 })
      );
    });

    it('says a locked row is locked in text, and an unlocked row says nothing', async () => {
      const target = await mount({ lockedLabel: 'Built in' });
      const lock = rowOf(target, 'work').querySelector('.fabricate-tree-table-lock');
      assert.equal(textOf(lock), 'Built in');
      assert.equal(lock.querySelector('i').getAttribute('aria-hidden'), 'true');
      assert.ok(!rowOf(target, 'guild').querySelector('.fabricate-tree-table-lock'));
      assert.ok(!rowOf(target, 'travel').querySelector('.fabricate-tree-table-lock'));
      await harness.remount();
      const fallback = await mount();
      const word = fallback.querySelector('.fabricate-tree-table-lock');
      assert.equal(textOf(word), rendered('FABRICATE.Common.TreeTable.Locked'));
    });

    it('draws a muted row and its sub beside the label', async () => {
      const target = await mount();
      const escort = rowOf(target, 'escort');
      assert.ok(escort.classList.contains('is-muted'));
      assert.equal(textOf(escort.querySelector('.fabricate-tree-table-sub')), ROWS[2].sub);
      assert.ok(!rowOf(target, 'bounty').classList.contains('is-muted'));
    });

    it('draws a guide on each child, the last one closing it, and none without guides', async () => {
      const target = await mount();
      const guide = (id) => rowOf(target, id).querySelector('.fabricate-tree-table-guide');
      assert.ok(!guide('work'), 'a parent draws no guide');
      assert.ok(guide('bounty').classList.contains('is-first'));
      assert.ok(!guide('bounty').classList.contains('is-last'));
      assert.ok(guide('escort').classList.contains('is-last'));
      assert.equal(guide('escort').getAttribute('aria-hidden'), 'true');
      await harness.remount();
      const bare = await mount({ guides: false });
      assert.equal(bare.querySelectorAll('.fabricate-tree-table-guide').length, 0);
    });

    it('draws a chip cell given an array as one run, in order', async () => {
      const state = [{ text: 'Hidden', tone: 'warning' }, ' ', 'Group'];
      const rows = ROWS.map((row) => (row.id === 'travel' ? { ...row, state } : row));
      const target = await mount({ rows });
      const [cell] = rowOf(target, 'travel').querySelectorAll('[role="gridcell"]');
      const run = cell.querySelector(':scope .fabricate-data-table-chips');
      assert.deepEqual([...run.querySelectorAll(':scope > .manager-chip')].map(textOf), [
        state[0].text,
        state[2],
      ]);
    });

    it('draws chip and figure cells from the row by the column key', async () => {
      const target = await mount();
      const cells = rowOf(target, 'travel').querySelectorAll('[role="gridcell"]');
      assert.equal(textOf(cells[0].querySelector('.manager-chip')), ROWS[5].state.text);
      assert.equal(textOf(cells[1]), String(ROWS[5].uses));
      assert.ok(
        cells[1].classList.contains('is-mono') && cells[1].classList.contains('is-align-end')
      );
    });

    it('checks a row from its box, never selecting it, and names the box by column and row', async () => {
      const checks = recorder();
      const selects = recorder();
      const target = await mount({
        checkable: true,
        checkedIds: ['work', 'bounty'],
        checkLabel: 'Can be chosen',
        onCheck: checks.record,
        onSelectRow: selects.record,
      });
      assert.deepEqual(
        rowsOf(target).map((row) => boxOf(row).checked),
        [true, true, false, false, false, false]
      );
      const box = boxOf(rowOf(target, 'escort'));
      assert.equal(box.getAttribute('tabindex'), '-1', 'the box is no tab stop');
      const names = box
        .getAttribute('aria-labelledby')
        .split(' ')
        .map((id) => textOf(target.ownerDocument.querySelector(`#${id}`)));
      assert.deepEqual(names, ['Can be chosen', ROWS[2].label]);
      const described = target.ownerDocument.querySelector(
        `#${box.getAttribute('aria-describedby')}`
      );
      assert.equal(textOf(described), ROWS[2].sub, 'the box is described by the row’s sub');
      assert.ok(!boxOf(rowOf(target, 'work')).hasAttribute('aria-describedby'));
      box.click();
      flushSync();
      assert.equal(focusedRow(target), 'escort', 'the pressed row takes focus');
      assert.deepEqual(checks.calls, [['escort', true]]);
      assert.deepEqual(selects.calls, [], 'a check never selects');
      assert.equal(box.checked, false, 'the box waits for the caller');
    });

    it('selects a row by pointer and marks it aria-selected', async () => {
      const { calls, record } = recorder();
      const target = await mount({ selectedKey: 'learn', onSelectRow: record });
      assert.deepEqual(
        rowsOf(target).map((row) => row.getAttribute('aria-selected')),
        ['false', 'false', 'false', 'true', 'false', 'false']
      );
      assert.ok(rowOf(target, 'learn').classList.contains('is-selected'));
      rowOf(target, 'guild').querySelector('.fabricate-tree-table-label').click();
      assert.deepEqual(calls, [['guild']]);
    });

    it('reads a numeric id, selectedKey and checkedIds as trimmed text', async () => {
      const { calls, record } = recorder();
      const target = await mount({
        rows: [{ id: 7, label: 'Seven', uses: 1 }],
        selectedKey: ' 7',
        checkedIds: [7],
        checkable: true,
        onSelectRow: record,
      });
      const row = rowOf(target, '7');
      assert.equal(row.getAttribute('aria-selected'), 'true');
      assert.equal(boxOf(row).checked, true);
      row.querySelector('.fabricate-tree-table-label').click();
      assert.deepEqual(calls, [['7']], 'the callback receives text');
    });

    it('writes no aria-selected without onSelectRow', async () => {
      const target = await mount();
      assert.ok(rowsOf(target).every((row) => !row.hasAttribute('aria-selected')));
    });
  });

  describe('the keyboard on the TreeTable', () => {
    it('holds one tab stop, on the selected row when it shows, else the first', async () => {
      const tabStops = (target) =>
        rowsOf(target)
          .filter((row) => row.getAttribute('tabindex') === '0')
          .map((row) => row.dataset.treeTableRow);
      const first = await mount();
      assert.deepEqual(tabStops(first), ['work']);
      assert.ok(rowsOf(first).every((row) => row.dataset.keyboardFocus === 'true'));
      await harness.remount();
      const chosen = await mount({ selectedKey: 'guild', onSelectRow: () => {} });
      assert.deepEqual(tabStops(chosen), ['guild']);
    });

    it('moves focus with Up, Down, Home and End, and carries the tab stop with it', async () => {
      const target = await mount();
      const work = rowOf(target, 'work');
      work.focus();
      press(work, 'ArrowDown');
      assert.equal(focusedRow(target), 'bounty');
      press(rowOf(target, 'bounty'), 'End');
      assert.equal(focusedRow(target), 'travel');
      assert.equal(rowOf(target, 'travel').getAttribute('tabindex'), '0');
      assert.equal(rowOf(target, 'work').getAttribute('tabindex'), '-1');
      press(rowOf(target, 'travel'), 'ArrowUp');
      assert.equal(focusedRow(target), 'guild');
      press(rowOf(target, 'guild'), 'Home');
      assert.equal(focusedRow(target), 'work');
    });

    it('closes with Left, opens with Right, and moves between a parent and its child', async () => {
      const { calls, record } = recorder();
      const target = await mount({ onToggle: record });
      const work = rowOf(target, 'work');
      work.focus();
      press(work, 'ArrowRight');
      assert.equal(focusedRow(target), 'bounty', 'into the child');
      press(rowOf(target, 'bounty'), 'ArrowLeft');
      assert.equal(focusedRow(target), 'work', 'back to the parent');
      press(work, 'ArrowLeft');
      assert.deepEqual(calls, [['work', false]]);
      assert.equal(work.getAttribute('aria-expanded'), 'false');
      assert.deepEqual(shownIds(target), ['work', 'learn', 'guild', 'travel']);
      press(work, 'ArrowRight');
      assert.deepEqual(calls.at(-1), ['work', true]);
      assert.equal(work.getAttribute('aria-expanded'), 'true');
    });

    it('takes every arrow key from the page, even one that moves nowhere', async () => {
      const target = await mount();
      const travel = rowOf(target, 'travel');
      travel.focus();
      for (const key of ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp']) {
        const row = rowOf(target, focusedRow(target));
        assert.equal(press(row, key).defaultPrevented, true, `${key} does not scroll`);
      }
      assert.equal(press(rowOf(target, focusedRow(target)), 'a').defaultPrevented, false);
    });

    it('hands focus to the parent when an update removes the focused child', async () => {
      const target = await mount();
      rowOf(target, 'guild').focus();
      await harness.setProps({ rows: ROWS.filter((row) => row.id !== 'guild') });
      assert.equal(focusedRow(target), 'learn', 'its parent, not the first row');
    });

    it('hands focus to the parent when the caller closes it over a focused child', async () => {
      const target = await mount({ expandedIds: ['work'] });
      rowOf(target, 'bounty').focus();
      await harness.setProps({ expandedIds: [] });
      assert.equal(focusedRow(target), 'work');
    });

    it('hands focus to the tab stop when an update removes a focused top row', async () => {
      const target = await mount({ selectedKey: 'travel', onSelectRow: () => {} });
      rowOf(target, 'learn').focus();
      await harness.setProps({ rows: ROWS.filter((row) => !['learn', 'guild'].includes(row.id)) });
      assert.equal(focusedRow(target), 'travel');
    });

    it('leaves focus alone when it was outside the table', async () => {
      const target = await mount();
      rowOf(target, 'escort').focus();
      rowOf(target, 'escort').blur();
      await harness.setProps({ rows: ROWS.filter((row) => row.id !== 'escort') });
      assert.equal(focusedRow(target), '');
    });

    it('checks with Space and selects with Enter on the focused row', async () => {
      const checks = recorder();
      const selects = recorder();
      const target = await mount({
        checkable: true,
        checkedIds: ['travel'],
        onCheck: checks.record,
        onSelectRow: selects.record,
      });
      const travel = rowOf(target, 'travel');
      travel.focus();
      press(travel, ' ');
      press(travel, 'Enter');
      assert.deepEqual(checks.calls, [['travel', false]]);
      assert.deepEqual(selects.calls, [['travel']]);
    });

    it('draws a checkLocked box checked and unavailable, checked by no press or Space', async () => {
      const { calls, record } = recorder();
      const rows = ROWS.map((row) => (row.id === 'travel' ? { ...row, checkLocked: true } : row));
      const target = await mount({ rows, checkable: true, checkedIds: [], onCheck: record });
      const states = (id) => [boxOf(rowOf(target, id)).checked, boxOf(rowOf(target, id)).disabled];
      assert.deepEqual(states('travel'), [true, true], 'checked though checkedIds omits it');
      assert.deepEqual(states('guild'), [false, false], 'a row without it is as before');
      boxOf(rowOf(target, 'travel')).click();
      flushSync();
      rowOf(target, 'travel').focus();
      press(rowOf(target, 'travel'), ' ');
      assert.deepEqual(calls, []);
      rowOf(target, 'guild').focus();
      press(rowOf(target, 'guild'), ' ');
      assert.deepEqual(calls, [['guild', true]]);
    });

    it('draws a part-ticked box and checks a row from its press without onSelectRow', async () => {
      const { calls, record } = recorder();
      const target = await mount({
        checkable: true,
        checkedIds: ['bounty'],
        mixedIds: ['work'],
        onCheck: record,
      });
      const work = boxOf(rowOf(target, 'work'));
      assert.deepEqual([work.indeterminate, work.checked], [true, false], 'part-ticked');
      assert.equal(boxOf(rowOf(target, 'learn')).indeterminate, false);
      work.click();
      flushSync();
      rowOf(target, 'travel').querySelector('.fabricate-tree-table-label').click();
      flushSync();
      chevronOf(rowOf(target, 'learn')).click();
      flushSync();
      assert.deepEqual(
        calls,
        [
          ['work', true],
          ['travel', true],
        ],
        'a chevron press checks nothing'
      );
    });

    it('ticks with Enter and lights the row on hover when nothing selects it', async () => {
      const { calls, record } = recorder();
      const target = await mount({ checkable: true, onCheck: record });
      assert.equal(
        target.querySelector('.fabricate-tree-table').classList.contains('is-check-rows'),
        true
      );
      rowOf(target, 'travel').focus();
      press(rowOf(target, 'travel'), 'Enter');
      assert.deepEqual(calls, [['travel', true]]);
    });

    it('draws a plain frame with no child chip, a spoken header and each label’s full name as its tooltip', async () => {
      const target = await mount({ frame: 'plain', checkable: true });
      const root = target.querySelector('.fabricate-tree-table');
      assert.equal(root.classList.contains('is-plain'), true);
      assert.equal(Boolean(rowOf(target, 'work').querySelector('.manager-chip')), false);
      assert.equal(target.querySelectorAll('[role="columnheader"]').length, COLUMNS.length + 1);
      const label = rowOf(target, 'bounty').querySelector('.fabricate-tree-table-label');
      assert.equal(label.dataset.tooltipText === label.textContent.trim(), true);
      const named = rowOf(target, 'work').getAttribute('aria-labelledby').split(' ');
      assert.equal(
        named.some((id) => id.endsWith('-count')),
        false,
        'no chip, so the name reads none'
      );
    });

    it('keeps the default frame for any other frame value', async () => {
      const target = await mount({ frame: 'fancy' });
      assert.equal(
        target.querySelector('.fabricate-tree-table').classList.contains('is-plain'),
        false
      );
      assert.equal(Boolean(rowOf(target, 'work').querySelector('.manager-chip')), true);
    });

    it('reads a figure by a cellLabel function and hides the drawn figure', async () => {
      const columns = [
        COLUMNS[0],
        {
          key: 'uses',
          label: 'Activities',
          cell: 'figure',
          cellLabel: (value) => `used ${value} times`,
        },
      ];
      const target = await mount({ columns });
      const cell = rowOf(target, 'travel').querySelector('.fabricate-tree-table-cell.is-mono');
      assert.equal(cell.querySelector('[aria-hidden="true"]')?.textContent, '4');
      assert.equal(cell.querySelector('.visually-hidden')?.textContent.includes('4'), true);
    });

    it('lays a compact table’s check and tree tracks narrower', async () => {
      const target = await mount({ checkable: true, density: 'compact' });
      const tracks = grid(target).style.getPropertyValue('--fab-tree-table-columns');
      assert.ok(tracks.startsWith('28px minmax(96px'), tracks);
    });

    it('leaves a key aimed at a control inside the row to that control', async () => {
      const { calls, record } = recorder();
      const target = await mount({ checkable: true, onCheck: record });
      press(boxOf(rowOf(target, 'work')), ' ');
      assert.deepEqual(calls, [], 'Space on the box is the box’s own');
    });
  });

  describe('the TreeTable empty panel, head line and root', () => {
    it('draws the empty panel and its action when no row is passed', async () => {
      const { calls, record } = recorder();
      const target = await mount({
        rows: [],
        empty: { icon: 'fas fa-magnifying-glass', title: 'No match', action: { label: 'Clear' } },
        onEmptyAction: record,
      });
      assert.ok(!grid(target), 'no treegrid');
      const button = target.querySelector(':scope .fabricate-tree-table-empty button');
      assert.equal(textOf(button), 'Clear');
      button.click();
      assert.equal(calls.length, 1);
    });

    it('draws the heading, the search, the count and the actions on one line, in that order', async () => {
      const search = createRawSnippet(() => ({ render: () => '<input data-probe-search="" />' }));
      const actions = createRawSnippet(() => ({
        render: () => '<button data-probe-new="">New</button>',
      }));
      const target = await mount({ heading: 'Categories', count: '6 categories', search, actions });
      const line = target.querySelector('.fabricate-tree-table-head-line');
      assert.equal(textOf(line.querySelector('.fabricate-tree-table-heading')), 'Categories');
      assert.equal(textOf(line.querySelector('.fabricate-tree-table-count')), '6 categories');
      assert.deepEqual(
        [...line.children].map((part) => part.className.replace('fabricate-tree-table-', '')),
        ['heading', 'search', 'count', 'actions']
      );
      assert.ok(line.querySelector(':scope .fabricate-tree-table-search [data-probe-search]'));
      assert.ok(line.querySelector(':scope .fabricate-tree-table-actions [data-probe-new]'));
      await harness.remount();
      const bare = await mount();
      assert.ok(!bare.querySelector('.fabricate-tree-table-head-line'), 'nothing to head');
    });

    it('keys each row id by the idStem and spreads the rest on the root', async () => {
      const target = await mount({ idStem: 'cats', 'data-probe': 'tree', density: 'compact' });
      const root = target.querySelector('.fabricate-tree-table');
      assert.equal(root.dataset.probe, 'tree');
      assert.ok(root.classList.contains('is-compact'));
      assert.equal(rowOf(target, 'work').id, 'cats-work');
    });
  });

  describe('the TreeTable three levels deep', () => {
    const DEEP = Object.freeze([
      { id: 'parts', label: 'Creature parts', held: 3 },
      { id: 'hides', parentId: 'parts', label: 'Hides', held: 1 },
      { id: 'leather', parentId: 'hides', label: 'Leather', img: 'leather.webp', sub: '17 uses' },
      { id: 'water', label: 'Water', held: 0 },
    ]);
    const deep = (props = {}) =>
      harness.mount({
        rows: DEEP,
        columns: [{ key: 'label', label: 'Component', rowHeader: true }],
        ariaLabel: 'Components',
        depth: 3,
        checkable: true,
        ...props,
      });

    it('draws a grandchild at level 3 under an open child, with no guides and no grips', async () => {
      const target = await deep({ reorderable: true });
      assert.deepEqual(shownIds(target), ['parts', 'hides', 'leather', 'water']);
      assert.deepEqual(
        rowsOf(target).map((row) => row.getAttribute('aria-level')),
        ['1', '2', '3', '1']
      );
      assert.ok(rowOf(target, 'leather').classList.contains('is-grandchild'));
      assert.equal(rowOf(target, 'hides').getAttribute('aria-expanded'), 'true');
      assert.ok(!target.querySelector('.fabricate-tree-table-guide'), 'no guide lines');
      assert.ok(!target.querySelector('[data-tree-table-grip]'), 'no reorder at depth 3');
    });

    it('closes a child from the keyboard and steps back up to it from the grandchild', async () => {
      const { calls, record } = recorder();
      const target = await deep({ onToggle: record });
      rowOf(target, 'leather').focus();
      press(rowOf(target, 'leather'), 'ArrowLeft');
      assert.equal(focusedRow(target), 'hides');
      press(rowOf(target, 'hides'), 'ArrowLeft');
      assert.deepEqual(calls, [['hides', false]]);
      assert.deepEqual(shownIds(target), ['parts', 'hides', 'water']);
    });

    it('draws a row picture in place of the glyph and its note under the name', async () => {
      const target = await deep();
      const name = rowOf(target, 'leather').querySelector('.fabricate-tree-table-name');
      const stack = name.querySelector(':scope > .fabricate-tree-table-stack');
      assert.ok(Boolean(stack), 'the name and its note stack');
      assert.ok(Boolean(stack.querySelector('.fabricate-tree-table-label')));
      assert.ok(Boolean(stack.querySelector('.fabricate-tree-table-sub')));
      const picture = name.querySelector('img');
      assert.equal(picture?.getAttribute('src'), DEEP[2].img);
      assert.equal(picture?.getAttribute('alt'), '');
      assert.ok(!rowOf(target, 'water').querySelector('img'), 'a row without img draws none');
    });

    it('steps a picture row in with no chevron track, and gives it a ground once ticked', async () => {
      const target = await deep({ checkedIds: ['leather', 'water'] });
      const leather = rowOf(target, 'leather');
      assert.ok(!leather.querySelector('.fabricate-tree-table-gutter'), 'no chevron track');
      assert.ok(Boolean(leather.querySelector('.fabricate-tree-table-step')));
      assert.ok(Boolean(rowOf(target, 'hides').querySelector('.fabricate-tree-table-step')));
      assert.ok(!rowOf(target, 'parts').querySelector('.fabricate-tree-table-step'));
      assert.ok(Boolean(rowOf(target, 'water').querySelector('.fabricate-tree-table-gutter')));
      assert.ok(leather.classList.contains('is-ticked'));
      assert.ok(!rowOf(target, 'water').classList.contains('is-ticked'), 'no picture, no ground');
    });
  });
});
