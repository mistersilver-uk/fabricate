/**
 * `TreeTable`'s moves: Alt and an arrow on a row, and the pointer's drag from a grip to a row or
 * to the top-level zones. `key` and `drop` answer the move asked for, or `null`, which the table
 * reports from its own handler; `heard` then holds its sentence, spoken at once for a drop and
 * kept in `pending` for a key until its row is redrawn. `read()` answers the table's current
 * `{ nodes, openIds, rules, moving }`.
 */
import { dropOn, isMovable, keyMove, topEndMove } from './treeTableMoves.js';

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

  /** A reported move's sentence: spoken now for a drop, pending its redrawn row for a key. */
  heard(move, byKey, sentence) {
    if (byKey) this.pending = { id: move.id, sentence };
    else this.spoken = sentence;
  }

  /** Alt and an arrow on `node`: a movable table takes every one, and an unlocked row may move. */
  key(event, node) {
    const { moving, nodes, rules } = this.#read();
    if (!moving || !event.key.startsWith('Arrow')) return null;
    event.preventDefault();
    return (isMovable(node, true) && keyMove(nodes, node.id, event.key, rules)) || null;
  }

  /** Focus has landed on the pending move's row, so its sentence is spoken. */
  settle() {
    this.spoken = this.pending?.sentence ?? this.spoken;
    this.pending = null;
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

  /** The drop at the pointer, `{ move, mark, at }`: by the row's box, or the zones' with no row. */
  #dropAt(event, node) {
    if (!this.dragId) return null;
    if (!node) return this.topMove && { move: this.topMove, mark: 'end', at: '' };
    const box = event.currentTarget.getBoundingClientRect();
    const fraction = box.height > 0 ? (event.clientY - box.top) / box.height : 0.5;
    const { nodes, openIds, rules } = this.#read();
    const open = node.childIds.length > 0 && openIds.has(node.id);
    return dropOn(nodes, this.dragId, node, fraction, open, rules);
  }

  over(event, node = null) {
    const drop = this.#dropAt(event, node);
    this.mark = drop && { mark: drop.mark, at: drop.at };
    if (!drop) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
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
