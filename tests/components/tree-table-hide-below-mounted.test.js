/**
 * The published `TreeTable`'s `hideBelow`: a listed rung writes its class on the column's header
 * and every cell, and `has-hide-below` on the root; the tree column and the first column never
 * take one; any other value is no rung; and the grid carries one track template for each rung,
 * each without the tracks of the columns that rung hides.
 * Limit: happy-dom lays nothing out, so which columns draw at a width is
 * `tree-table-narrow-rendered.test.js`'s.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { mountEntry } = publishedEntrySeam('fabricate-tree-table-hide-below-');

const ROWS = Object.freeze([{ id: 'work', label: 'Work', a: '1', b: '2', c: '3' }]);
const column = (key, extra = {}) => ({ key, label: key.toUpperCase(), ...extra });
const classesOf = (element) =>
  [...element.classList].filter((name) => name.startsWith('is-hide-below-'));

async function mountTree(columns, props = {}) {
  const { target, handle } = mountEntry('TreeTable', {
    rows: ROWS,
    columns,
    ariaLabel: 'Tree',
    ...props,
  });
  await settle();
  return { handle, root: target.firstElementChild };
}

/** Each header's rung classes, then the row's, as one list of strings per column. */
const drawnRungs = (root) => {
  const headers = [...root.querySelectorAll('[role="columnheader"]')].map(classesOf);
  const cells = [...root.querySelectorAll(':scope [data-tree-table-row] > span')].map(classesOf);
  return { headers, cells };
};

/** The grid's inline custom properties by name, read from its style text. */
const styleOf = (root) =>
  Object.fromEntries(
    root
      .querySelector('[role="treegrid"]')
      .getAttribute('style')
      .split(';')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => [
        entry.slice(0, entry.indexOf(':')),
        entry.slice(entry.indexOf(':') + 1).trim(),
      ])
  );

describe('the published TreeTable hideBelow', () => {
  it('writes each listed rung on the column’s header and cells and flags the root', async () => {
    const { handle, root } = await mountTree([
      column('label', { rowHeader: true }),
      column('a', { hideBelow: 480 }),
      column('b', { hideBelow: 900 }),
      column('c', { hideBelow: 1024 }),
    ]);
    assert.equal(root.classList.contains('has-hide-below'), true);
    const { headers, cells } = drawnRungs(root);
    const expected = [[], ['is-hide-below-480'], ['is-hide-below-900'], ['is-hide-below-1024']];
    assert.deepEqual(headers, expected);
    assert.deepEqual(cells, expected);
    handle.destroy();
  });

  it('never hides the tree column or the first column, whatever they state', async () => {
    const { handle, root } = await mountTree([
      column('a', { hideBelow: 480 }),
      column('label', { rowHeader: true, hideBelow: 640 }),
      column('b', { hideBelow: 640 }),
    ]);
    assert.deepEqual(drawnRungs(root).headers, [[], [], ['is-hide-below-640']]);
    handle.destroy();
  });

  for (const hideBelow of [500, '480', 480.5, 0, -480, NaN, null, true, '', {}]) {
    it(`reads ${JSON.stringify(hideBelow) ?? String(hideBelow)} as no rung and leaves the root unflagged`, async () => {
      const { handle, root } = await mountTree([
        column('label', { rowHeader: true }),
        column('a', { hideBelow }),
      ]);
      assert.equal(root.classList.contains('has-hide-below'), false);
      const { headers, cells } = drawnRungs(root);
      assert.deepEqual([...headers, ...cells], [[], [], [], []]);
      assert.deepEqual(
        Object.keys(styleOf(root)),
        ['--fab-tree-table-columns'],
        'one template only'
      );
      handle.destroy();
    });
  }
});

describe('the published TreeTable track templates', () => {
  const tracks = (value) => value.split(/\s(?![^(]*\))/u);

  it('writes a template for each rung without the tracks that rung hides', async () => {
    const { handle, root } = await mountTree(
      [
        column('label', { rowHeader: true }),
        column('a', { hideBelow: 480, width: '60px' }),
        column('b', { hideBelow: 900 }),
        column('c', { width: '70px' }),
      ],
      { checkable: true }
    );
    const style = styleOf(root);
    const at = (rung) => tracks(style[`--fab-tree-table-columns-below-${rung}`]);
    const tree = 'minmax(152px, 1fr)';
    assert.deepEqual(tracks(style['--fab-tree-table-columns']), [
      '36px',
      tree,
      '60px',
      '84px',
      '70px',
    ]);
    assert.deepEqual(at(1024), ['36px', tree, '60px', '84px', '70px']);
    assert.deepEqual(at(900), ['36px', tree, '60px', '70px']);
    assert.deepEqual(at(640), ['36px', tree, '60px', '70px']);
    assert.deepEqual(at(480), ['36px', tree, '70px']);
    handle.destroy();
  });

  it('writes no rung template for a table without a rung', async () => {
    const { handle, root } = await mountTree([column('label', { rowHeader: true }), column('a')]);
    assert.deepEqual(Object.keys(styleOf(root)), ['--fab-tree-table-columns']);
    handle.destroy();
  });
});

describe('the published TreeTable column width', () => {
  for (const width of [
    '10px;background:red',
    '10px} .x{background:red',
    'red;--fab-tree-table-columns-below-480:1px',
  ]) {
    it(`writes no declaration of its own from the width ${JSON.stringify(width)}`, async () => {
      const { handle, root } = await mountTree([
        column('label', { rowHeader: true }),
        column('a', { hideBelow: 480, width }),
      ]);
      const grid = root.querySelector('[role="treegrid"]');
      const text = grid.getAttribute('style') ?? '';
      assert.equal(text.includes('background'), false, text);
      assert.equal(
        (text.match(/--fab-tree-table-columns-below-480/gu) ?? []).length <= 1,
        true,
        'no second declaration of a custom property'
      );
      assert.equal(grid.style.background ?? '', '');
      handle.destroy();
    });
  }
});
