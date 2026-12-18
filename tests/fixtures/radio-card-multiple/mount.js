/**
 * Mounts one published `RadioCardGroup` under `multiple` through the page-session seam, as a
 * companion does, in a frame with no Fabricate root, and exposes `__multipleCards` to the suite:
 * its `onChange` calls and a `reset` that draws the starting `value` again. The group accepts a
 * change by passing it back in its own `update`, inside `onChange`.
 */
import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';
import '../../../src/ui/publishedComponents.svelte.js';

Object.assign(globalThis, { game: { fabricate: { ready: true } } });

const OPTIONS = Object.freeze([
  { value: 'forage', label: 'Forage', description: 'Gather what grows nearby.' },
  { value: 'hunt', label: 'Hunt' },
  { value: 'mine', label: 'Mine' },
  { value: 'fish', label: 'Fish' },
]);
const START = Object.freeze(['forage', 'hunt']);

const calls = [];
let value = [...START];
const props = () => ({
  options: OPTIONS,
  legend: 'Activities',
  multiple: true,
  max: 2,
  columns: 2,
  countTemplate: '{picked} of {max}',
  capReason: 'Clear one first',
  disabledOptions: [{ value: 'fish', reason: 'No water' }],
  value,
  onChange: (next) => {
    calls.push(next);
    value = next;
    handle.update(props());
  },
});

const edge = (name) => {
  const button = Object.assign(document.createElement('button'), { type: 'button' });
  button.dataset[name] = '';
  button.textContent = name;
  return button;
};

const shell = document.createElement('div');
shell.style.width = '420px';
const target = document.createElement('div');
shell.append(edge('before'), target, edge('after'));
document.body.append(shell);
const handle = publishedComponentSeam.publicApi.mount('RadioCardGroup', {
  target,
  props: props(),
});

Object.assign(globalThis, {
  __multipleCards: {
    calls,
    reset: () => {
      calls.length = 0;
      value = [...START];
      handle.update(props());
    },
  },
  __multipleCardsReady: true,
});
