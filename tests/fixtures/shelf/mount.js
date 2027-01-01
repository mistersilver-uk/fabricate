/**
 * Mounts `Shelf` fixtures for `tests/components/shelf-rendered.test.js` and exposes `__shelf`:
 * each case's `setCount` and the `onViewAll` presses it recorded.
 */
import { mount } from 'svelte';

import Host from './Host.svelte';

const CASES = Object.freeze([
  ['wide', 12, 'ltr'],
  ['few', 2, 'ltr'],
  ['mid', 4, 'ltr'],
  ['rtl', 12, 'rtl'],
]);

const presses = [];
const cases = {};

for (const [name, count, dir] of CASES) {
  const target = document.createElement('div');
  target.dataset.case = name;
  target.dir = dir;
  target.style.width = '640px';
  document.querySelector('#frame').append(target);
  cases[name] = mount(Host, {
    target,
    props: {
      count,
      onViewAll: () => {
        presses.push(name);
      },
    },
  });
}

Object.assign(globalThis, {
  __shelf: { cases, presses },
  __shelfReady: true,
});
