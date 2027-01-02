/**
 * `TreeTable`'s element ids under one stem: each row's, the parts its name and its description
 * read, and its data cells'; the grid's column templates and style; and the small layout reads the
 * component draws from: a guide's classes, the tab stop and whether the heading line has words.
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

/**
 * The ids of a table whose ids start at `stem`, drawing `drawn` with its tree at `treeColumn`;
 * a row's name reads its child count only while `chip` draws one.
 */
export function treeTableIds(stem, drawn, treeColumn, chip = true) {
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
        chip && isParent(node) && count(node.id),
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

/** A column's own `width` when it is a plain track size, else the 84px default; a width that can carry a declaration is none. */
const trackOf = (width) => (/^[\w.%\s,()*+/-]+$/u.test(own(width)) ? own(width).trim() : '84px');

/** The width of the tree column's readable minimum, below which the table scrolls instead. */
export const TREE_COLUMN_MIN = '152px';
/** A compact table's floor, for a narrow column: a child's indent and a short name. */
export const COMPACT_TREE_COLUMN_MIN = '96px';

/** The grid's column template at a table `width`: a column whose rung is above it has no track. */
function tracksAt(drawn, treeColumn, checkable, width, compact) {
  const floor = compact ? COMPACT_TREE_COLUMN_MIN : TREE_COLUMN_MIN;
  return [
    checkable ? (compact ? '28px' : '36px') : '',
    ...drawn.map((column, index) => {
      if (index === treeColumn) return `minmax(${floor}, 1fr)`;
      return hideBelowOf(column, index) > width ? '' : trackOf(column.width);
    }),
  ]
    .filter(Boolean)
    .join(' ');
}

/** Each column's `hideBelow` class, undefined for none, in column order. */
export const rungClassesOf = (drawn) => drawn.map(hideBelowClass);

/** The grid's templates by the rung that selects each, and `full` for a table wider than all. */
export function gridTracksOf(drawn, treeColumn, checkable, compact = false) {
  const rung = (width) => tracksAt(drawn, treeColumn, checkable, width, compact);
  const hides = drawn.some(hideBelowOf);
  return {
    full: rung(Infinity),
    ...Object.fromEntries(HIDE_BELOW_RUNGS.map((at) => [at, hides ? rung(at - 1) : undefined])),
  };
}

/** The grid's style: its column templates as custom properties, one per `hideBelow` rung in use. */
export function gridStyleOf(drawn, treeColumn, checkable, compact = false) {
  const tracks = gridTracksOf(drawn, treeColumn, checkable, compact);
  const declared = [
    ['', tracks.full],
    ...HIDE_BELOW_RUNGS.map((at) => [`-below-${at}`, tracks[at]]),
  ];
  return declared
    .filter(([, value]) => value)
    .map(([suffix, value]) => `--fab-tree-table-columns${suffix}: ${value}`)
    .join('; ');
}

/** A child's guide line: the first opens it and the last closes it. */
export const guideClassOf = (node) =>
  ['fabricate-tree-table-guide', node.posinset === 1 && 'is-first', node.last && 'is-last']
    .filter(Boolean)
    .join(' ');

/** The row holding the tab stop: the first of `keys` still shown, else the first row. */
export const tabStopOf = (shown, keys) =>
  keys.find((key) => shown.some((node) => node.id === key)) ?? shown[0]?.id ?? '';

/** The class an end-aligned column writes: its own `align`, else a figure's end. */
export const endClassOf = (column) =>
  (column.align ?? (cellKind(column) === 'figure' ? 'end' : '')) === 'end' && 'is-align-end';

/** Whether a table's heading or count gives its heading line words; its slots are the component's. */
export const headShown = (heading, count) => Boolean(own(heading) || own(String(count ?? '')));

/** A row's classes: its level, its selection, its muted state, and its drag and drop marks. */
/** A row's classes; a ticked row with a picture (`is-ticked`) takes the selected ground and edge. */
export const rowClassOf = (node, selected, dragId, mark, checked = new Set()) =>
  [
    'fabricate-tree-table-row',
    node.level > 1 && 'is-child',
    node.level === 3 && 'is-grandchild',
    selected && 'is-selected',
    checked.has(node.id) && own(node.row.img) && 'is-ticked',
    node.row.muted === true && 'is-muted',
    node.id === dragId && 'is-dragging',
    mark,
  ]
    .filter(Boolean)
    .join(' ');
