/**
 * `TreeTable`'s moves: Alt and an arrow on a row, and the pointer's drag from a grip to a row or
 * to the top-level zones. `key` and `drop` answer the move asked for, or `null`, which the table
 * reports from its own handler; `heard` then holds its sentence, spoken at once for a drop and
 * kept in `pending` for a key until the caller's rows redraw the row where the move put it.
 * `read()` answers the table's current `{ nodes, openIds, rules, moving }`.
 */
import { dropOn, isMovable, keyMove, siblingsOf, topEndMove } from './treeTableMoves.js';

/** The class each drop mark draws on the row it lands at. */
const MARK_CLASSES = Object.freeze({
  before: 'is-drop-before',
  after: 'is-drop-after',
  into: 'is-drop-into',
});

class TreeTableMover {
  #read;
  dragId = $state('');
  mark = $state(null);
  spoken = $state('');
  pending = $state.raw(null);
  topMove = $derived(
    this.dragId ? topEndMove(this.#read().nodes, this.dragId, this.#read().rules) : null
  );

  constructor(read) {
    this.#read = read;
  }

  /**
   * A reported move's sentence: spoken now for a drop, and for a key held with where the move
   * puts the row and `from`, the nodes it was asked of, until `redrawn` reads other rows.
   */
  heard(move, byKey, sentence, from) {
    if (!byKey) {
      this.spoken = sentence;
      return;
    }
    const { id, parentId, position } = move;
    this.pending = { id, parentId, place: position - 1, sentence, from };
  }

  /** Alt and an arrow on `node`: a movable table takes every one, and an unlocked row may move. */
  key(event, node) {
    const { moving, nodes, rules } = this.#read();
    if (!moving || !event.key.startsWith('Arrow')) return null;
    event.preventDefault();
    return (isMovable(node, true) && keyMove(nodes, node.id, event.key, rules)) || null;
  }

  /**
   * New rows ended the pending key move: its row's id, spoken for, when they draw the row where
   * the move put it, else `''` and the move is dropped unspoken. Rows the move was asked of, as a
   * parent opened for it redraws them, end nothing.
   */
  redrawn(nodes) {
    const pending = this.pending;
    if (!pending || nodes === pending.from) return '';
    this.pending = null;
    const node = nodes.find((entry) => entry.id === pending.id);
    const level =
      node && node.parentId === pending.parentId ? siblingsOf(nodes, node.parentId) : [];
    if (level.indexOf(node) !== pending.place) return '';
    this.spoken = pending.sentence;
    return pending.id;
  }

  /** Whether the dragged row is a top-level one, which the header zone answers, if refused. */
  get dragTop() {
    return this.#read().nodes.some((node) => node.id === this.dragId && node.parentId === '');
  }

  /** The dragged row's label, for the zones' words. */
  get dragLabel() {
    return String(this.#read().nodes.find((node) => node.id === this.dragId)?.row.label ?? '');
  }

  start(event, node) {
    event.dataTransfer?.setData('text/plain', node.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    this.dragId = node.id;
  }

  end() {
    this.dragId = '';
    this.mark = null;
  }

  /**
   * The drop at the pointer, `{ move, mark, at }`: by the row's box, or with no row the zone
   * `where` names, `at` `''` and `zone` that zone.
   */
  #dropAt(event, node, where = '') {
    if (!this.dragId) return null;
    if (!node) return this.topMove && { move: this.topMove, mark: 'end', at: '', zone: where };
    const box = event.currentTarget.getBoundingClientRect();
    const fraction = box.height > 0 ? (event.clientY - box.top) / box.height : 0.5;
    // The left band: the check column and the grip track, up to the grip's right edge.
    const grip = event.currentTarget.querySelector('.fabricate-tree-table-grip');
    const band = Boolean(grip) && event.clientX < grip.getBoundingClientRect().right;
    const { nodes, openIds, rules } = this.#read();
    const open = node.childIds.length > 0 && openIds.has(node.id);
    return dropOn(nodes, this.dragId, node, fraction, open, rules, band);
  }

  over(event, node = null, where = '') {
    const drop = this.#dropAt(event, node, where);
    this.mark = drop && { mark: drop.mark, at: drop.at, zone: drop.zone ?? '' };
    if (!drop) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  }

  /** Clears the mark when a drag leaves `table` for somewhere outside it; answers the unwatch. */
  watchLeave(table) {
    if (!table) return () => {};
    const leave = (event) => {
      if (!table.contains(event.relatedTarget)) this.mark = null;
    };
    table.addEventListener('dragleave', leave);
    return () => table.removeEventListener('dragleave', leave);
  }

  /** Whether the top-level zone `where` is the one the pointer is over. */
  zoneLit(where) {
    return this.mark?.zone === where;
  }

  drop(event, node = null) {
    const found = this.#dropAt(event, node);
    if (this.dragId) event.preventDefault();
    this.end();
    return found?.move ?? null;
  }

  /** The drop-mark class a row draws: `is-drop-before`, `is-drop-after` or `is-drop-into`. */
  markOf(node) {
    return this.mark?.at === node.id ? MARK_CLASSES[this.mark.mark] : '';
  }
}

export const createTreeTableMover = (read) => new TreeTableMover(read);
