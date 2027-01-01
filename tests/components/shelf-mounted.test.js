/**
 * `Shelf` mounted: what it draws for its items, the arrows' availability from the track's measured
 * extent, the Left and Right keys between items, and the observers it leaves behind.
 * Limit: happy-dom lays nothing out, so each test states the track's extent and
 * `shelf-rendered.test.js` holds the real geometry.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { createRawSnippet } from '../../node_modules/svelte/src/index-client.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const SHELF = 'src/ui/svelte/components/Shelf.svelte';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-shelf-',
  rawModules: [
    'src/ui/svelte/util/backNavigationInput.js',
    'src/ui/svelte/util/modalFocus.js',
    'src/ui/svelte/util/shelfScroll.js',
    'src/ui/svelte/util/foundryTooltip.js',
    'src/ui/svelte/util/focusTooltip.svelte.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    SHELF,
  ],
  componentPath: SHELF,
});

const TITLE = 'Favourites';
const items = (count) => Array.from({ length: count }, (_, at) => ({ id: `item-${at}` }));
const cell = createRawSnippet((entry) => ({
  render: () => `<button type="button" data-item="${entry().id}">${entry().id}</button>`,
}));

let restoreI18n;
let observers;
const RealObserver = globalThis.ResizeObserver;

/** A `ResizeObserver` that records what it watches and is driven by `fire`. */
class RecordingObserver {
  constructor(callback) {
    this.callback = callback;
    this.watching = new Set();
    this.live = true;
    observers.push(this);
  }
  observe(node) {
    this.watching.add(node);
  }
  disconnect() {
    this.live = false;
  }
  unobserve() {}
}

function fire() {
  const watching = observers.filter(({ live }) => live);
  for (const observer of watching) observer.callback([]);
}

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  return harness.teardown();
});
beforeEach(() => {
  observers = [];
  Reflect.set(globalThis, 'ResizeObserver', RecordingObserver);
});
afterEach(() => {
  harness.remount();
  Reflect.set(globalThis, 'ResizeObserver', RealObserver);
});

const props = (over = {}) => ({ title: TITLE, items: items(5), item: cell, ...over });
const trackOf = (root) => root.querySelector('[role="list"]');
const arrows = (root) => [...root.querySelectorAll('.fabricate-icon-button')];

/** Gives the track a measured extent and position, then lets the shelf read it. */
function lay(track, { client = 300, scroll = 900, left = 0 } = {}) {
  for (const [name, value] of Object.entries({ clientWidth: client, scrollWidth: scroll })) {
    Object.defineProperty(track, name, { value, configurable: true });
  }
  track.scrollLeft = left;
  fire();
}

async function settled() {
  await new Promise((done) => setImmediate(done));
}

describe('Shelf items', () => {
  it('draws nothing with no items', async () => {
    const root = await harness.mount(props({ items: [] }));
    assert.ok(!root.querySelector('section'), 'no region');
    assert.ok(!root.querySelector('h2'), 'no heading');
  });

  it('draws a region named by its heading, with a list of the items', async () => {
    const root = await harness.mount(props({ level: 4 }));
    const region = root.querySelector('section');
    const heading = root.querySelector('h4');
    assert.ok(Boolean(heading), 'the level sets the heading');
    assert.equal(heading.textContent, TITLE);
    assert.equal(region.getAttribute('aria-labelledby'), heading.id);
    assert.equal(trackOf(root).querySelectorAll(':scope > li').length, 5);
  });

  it('draws a heading level outside 2 to 6 as level 2', async () => {
    const root = await harness.mount(props({ level: 9 }));
    assert.ok(Boolean(root.querySelector('h2')));
  });

  it('draws at most 12 items and counts every one in View all', async () => {
    const opened = [];
    const root = await harness.mount(
      props({
        items: items(15),
        onViewAll: () => {
          opened.push(1);
        },
      })
    );
    assert.equal(trackOf(root).querySelectorAll(':scope > li').length, 12);
    const viewAll = root.querySelector('.fabricate-button');
    assert.equal(
      viewAll.getAttribute('aria-label'),
      rendered('FABRICATE.Common.Shelf.ViewAllNamed', { count: '15', title: TITLE })
    );
    viewAll.click();
    assert.equal(opened.length, 1);
  });

  it('draws no View all without a handler', async () => {
    const root = await harness.mount(props());
    assert.equal(root.querySelectorAll('.fabricate-button').length, 0);
  });

  it('follows a change of items', async () => {
    const root = await harness.mount(props());
    await harness.setProps({ items: items(2) });
    assert.equal(trackOf(root).querySelectorAll(':scope > li').length, 2);
    await harness.setProps({ items: [] });
    assert.ok(!root.querySelector('section'));
  });
});

describe('Shelf arrows', () => {
  it('draws no arrow while the items fit', async () => {
    const root = await harness.mount(props());
    lay(trackOf(root), { client: 300, scroll: 300 });
    await settled();
    assert.equal(arrows(root).length, 0);
  });

  it('names each arrow with the title and makes the first unavailable at the start', async () => {
    const root = await harness.mount(props());
    lay(trackOf(root));
    await settled();
    const [previous, next] = arrows(root);
    assert.equal(
      previous.getAttribute('aria-label'),
      rendered('FABRICATE.Common.Shelf.Previous', { title: TITLE })
    );
    assert.equal(
      next.getAttribute('aria-label'),
      rendered('FABRICATE.Common.Shelf.Next', { title: TITLE })
    );
    assert.equal(previous.getAttribute('aria-disabled'), 'true');
    assert.notEqual(next.getAttribute('aria-disabled'), 'true');
  });

  it('makes the second unavailable at the end and the first available after it', async () => {
    const root = await harness.mount(props());
    const track = trackOf(root);
    lay(track, { client: 300, scroll: 900, left: 600 });
    track.dispatchEvent(new globalThis.Event('scroll'));
    await settled();
    const [previous, next] = arrows(root);
    assert.notEqual(previous.getAttribute('aria-disabled'), 'true');
    assert.equal(next.getAttribute('aria-disabled'), 'true');
  });

  it('reads the extent again when an item changes size', async () => {
    const root = await harness.mount(props());
    const track = trackOf(root);
    lay(track, { scroll: 300 });
    await settled();
    assert.equal(arrows(root).length, 0);
    lay(track, { scroll: 900 });
    await settled();
    assert.equal(arrows(root).length, 2);
  });

  it('counts a distance from the end as the end in a right-to-left track', async () => {
    const root = await harness.mount(props());
    const track = trackOf(root);
    lay(track, { client: 300, scroll: 900, left: -600 });
    track.dispatchEvent(new globalThis.Event('scroll'));
    await settled();
    assert.equal(arrows(root)[1].getAttribute('aria-disabled'), 'true');
  });
});

describe('Shelf keys', () => {
  const press = (target, key, init = {}) => {
    const event = new globalThis.KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    target.dispatchEvent(event);
    return event;
  };
  const focused = () => document.activeElement?.dataset.item;
  const itemButton = (root, id) => root.querySelector(`[data-item="${id}"]`);

  it('moves focus one item with Right and back with Left', async () => {
    const root = await harness.mount(props());
    const first = itemButton(root, 'item-0');
    first.focus();
    const event = press(first, 'ArrowRight');
    assert.ok(event.defaultPrevented);
    assert.equal(focused(), 'item-1');
    press(itemButton(root, 'item-1'), 'ArrowLeft');
    assert.equal(focused(), 'item-0');
  });

  it('stops at either end without wrapping', async () => {
    const root = await harness.mount(props());
    const first = itemButton(root, 'item-0');
    first.focus();
    assert.ok(!press(first, 'ArrowLeft').defaultPrevented);
    assert.equal(focused(), 'item-0');
    const last = itemButton(root, 'item-4');
    last.focus();
    assert.ok(!press(last, 'ArrowRight').defaultPrevented);
    assert.equal(focused(), 'item-4');
  });

  it('keeps the key in a text field, with a modifier, once handled and while composing', async () => {
    const field = createRawSnippet((entry) => ({
      render: () => `<input type="text" data-item="${entry().id}" />`,
    }));
    const root = await harness.mount(props({ item: field }));
    const first = itemButton(root, 'item-0');
    first.focus();
    for (const init of [
      { ctrlKey: true },
      { altKey: true },
      { metaKey: true },
      { shiftKey: true },
    ]) {
      assert.ok(!press(first, 'ArrowRight', init).defaultPrevented, 'a modified key is left');
    }
    assert.ok(!press(first, 'ArrowRight').defaultPrevented, 'a text field keeps the key');
    const composing = press(first, 'ArrowRight', { isComposing: true });
    assert.ok(!composing.defaultPrevented, 'a composition keeps the key');
    assert.equal(focused(), 'item-0');
  });

  it('leaves a key something else already handled', async () => {
    const root = await harness.mount(props());
    const first = itemButton(root, 'item-0');
    first.focus();
    first.addEventListener('keydown', (event) => event.preventDefault());
    press(first, 'ArrowRight');
    assert.equal(focused(), 'item-0');
  });

  it('reverses Left and Right in a right-to-left track', async () => {
    const root = await harness.mount(props());
    const track = trackOf(root);
    track.style.direction = 'rtl';
    lay(track);
    await settled();
    const first = itemButton(root, 'item-0');
    first.focus();
    press(first, 'ArrowLeft');
    assert.equal(focused(), 'item-1');
  });
});

describe('Shelf keys between differently built items', () => {
  const press = (target, key = 'ArrowRight') => {
    const event = new globalThis.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  };
  const focused = () => document.activeElement?.dataset.item;
  const build = (render) => createRawSnippet((entry) => ({ render: () => render(entry().id) }));

  it('skips an item with no control', async () => {
    const mixed = build((id) =>
      id === 'item-1'
        ? '<span>No control</span>'
        : `<button type="button" data-item="${id}">x</button>`
    );
    const root = await harness.mount(props({ item: mixed }));
    root.querySelector('[data-item="item-0"]').focus();
    press(document.activeElement);
    assert.equal(focused(), 'item-2');
    press(document.activeElement, 'ArrowLeft');
    assert.equal(focused(), 'item-0');
  });

  it("goes from a card's second control to the next card's first", async () => {
    const card = build(
      (id) =>
        `<div><button type="button" data-item="${id}">a</button><button type="button" data-item="${id}-more">b</button></div>`
    );
    const root = await harness.mount(props({ item: card }));
    root.querySelector('[data-item="item-0-more"]').focus();
    press(document.activeElement);
    assert.equal(focused(), 'item-1');
  });

  const OWNERS = {
    range: (id) => `<input type="range" data-item="${id}" />`,
    radio: (id) => `<input type="radio" data-item="${id}" />`,
    slider: (id) => `<div role="slider" tabindex="0" data-item="${id}"></div>`,
    spinbutton: (id) => `<div role="spinbutton" tabindex="0" data-item="${id}"></div>`,
    'radio role': (id) => `<div role="radio" tabindex="0" data-item="${id}"></div>`,
    tab: (id) => `<div role="tab" tabindex="0" data-item="${id}"></div>`,
    'menu item': (id) =>
      `<div role="menu"><div role="menuitem" tabindex="0" data-item="${id}"></div></div>`,
    option: (id) =>
      `<div role="listbox"><div role="option" tabindex="0" data-item="${id}"></div></div>`,
  };
  for (const [name, render] of Object.entries(OWNERS)) {
    it(`leaves Left and Right to a ${name}`, async () => {
      const root = await harness.mount(props({ item: build(render) }));
      const control = root.querySelector('[data-item="item-0"]');
      control.focus();
      assert.ok(!press(control).defaultPrevented);
      assert.equal(focused(), 'item-0');
    });
  }
});

describe('Shelf focus when the arrows leave', () => {
  async function holdNext(over) {
    const root = await harness.mount(props(over));
    const track = trackOf(root);
    lay(track);
    await settled();
    arrows(root)[1].focus();
    lay(track, { client: 300, scroll: 300 });
    await settled();
    return root;
  }

  it('hands focus to View all when the shelf has one', async () => {
    const root = await holdNext({ onViewAll: () => {} });
    const onViewAll = document.activeElement === root.querySelector('.fabricate-button');
    assert.ok(onViewAll);
  });

  it("hands focus to the first item's control otherwise", async () => {
    await holdNext({});
    assert.equal(document.activeElement?.dataset.item, 'item-0');
  });
});

describe('Shelf teardown', () => {
  it('disconnects every observer when unmounted', async () => {
    await harness.mount(props());
    assert.ok(
      observers.some((observer) => observer.live),
      'the shelf observes its track'
    );
    harness.remount();
    assert.ok(
      observers.every((observer) => !observer.live),
      'no observer is left watching'
    );
  });

  it('watches the new items after they change and lets the old observer go', async () => {
    await harness.mount(props());
    const before = observers.filter((observer) => observer.live).length;
    await harness.setProps({ items: items(3) });
    assert.equal(observers.filter((observer) => observer.live).length, before);
    assert.ok(observers.length > before, 'a new observer replaced the old one');
  });
});
