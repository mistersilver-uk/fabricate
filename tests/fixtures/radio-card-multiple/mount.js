/**
 * Mounts one published `RadioCardGroup` under `multiple` through the page-session seam, as a
 * companion does, in a frame with no Fabricate root, and exposes `__multipleCards` to the suite:
 * its `onChange` calls and a `reset` that draws the starting `value` again. The group accepts a
 * change by passing it back in its own `update`, inside `onChange`. A second group beneath it,
 * hooked `data-reason-only`, states a cap reason and no count, and starts below its cap of one.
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
const reasonTarget = document.createElement('div');
shell.append(edge('before'), target, edge('after'), reasonTarget);
document.body.append(shell);
const handle = publishedComponentSeam.publicApi.mount('RadioCardGroup', {
  target,
  props: props(),
});

let reasonValue = [];
const reasonProps = () => ({
  options: [
    { value: 'north', label: 'North' },
    { value: 'south', label: 'South' },
  ],
  legend: 'Road',
  multiple: true,
  max: 1,
  capReason: 'One road at a time',
  value: reasonValue,
  'data-reason-only': '',
  onChange: (next) => {
    reasonValue = next;
    reasonHandle.update(reasonProps());
  },
});
const reasonHandle = publishedComponentSeam.publicApi.mount('RadioCardGroup', {
  target: reasonTarget,
  props: reasonProps(),
});

Object.assign(globalThis, {
  __multipleCards: {
    calls,
    reset: () => {
      calls.length = 0;
      value = [...START];
      handle.update(props());
      reasonValue = [];
      reasonHandle.update(reasonProps());
    },
  },
  __multipleCardsReady: true,
});
