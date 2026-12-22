/**
 * `TreeTable`'s element ids under one stem: each row's, the parts its name and its description
 * read, and its data cells'; and the grid's column template.
 */
import {
  HIDE_BELOW_RUNGS,
  cellKind,
  encodeIdPart,
  hideBelowClass,
  hideBelowOf,
} from './dataTableCells.js';
import { isParent } from './treeTableRows.js';
import { ownText as own } from './treeTableWords.js';

/** The ids of a table whose ids start at `stem`, drawing `drawn` with its tree at `treeColumn`. */
export function treeTableIds(stem, drawn, treeColumn) {
  const row = (key) => `${stem}-${encodeIdPart(key)}`;
  const label = (key) => `${row(key)}-_`;
  const lock = (key) => `${row(key)}-lock`;
  const count = (key) => `${row(key)}-count`;
  const sub = (key) => `${row(key)}-sub`;
  // A data cell's id, so the row's description reads its compared columns after its name.
  const cell = (key, index) => `${row(key)}-c${index}`;
  return {
    row,
    label,
    lock,
    count,
    sub,
    cell,
    /** What a row's name reads: its label, its lock's words, its child count and its note. */
    name: (node) =>
      [
        label(node.id),
        node.row.locked === true && lock(node.id),
        isParent(node) && count(node.id),
        own(node.row.sub) && sub(node.id),
      ]
        .filter(Boolean)
        .join(' '),
    /** What a row's description reads: its compared cells, or nothing. */
    description: (node) =>
      drawn
        .map(
          (column, index) =>
            index !== treeColumn && cellKind(column) !== 'actions' && cell(node.id, index)
        )
        .filter(Boolean)
        .join(' ') || undefined,
  };
}

/** The width of the tree column's readable minimum, below which the table scrolls instead. */
export const TREE_COLUMN_MIN = '152px';

/** The grid's column template at a table `width`: a column whose rung is above it has no track. */
function tracksAt(drawn, treeColumn, checkable, width) {
  return [
    checkable ? '36px' : '',
    ...drawn.map((column, index) => {
      if (index === treeColumn) return `minmax(${TREE_COLUMN_MIN}, 1fr)`;
      return hideBelowOf(column, index) > width ? '' : own(column.width) || '84px';
    }),
  ]
    .filter(Boolean)
    .join(' ');
}

/** The grid's column template: the check track, the tree column's rest and each column's width. */
export const gridColumnsOf = (drawn, treeColumn, checkable) =>
  tracksAt(drawn, treeColumn, checkable, Infinity);

/**
 * The grid's templates below each rung: the width just under it, as a table narrower than the rung
 * draws them, keyed by the custom property that carries it.
 */
export const gridColumnsBelow = (drawn, treeColumn, checkable) =>
  Object.fromEntries(
    HIDE_BELOW_RUNGS.map((rung) => [
      `--fab-tree-table-columns-below-${rung}`,
      tracksAt(drawn, treeColumn, checkable, rung - 1),
    ])
  );

/** Each column's `hideBelow` class, undefined for none, in column order. */
export const rungClassesOf = (drawn) => drawn.map(hideBelowClass);

/** The grid's inline custom properties: its template, and each rung's when a column has one. */
export function gridStyleOf(drawn, treeColumn, checkable) {
  const rungs = drawn.some(hideBelowOf) ? gridColumnsBelow(drawn, treeColumn, checkable) : {};
  return Object.entries({
    '--fab-tree-table-columns': gridColumnsOf(drawn, treeColumn, checkable),
    ...rungs,
  })
    .map(([name, value]) => `${name}:${value}`)
    .join(';');
}
