/**
 * `pageTarget` over a scrolled track of twelve 200px items 12px apart in a 648px box with 4px of
 * scroll padding, in both writing directions: the item a step lands on follows the reading
 * direction, so the second step in a right-to-left track goes on, and a step back returns a page.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { pageTarget } from '../../src/ui/svelte/util/shelfScroll.js';

const COUNT = 12;
const WIDTH = 200;
const PITCH = 212;
const BOX = 648;
const PAD = 4;
const PAGE = Math.floor(BOX / PITCH);

const box = (left, width) => ({ left, right: left + width, width });

/** A track whose item `first` sits at the start edge, as the browser would snap it. */
function track(dir, first) {
  const scrolled = first * PITCH;
  const items = Array.from({ length: COUNT }, (_, at) => ({
    getBoundingClientRect: () =>
      dir === 'rtl'
        ? box(BOX - PAD - WIDTH - at * PITCH + scrolled, WIDTH)
        : box(PAD + at * PITCH - scrolled, WIDTH),
  }));
  return {
    children: items,
    clientWidth: BOX,
    getBoundingClientRect: () => box(0, BOX),
  };
}

const original = globalThis.getComputedStyle;
const styleFor = (dir) => () => ({
  direction: dir,
  scrollPaddingLeft: `${PAD}px`,
  scrollPaddingRight: `${PAD}px`,
});
afterEach(() => Reflect.set(globalThis, 'getComputedStyle', original));

for (const dir of ['ltr', 'rtl']) {
  describe(`pageTarget in a ${dir} track`, () => {
    for (const first of [0, 1, 3, 6, 9, 11]) {
      it(`steps a page from item ${first}`, () => {
        Reflect.set(globalThis, 'getComputedStyle', styleFor(dir));
        const shelf = track(dir, first);
        const land = (direction) => shelf.children.indexOf(pageTarget(shelf, direction));
        assert.equal(land(1), Math.min(COUNT - 1, first + PAGE));
        assert.equal(land(-1), Math.max(0, first - PAGE));
      });
    }
  });
}
