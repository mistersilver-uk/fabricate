/**
 * Mounts the published `SortableList` with its `row` slot through the page-session seam, as a
 * companion does: each item's host holds a name field, a duration field and a line of text.
 * `?open=1` draws `alwaysOpen` with a `body` of the companion's own. The companion holds `items`
 * and passes each reorder back through `update`; the calls are recorded on
 * `globalThis.__rows`: `reorders` as `[from, to]` pairs and `toggles`.
 */
import '../../../src/ui/publishedComponents.svelte.js';
import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

Object.assign(globalThis, { game: { fabricate: { ready: true } } });

const params = new URLSearchParams(globalThis.location.search);
const open = params.get('open') === '1';
const reorders = [];
const toggles = [];
let items = [
  { id: 'prep', label: 'Prepare the cauldron and the moonpetal infusion' },
  { id: 'cast', label: 'Cast' },
  { id: 'cure', label: 'Cure' },
];

const props = () => ({
  items,
  ariaLabel: 'Stages',
  numbered: true,
  removable: true,
  row: true,
  ...(open && { alwaysOpen: true, body: true }),
  onRemove: () => {},
  onToggle: (id) => {
    toggles.push(id);
  },
  onReorder: (from, to) => {
    reorders.push([from, to]);
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    items = next;
    handle.update(props());
  },
});

const target = document.querySelector('[data-fixture-target]');
const handle = publishedComponentSeam.publicApi.mount('SortableList', { target, props: props() });

for (const { id, label } of items) {
  const host = handle.slot('row', id);
  const line = document.createElement('div');
  line.className = 'fixture-line';
  const name = Object.assign(document.createElement('input'), { value: label });
  name.className = 'fixture-name';
  name.setAttribute('aria-label', `Name of ${label}`);
  const time = Object.assign(document.createElement('input'), { value: '2 hours' });
  time.className = 'fixture-time';
  time.setAttribute('aria-label', `Duration of ${label}`);
  const note = Object.assign(document.createElement('span'), { textContent: 'Runs first' });
  line.append(name, time, note);
  host.append(line);
  if (open) handle.slot('body', id).append(document.createTextNode('Body'));
}

Object.assign(globalThis, { __rows: { reorders, toggles }, __rowsReady: true });
