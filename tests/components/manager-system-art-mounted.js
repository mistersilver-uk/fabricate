/**
 * The system picture on the settings identity card: picked, saved, cleared and discarded through
 * the same draft as Name and Description.
 */
import assert from 'node:assert/strict';
import { afterEach, before, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { createManagerMounts } from '../helpers/manager/managerMount.js';
import { createManagerQueries } from '../helpers/manager/managerQueries.js';

import { managerComponents, settle, settleBetweenTests } from './manager-mounted-shared.js';

const PICTURE = 'icons/svg/book.svg';

let Component;
let SystemEditViewComponent;
let mounted;
let target;

const queries = createManagerQueries(() => target);
const { navButton } = queries;
const { mountManager } = createManagerMounts({
  queries,
  component: () => Component,
  adopt: (nextMounted, nextTarget) => {
    mounted = nextMounted;
    target = nextTarget;
  },
  adoptStore: () => {},
});

const art = () => target.querySelector(':scope [data-system-art] img');
const dirtyChip = () => target.querySelector('[data-system-details-dirty]');
const submit = () => {
  target
    .querySelector('.manager-system-edit-form')
    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  flushSync();
};
async function flush() {
  await tick();
  flushSync();
}

function mountEditView(props) {
  target = document.createElement('div');
  document.body.appendChild(target);
  mounted = mount(SystemEditViewComponent, { target, props });
  flushSync();
}

/** Register this route’s cases in `manager-mounted.test.js`’s one describe. */
export function registerSystemArtCases() {
  before(async () => {
    ({ Component, SystemEditViewComponent } = await managerComponents());
  });

  afterEach(async () => {
    if (mounted) {
      unmount(mounted);
      mounted = null;
    }
    target?.remove();
    target = null;
    await settleBetweenTests();
  });

  it('SystemEditView: a picked picture is unsaved, saved with the draft, and cleared back to empty', async () => {
    const saves = [];
    const opened = [];
    mountEditView({
      selectedSystem: { id: 'sys1', name: 'System One', resolutionMode: 'simple', features: {} },
      onPickImagePath: async (current) => {
        opened.push(current);
        return PICTURE;
      },
      onSaveDetails: (...args) => {
        saves.push(args);
      },
    });
    assert.ok(!art(), 'no picture shows the empty slot');
    assert.ok(!dirtyChip(), 'a clean form');

    target.querySelector('[data-system-field="img"]').click();
    await flush();
    assert.equal(art()?.getAttribute('src'), PICTURE);
    assert.ok(dirtyChip(), 'a picked picture is unsaved');
    assert.equal(opened.length, 1, 'the file picker opened once');

    submit();
    assert.equal(saves.at(-1)[2], PICTURE, 'Save carries the picked path');

    target.querySelector('[data-system-field="img-clear"]').click();
    await flush();
    assert.ok(!art(), 'Clear returns to the empty slot');
    submit();
    assert.equal(saves.at(-1)[2], '', 'Save after Clear carries no picture');
  });

  it('SystemEditView: a saved picture seeds the slot, and clearing it marks the form unsaved', async () => {
    mountEditView({
      selectedSystem: { id: 'sys1', name: 'S', img: PICTURE, features: {} },
      onPickImagePath: async () => null,
    });
    assert.equal(art()?.getAttribute('src'), PICTURE);
    assert.ok(!dirtyChip(), 'seeded clean');
    target.querySelector('[data-system-field="img-clear"]').click();
    await flush();
    assert.ok(dirtyChip(), 'clearing a saved picture is unsaved');
  });

  it('SystemEditView: a picker that returns nothing leaves the picture alone', async () => {
    mountEditView({
      selectedSystem: { id: 'sys1', name: 'S', features: {} },
      onPickImagePath: async () => null,
    });
    target.querySelector('[data-system-field="img"]').click();
    await flush();
    assert.ok(!art(), 'a cancelled pick sets nothing');
    assert.ok(!dirtyChip(), 'and leaves the form clean');
  });

  it('draws the picture in the library row and its inspector, and the glyph once it fails', async () => {
    mountManager([], { systemImg: PICTURE });
    await settle();
    const pictures = () => [...target.querySelectorAll('img[data-system-art]')];
    assert.equal(pictures().length, 2, 'the row and the inspector');
    assert.ok(pictures().every((img) => img.getAttribute('src') === PICTURE));
    const inInspector = pictures().find((img) => img.closest('.manager-inspector-icon'));
    const tile = inInspector.closest('.manager-inspector-icon');
    inInspector.dispatchEvent(new Event('error'));
    flushSync();
    assert.ok(tile.querySelector('.fa-layer-group'), 'a broken picture falls back');
    assert.equal(pictures().length, 1, 'only the tile that failed');
  });

  it('reverts a picked system picture on discard-and-navigate', async () => {
    mountManager(
      [],
      { confirmDiscardSystemDetailsResult: 'discard' },
      {
        pickImagePath: async () => PICTURE,
      }
    );
    target.querySelector('[aria-label="Edit Alchemy"]').click();
    await settle();
    target.querySelector('[data-system-field="img"]').click();
    await settle();
    assert.ok(dirtyChip(), 'the pick is unsaved');
    navButton('Component Rules').click();
    await settle();
    navButton('System Overview').click();
    await settle();
    assert.ok(!art(), 'the discarded picture is gone');
    assert.ok(!dirtyChip(), 'the chip is clear');
  });
}
