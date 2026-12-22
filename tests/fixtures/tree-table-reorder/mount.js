/**
 * A published `TreeTable` mounted through the real seam in a Fabricate window, for
 * `tree-table-reorder-rendered.test.js`: a reorderable, reparenting category tree whose
 * `onReorder` records each move as `globalThis.__treeMoves` and applies it by `update`, as a
 * companion's store would.
 */
import '../../../src/ui/publishedComponents.svelte.js';
import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

// ratchet-exempt(lint): the seam's ready check reads Foundry's `game`, which this page stands in for
globalThis.game = { fabricate: { ready: true } };

const { mount } = publishedComponentSeam.publicApi;

let rows = [
  { id: 'work', label: 'Work for others', icon: 'fas fa-folder', locked: true, uses: 0 },
  { id: 'bounty', parentId: 'work', label: 'Bounty', icon: 'fas fa-tag', locked: true, uses: 1 },
  { id: 'patrol', parentId: 'work', label: 'Patrol', icon: 'fas fa-tag', uses: 2 },
  { id: 'learn', label: 'Learning', icon: 'fas fa-folder', locked: true, uses: 0 },
  { id: 'guild', parentId: 'learn', label: 'Guild examination', icon: 'fas fa-tag', uses: 1 },
  { id: 'travel', label: 'Travel', icon: 'fas fa-tag', uses: 4 },
  { id: 'misc', label: 'Odd jobs', icon: 'fas fa-tag', uses: 5 },
];
const moves = [];

/** The rows with `id` filed under `parentId` at `index` among that level's other unlocked rows. */
function applied(id, parentId, index) {
  const row = { ...rows.find((entry) => entry.id === id), parentId };
  const rest = rows.filter((entry) => entry.id !== id);
  const level = rest.filter((entry) => (entry.parentId ?? '') === parentId && !entry.locked);
  const before = level[index];
  const at = before ? rest.indexOf(before) : rest.length;
  return [...rest.slice(0, at), row, ...rest.slice(at)];
}

const frame = document.createElement('div');
frame.className = 'application fabricate fabricate-app';
frame.dataset.fabricateTheme = 'fabricate';
const content = document.createElement('section');
content.className = 'window-content';
frame.append(content);
document.body.append(frame);

const target = document.createElement('div');
target.dataset.case = 'reorder';
target.style.width = '640px';
content.append(target);

const props = {
  columns: [
    { key: 'label', label: 'Category', rowHeader: true },
    { key: 'uses', label: 'Activities', cell: 'figure' },
  ],
  ariaLabel: 'Categories',
  lockedLabel: 'Built in',
  checkable: true,
  checkedIds: rows.map((row) => row.id),
  reorderable: true,
  reparent: true,
  pinLocked: true,
  idStem: 'reorder',
};
function onReorder(id, parentId, index) {
  moves.push([id, parentId, index]);
  rows = applied(id, parentId, index);
  handle.update({ ...props, rows, onReorder });
}
const handle = mount('TreeTable', { target, props: { ...props, rows, onReorder } });

// ratchet-exempt(lint): the page's record of every reported move, which the rendered suite reads
globalThis.__treeMoves = moves;
// ratchet-exempt(lint): the page's ready mark, which the rendered suite waits for
globalThis.__treeTableReady = true;
