/**
 * Mounts published `StatusToggle`s through the page-session seam, as a companion does, in a frame
 * with no Fabricate root, and exposes `__toggle` to the suite: the `onclick` calls each recorded.
 */
import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';
import '../../../src/ui/publishedComponents.svelte.js';

Object.assign(globalThis, { game: { fabricate: { ready: true } } });

const CASES = Object.freeze({ open: {}, closed: { unavailable: true } });
const calls = Object.fromEntries(Object.keys(CASES).map((key) => [key, 0]));

for (const [key, props] of Object.entries(CASES)) {
  const target = document.createElement('div');
  target.dataset.case = key;
  document.body.append(target);
  publishedComponentSeam.publicApi.mount('StatusToggle', {
    target,
    props: {
      on: true,
      label: 'Offered',
      semantics: 'switch',
      ...props,
      onclick: () => {
        calls[key] += 1;
      },
    },
  });
}

Object.assign(globalThis, { __toggle: { calls }, __toggleReady: true });
