/**
 * `<TreeTable>` moves and search, mounted: grips on unlocked rows, Alt and an arrow reported as
 * `onReorder` and announced once the caller's update lands, drags onto rows and the top-level
 * zones, locked rows that never move, and the filtered flat list.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const TREE_TABLE = 'src/ui/svelte/components/TreeTable.svelte';
const COPY = 'FABRICATE.Common.TreeTable';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-tree-table-reorder-',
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
  { id: 'work', label: 'Work for others', locked: true, uses: 0 },
  { id: 'bounty', parentId: 'work', label: 'Bounty', locked: true, uses: 1 },
  { id: 'patrol', parentId: 'work', label: 'Patrol', uses: 2 },
  { id: 'haul', parentId: 'work', label: 'Haul', sub: 'Off', uses: 3 },
  { id: 'learn', label: 'Learning', locked: true, uses: 0 },
  { id: 'guild', parentId: 'learn', label: 'Guild examination', uses: 1 },
  { id: 'travel', label: 'Travel', uses: 4 },
  { id: 'misc', label: 'Odd jobs', uses: 5 },
]);
const COLUMNS = Object.freeze([
  { key: 'label', label: 'Category', rowHeader: true },
  { key: 'uses', label: 'Activities', cell: 'figure' },
]);

/** The rows with `id` taken out and put back before `beforeId`, or last, under `parentId`. */
function moved(rows, id, parentId, beforeId = '') {
  const row = { ...rows.find((entry) => entry.id === id), parentId };
  const rest = rows.filter((entry) => entry.id !== id);
  const at = beforeId ? rest.findIndex((entry) => entry.id === beforeId) : rest.length;
  return [...rest.slice(0, at), row, ...rest.slice(at)];
}

function recorder() {
  const calls = [];
  const record = (...args) => {
    calls.push(args);
  };
  return { calls, record };
}

const mount = (props = {}) =>
  harness.mount({ rows: ROWS, columns: COLUMNS, ariaLabel: 'Categories', ...props });

const rowsOf = (target) => [
  ...target.querySelectorAll(':scope [role="treegrid"] > [data-tree-table-row]'),
];
const rowOf = (target, id) => rowsOf(target).find((row) => row.dataset.treeTableRow === id);
const shownIds = (target) => rowsOf(target).map((row) => row.dataset.treeTableRow);
const gripOf = (row) => row.querySelector('[data-tree-table-grip]');
const statusOf = (target) => target.querySelector('[data-tree-table-status]').textContent;
const zones = (target) =>
  [...target.querySelectorAll('[data-tree-table-drop]')].map((zone) => zone.dataset.treeTableDrop);
const focusedRow = (target) => target.ownerDocument.activeElement?.dataset?.treeTableRow ?? '';

function press(row, key, init = { altKey: true }) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  row.dispatchEvent(event);
  flushSync();
  return event;
}

function fire(element, type) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  flushSync();
  return event;
}

describe('TreeTable reorder', () => {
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

  describe('the TreeTable grips', () => {
    it('draws a grip on each unlocked row and an empty track on a locked one', async () => {
      const target = await mount({ reorderable: true });
      const movable = shownIds(target).filter((id) => gripOf(rowOf(target, id)));
      assert.deepEqual(movable, ['patrol', 'haul', 'guild', 'travel', 'misc']);
      const track = rowOf(target, 'work').querySelector('.fabricate-tree-table-grip');
      assert.ok(Boolean(track), 'a locked row keeps the grip track');
      assert.equal(track.getAttribute('draggable'), 'false');
      assert.equal(gripOf(rowOf(target, 'patrol')).getAttribute('draggable'), 'true');
      assert.equal(gripOf(rowOf(target, 'patrol')).getAttribute('aria-hidden'), 'true');
      assert.equal(
        gripOf(rowOf(target, 'patrol')).dataset.tooltipText,
        rendered(`${COPY}.Grip`),
        'named by its tooltip alone'
      );
      assert.ok(
        !track.hasAttribute('data-tooltip-text'),
        'a locked row’s empty track says nothing'
      );
      await harness.setProps({ gripLabel: 'Drag me' });
      assert.equal(gripOf(rowOf(target, 'patrol')).dataset.tooltipText, 'Drag me');
    });

    it('leads every row with the grip, before its chevron, gutter or indent', async () => {
      const target = await mount({ reorderable: true });
      const firstDrawn = (id) =>
        [...rowOf(target, id).querySelector('.fabricate-tree-table-name').children].find(
          (child) => !child.matches('.fabricate-tree-table-guide')
        );
      for (const id of ['work', 'patrol', 'travel']) {
        assert.ok(firstDrawn(id).matches('.fabricate-tree-table-grip'), id);
      }
    });

    it('names only the move keys a row takes where it stands', async () => {
      const target = await mount({ reorderable: true });
      const keys = (id) => rowOf(target, id).getAttribute('aria-keyshortcuts');
      assert.equal(keys('patrol'), 'Alt+ArrowUp Alt+ArrowDown');
      assert.equal(keys('misc'), 'Alt+ArrowUp', 'the last row moves only up');
      assert.ok(!rowOf(target, 'work').hasAttribute('aria-keyshortcuts'), 'a locked row');
      await harness.setProps({ reparent: true });
      assert.equal(keys('patrol'), 'Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft');
      assert.equal(keys('travel'), 'Alt+ArrowUp Alt+ArrowDown Alt+ArrowRight');
    });

    it('draws no grip and takes no Alt key without reorderable', async () => {
      const { calls, record } = recorder();
      const target = await mount({ onReorder: record });
      assert.ok(!target.querySelector('.fabricate-tree-table-grip'), 'no grip track at all');
      const event = press(rowOf(target, 'patrol'), 'ArrowDown');
      assert.equal(event.defaultPrevented, false);
      assert.deepEqual(calls, []);
    });
  });

  describe('the TreeTable keyboard moves', () => {
    it('reports Alt and Down once, then follows the row and announces it after the update', async () => {
      const { calls, record } = recorder();
      const target = await mount({ reorderable: true, onReorder: record });
      const row = rowOf(target, 'patrol');
      row.focus();
      press(row, 'ArrowDown');
      assert.deepEqual(calls, [['patrol', 'work', 2]]);
      assert.equal(statusOf(target), '', 'nothing is said before the caller moves the row');
      await harness.setProps({ rows: moved(ROWS, 'patrol', 'work', 'learn') });
      assert.deepEqual(shownIds(target).slice(0, 4), ['work', 'bounty', 'haul', 'patrol']);
      assert.equal(focusedRow(target), 'patrol');
      assert.equal(
        statusOf(target),
        rendered('FABRICATE.Admin.Manager.ListErgonomics.ReorderedAnnouncement', {
          name: 'Patrol',
          position: '3',
          total: '3',
        })
      );
    });

    it('drops a key move the caller never makes, so a later redraw steals no focus and says nothing', async () => {
      const target = await mount({ reorderable: true, expandedIds: ['work', 'learn'] });
      press(rowOf(target, 'patrol'), 'ArrowDown');
      rowOf(target, 'misc').focus();
      await harness.setProps({ expandedIds: ['work'] });
      assert.equal(focusedRow(target), 'misc', 'a toggle is not the caller’s move');
      assert.equal(statusOf(target), '');
      await harness.setProps({ rows: ROWS.map((row) => ({ ...row })) });
      assert.equal(focusedRow(target), 'misc', 'rows that leave the row where it was');
      assert.equal(statusOf(target), '');
      await harness.setProps({ rows: moved(ROWS, 'patrol', 'work', 'learn') });
      assert.equal(focusedRow(target), 'misc', 'the move was dropped with the first new rows');
      assert.equal(statusOf(target), '');
    });

    it('drops a key move when the caller’s rows lose the row, though later rows put it there', async () => {
      const target = await mount({ reorderable: true });
      const row = rowOf(target, 'patrol');
      row.focus();
      press(row, 'ArrowDown');
      await harness.setProps({ rows: ROWS.filter((entry) => entry.id !== 'patrol') });
      rowOf(target, 'misc').focus();
      await harness.setProps({ rows: moved(ROWS, 'patrol', 'work', 'learn') });
      assert.equal(focusedRow(target), 'misc');
      assert.equal(statusOf(target), '');
    });

    it('speaks at once for a caller whose update lands inside onReorder, then holds nothing', async () => {
      let rows = ROWS;
      const target = await mount({
        reorderable: true,
        reparent: true,
        onReorder: (id, parentId) => {
          rows = moved(rows, id, parentId, 'travel');
          harness.setProps({ rows });
        },
      });
      const row = rowOf(target, 'guild');
      row.focus();
      press(row, 'ArrowLeft');
      await harness.setProps({});
      assert.equal(rowOf(target, 'guild').getAttribute('aria-level'), '1');
      assert.equal(focusedRow(target), 'guild');
      const spoken = rendered(`${COPY}.MovedToTop`, {
        name: 'Guild examination',
        parent: '',
        position: '3',
        total: '5',
      });
      assert.equal(statusOf(target), spoken, 'the move across levels, read before it landed');
      rowOf(target, 'misc').focus();
      await harness.setProps({ rows: rows.map((entry) => ({ ...entry })) });
      assert.equal(focusedRow(target), 'misc', 'a later update steals no focus');
      assert.equal(statusOf(target), spoken);
    });

    it('waits for an asynchronous caller filing a row under a closed parent', async () => {
      const toggles = recorder();
      let apply = () => {};
      const target = await mount({
        reorderable: true,
        reparent: true,
        expandedIds: ['work'],
        onToggle: toggles.record,
        onReorder: (id, parentId) => {
          apply = () => harness.setProps({ rows: moved(ROWS, id, parentId, 'misc') });
        },
      });
      const row = rowOf(target, 'travel');
      row.focus();
      press(row, 'ArrowRight');
      assert.deepEqual(toggles.calls, [['learn', true]]);
      assert.ok(shownIds(target).includes('guild'), 'the parent opened');
      assert.equal(statusOf(target), '', 'opening the parent is not the move landing');
      await new Promise((resolve) => setTimeout(resolve, 0));
      await apply();
      assert.equal(rowOf(target, 'travel').getAttribute('aria-level'), '2');
      assert.equal(focusedRow(target), 'travel');
      assert.equal(
        statusOf(target),
        rendered(`${COPY}.MovedInto`, {
          name: 'Travel',
          parent: 'Learning',
          position: '2',
          total: '2',
        })
      );
    });

    it('moves a locked row nowhere, and holds the key from the page', async () => {
      const { calls, record } = recorder();
      const target = await mount({ reorderable: true, reparent: true, onReorder: record });
      for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
        const event = press(rowOf(target, 'bounty'), key);
        assert.equal(event.defaultPrevented, true, key);
      }
      assert.deepEqual(calls, []);
      assert.deepEqual(
        shownIds(target),
        ROWS.map((row) => row.id)
      );
    });

    it('refuses a step before a locked sibling under pinLocked, and counts unlocked rows', async () => {
      const { calls, record } = recorder();
      const target = await mount({ reorderable: true, pinLocked: true, onReorder: record });
      press(rowOf(target, 'patrol'), 'ArrowUp');
      press(rowOf(target, 'travel'), 'ArrowUp');
      assert.deepEqual(calls, [], 'Bounty and Learning hold the head of their levels');
      press(rowOf(target, 'haul'), 'ArrowUp');
      assert.deepEqual(calls, [['haul', 'work', 0]]);
    });

    it('moves across levels with Alt and Left or Right only with reparent', async () => {
      const { calls, record } = recorder();
      const target = await mount({ reorderable: true, onReorder: record });
      press(rowOf(target, 'guild'), 'ArrowLeft');
      press(rowOf(target, 'travel'), 'ArrowRight');
      assert.deepEqual(calls, []);
      await harness.setProps({ reparent: true });
      press(rowOf(target, 'guild'), 'ArrowLeft');
      press(rowOf(target, 'travel'), 'ArrowRight');
      assert.deepEqual(calls, [
        ['guild', '', 2],
        ['travel', 'learn', 1],
      ]);
    });

    it('opens a closed parent it files a row under, and names the parent when it speaks', async () => {
      const { calls, record } = recorder();
      const toggles = recorder();
      const target = await mount({
        reorderable: true,
        reparent: true,
        expandedIds: ['work'],
        onReorder: record,
        onToggle: toggles.record,
      });
      const row = rowOf(target, 'travel');
      row.focus();
      press(row, 'ArrowRight');
      assert.deepEqual(toggles.calls, [['learn', true]]);
      assert.deepEqual(calls, [['travel', 'learn', 1]]);
      await harness.setProps({ rows: moved(ROWS, 'travel', 'learn', 'misc') });
      assert.equal(rowOf(target, 'travel').getAttribute('aria-level'), '2');
      assert.equal(focusedRow(target), 'travel');
      assert.equal(
        statusOf(target),
        rendered(`${COPY}.MovedInto`, {
          name: 'Travel',
          parent: 'Learning',
          position: '2',
          total: '2',
        })
      );
    });

    it('fills the caller’s announcementTemplate', async () => {
      const target = await mount({
        reorderable: true,
        reparent: true,
        announcementTemplate: '{name}|{parent}|{position}|{total}',
      });
      const row = rowOf(target, 'guild');
      row.focus();
      press(row, 'ArrowLeft');
      await harness.setProps({ rows: moved(ROWS, 'guild', '', 'travel') });
      assert.deepEqual(statusOf(target).split('|'), ['Guild examination', '', '3', '5']);
    });
  });

  describe('the TreeTable drag', () => {
    it('draws both top-level zones while a dragged row may end the top level, and the header refused when not', async () => {
      const target = await mount({ reorderable: true });
      const zoneOf = (where) => target.querySelector(`[data-tree-table-drop="${where}"]`);
      assert.deepEqual(zones(target), []);
      fire(gripOf(rowOf(target, 'travel')), 'dragstart');
      assert.deepEqual(zones(target), ['top', 'tail']);
      assert.equal(zoneOf('top').textContent, rendered(`${COPY}.DropTopHead`, { name: 'Travel' }));
      assert.equal(zoneOf('tail').textContent, rendered(`${COPY}.DropTop`, { name: 'Travel' }));
      assert.ok(!zoneOf('top').classList.contains('is-refused'));
      assert.ok(rowOf(target, 'travel').classList.contains('is-dragging'));
      fire(gripOf(rowOf(target, 'travel')), 'dragend');
      assert.deepEqual(zones(target), []);
      fire(gripOf(rowOf(target, 'misc')), 'dragstart');
      assert.deepEqual(zones(target), ['top'], 'Odd jobs already ends the top level');
      assert.ok(zoneOf('top').classList.contains('is-refused'));
      assert.equal(
        zoneOf('top').textContent,
        rendered(`${COPY}.DropTopRefused`, { name: 'Odd jobs' })
      );
      assert.equal(fire(zoneOf('top'), 'dragover').defaultPrevented, false, 'it takes no drop');
      assert.ok(!zoneOf('top').classList.contains('is-drop-end'));
      fire(gripOf(rowOf(target, 'misc')), 'dragend');
      fire(gripOf(rowOf(target, 'guild')), 'dragstart');
      assert.deepEqual(zones(target), [], 'a child needs reparent, which no zone can say');
      assert.ok(target.querySelector('.fabricate-tree-table-header'), 'the column header stays');
    });

    it('fills the caller’s zone words', async () => {
      const target = await mount({
        reorderable: true,
        topDropHeadLabel: 'head {name}',
        topDropLabel: 'tail {name}',
        topRefusedLabel: 'no {name}',
      });
      const zoneOf = (where) => target.querySelector(`[data-tree-table-drop="${where}"]`);
      fire(gripOf(rowOf(target, 'travel')), 'dragstart');
      assert.deepEqual(
        [zoneOf('top').textContent, zoneOf('tail').textContent],
        ['head Travel', 'tail Travel']
      );
      fire(gripOf(rowOf(target, 'travel')), 'dragend');
      fire(gripOf(rowOf(target, 'misc')), 'dragstart');
      assert.equal(zoneOf('top').textContent, 'no Odd jobs');
    });

    it('selects the row a drag lifts', async () => {
      const selected = recorder();
      const target = await mount({ reorderable: true, onSelectRow: selected.record });
      fire(gripOf(rowOf(target, 'travel')), 'dragstart');
      assert.deepEqual(selected.calls, [['travel']]);
    });

    it('reports a drop on a zone and speaks it at once', async () => {
      const { calls, record } = recorder();
      const target = await mount({ reorderable: true, reparent: true, onReorder: record });
      fire(gripOf(rowOf(target, 'guild')), 'dragstart');
      const zone = target.querySelector('[data-tree-table-drop="tail"]');
      assert.equal(fire(zone, 'dragover').defaultPrevented, true, 'the zone takes the drop');
      assert.ok(zone.classList.contains('is-drop-end'));
      const top = target.querySelector('[data-tree-table-drop="top"]');
      assert.ok(!top.classList.contains('is-drop-end'), 'only the zone in play lights');
      fire(zone, 'drop');
      assert.deepEqual(calls, [['guild', '', 4]]);
      assert.deepEqual(zones(target), []);
      assert.equal(
        statusOf(target),
        rendered(`${COPY}.MovedToTop`, {
          name: 'Guild examination',
          parent: '',
          position: '5',
          total: '5',
        })
      );
    });

    it('files a dragged row under a top-level row it is dropped on, marking it first', async () => {
      const { calls, record } = recorder();
      const target = await mount({ reorderable: true, reparent: true, onReorder: record });
      fire(gripOf(rowOf(target, 'misc')), 'dragstart');
      const over = rowOf(target, 'travel');
      assert.equal(fire(over, 'dragover').defaultPrevented, true);
      assert.ok(over.classList.contains('is-drop-into'));
      const grid = target.querySelector('[role="treegrid"]');
      grid.dispatchEvent(new MouseEvent('dragleave', { bubbles: true, relatedTarget: grid }));
      flushSync();
      assert.ok(over.classList.contains('is-drop-into'), 'a move within the table keeps it');
      grid.dispatchEvent(new MouseEvent('dragleave', { bubbles: true, relatedTarget: null }));
      flushSync();
      assert.ok(!over.classList.contains('is-drop-into'), 'leaving the table clears it');
      fire(over, 'dragover');
      fire(over, 'drop');
      assert.deepEqual(calls, [['misc', 'travel', 0]]);
      assert.ok(!over.classList.contains('is-drop-into'), 'the mark clears on the drop');
    });

    it('files nothing under a leaf row, by drop or by Alt and Right, and as before without it', async () => {
      for (const leaf of [false, true]) {
        const { calls, record } = recorder();
        const rows = ROWS.map((row) => (row.id === 'travel' ? { ...row, leaf } : row));
        const target = await mount({ rows, reorderable: true, reparent: true, onReorder: record });
        const shortcuts = rowOf(target, 'misc').getAttribute('aria-keyshortcuts');
        assert.equal(shortcuts.includes('Alt+ArrowRight'), !leaf, `shortcuts, leaf ${leaf}`);
        press(rowOf(target, 'misc'), 'ArrowRight');
        fire(gripOf(rowOf(target, 'misc')), 'dragstart');
        const over = rowOf(target, 'travel');
        fire(over, 'dragover');
        assert.equal(over.classList.contains('is-drop-into'), !leaf, `marked into, leaf ${leaf}`);
        fire(over, 'drop');
        const into = leaf ? [] : [['misc', 'travel', 0]];
        assert.deepEqual(calls, [...into, ...into], `leaf ${leaf}`);
        harness.remount();
      }
    });

    it('refuses a drop it does not allow, leaving the pointer’s default', async () => {
      const { calls, record } = recorder();
      const target = await mount({ reorderable: true, onReorder: record });
      fire(gripOf(rowOf(target, 'patrol')), 'dragstart');
      const over = rowOf(target, 'travel');
      assert.equal(fire(over, 'dragover').defaultPrevented, false, 'another level, no reparent');
      fire(over, 'drop');
      assert.deepEqual(calls, []);
      fire(rowOf(target, 'travel'), 'dragover');
      assert.deepEqual(calls, [], 'a drag over with no grip lifted is nothing');
    });
  });

  describe('the TreeTable filtered list', () => {
    it('draws the matches flat with no grip, chevron or guide, a child naming its parent', async () => {
      const { calls, record } = recorder();
      const target = await mount({ reorderable: true, onReorder: record, filtered: ' a ' });
      const ids = ROWS.filter((row) => row.label.toLowerCase().includes('a')).map((row) => row.id);
      assert.deepEqual(shownIds(target), ids);
      assert.ok(ids.length < ROWS.length, 'the search leaves some rows out');
      for (const row of rowsOf(target)) {
        assert.equal(row.getAttribute('aria-level'), '1', row.dataset.treeTableRow);
        assert.ok(!row.hasAttribute('aria-expanded'), row.dataset.treeTableRow);
      }
      for (const selector of [
        '.fabricate-tree-table-grip',
        '[data-tree-table-chevron]',
        '.fabricate-tree-table-guide',
        '.fabricate-tree-table-gutter',
      ]) {
        assert.ok(!target.querySelector(selector), selector);
      }
      press(rowOf(target, 'patrol'), 'ArrowDown');
      assert.deepEqual(calls, [], 'a filtered list moves nothing');
    });

    it('names a child by its parent through its sub, and still describes it by its cells', async () => {
      const target = await mount({ filtered: 'hau' });
      const row = rowOf(target, 'haul');
      const sub = row.querySelector('.fabricate-tree-table-sub');
      assert.deepEqual(sub.textContent.split(' · '), [
        rendered(`${COPY}.InParent`, { parent: 'Work for others' }),
        'Off',
      ]);
      assert.ok(row.getAttribute('aria-labelledby').split(' ').includes(sub.id));
      const described = row.getAttribute('aria-describedby').split(' ');
      assert.equal(described.length, 1);
      assert.ok(row.querySelector(`[id="${described[0]}"]`).textContent.includes('3'));
    });

    it('fills the caller’s parentTemplate, and draws the tree again for a blank search', async () => {
      const target = await mount({ filtered: 'guild', parentTemplate: '[{parent}]' });
      const sub = rowOf(target, 'guild').querySelector('.fabricate-tree-table-sub');
      assert.equal(sub.textContent, '[Learning]');
      await harness.setProps({ filtered: '  ' });
      assert.deepEqual(
        shownIds(target),
        ROWS.map((row) => row.id)
      );
      assert.equal(rowOf(target, 'guild').getAttribute('aria-level'), '2');
    });
  });
});
