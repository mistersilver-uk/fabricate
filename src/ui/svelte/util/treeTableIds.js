/**
 * `TreeTable`'s element ids under one stem: each row's, the parts its name and its description
 * read, and its data cells'; and the grid's column template.
 */
import { cellKind, encodeIdPart } from './dataTableCells.js';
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

/** The grid's column template: the check track, the tree column's rest and each column's width. */
export const gridColumnsOf = (drawn, treeColumn, checkable) =>
  [
    checkable ? '36px' : '',
    ...drawn.map((column, index) =>
      index === treeColumn ? 'minmax(0, 1fr)' : own(column.width) || '84px'
    ),
  ]
    .filter(Boolean)
    .join(' ');
