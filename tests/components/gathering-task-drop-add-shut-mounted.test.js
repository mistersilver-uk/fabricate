/**
 * Add drop rule focuses the new rule's search with its list shut, so a second press at the same
 * point adds a second rule and picks nothing, and the GM's first click on the field opens the list.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-drop-add-shut-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

const COMPONENTS = Object.freeze([
  { id: 'cmp-ash', name: 'Ash', img: 'icons/ash.webp' },
  { id: 'cmp-ore', name: 'Ore', img: 'icons/ore.webp' },
]);
const settle = () => new Promise((done) => setTimeout(done, 0));
const drop = (id) => ({ id, componentId: '', quantity: 1, dropRate: 25 });
const taskOf = (dropRows) => ({ id: 'task-ash', name: 'Sift', dropRows, resultGroups: [] });

/** Mounts the Drops tab with an adder that appends and selects a blank rule each press. */
async function mountAdding() {
  let rows = [];
  const updates = [];
  const root = await harness.mount({
    task: taskOf(rows),
    activeTab: 'results',
    resolutionMode: 'd100',
    managedItemOptions: COMPONENTS,
    onUpdateTask: (...args) => {
      updates.push(args);
    },
    onAddDrop: () => {
      const added = drop(`new-${rows.length + 1}`);
      rows = [...rows, added];
      return harness.setProps({ task: taskOf(rows), selectedDropId: added.id });
    },
  });
  const doc = root.ownerDocument;
  const listed = () => [...doc.querySelectorAll('[data-recipe-option-suggestion]')];
  const searchOf = (id) =>
    root.querySelector(
      `:scope [data-gathering-task-drop-id="${id}"] .manager-recipe-option-name-field input`
    );
  const add = async () => {
    root.querySelector('[data-gathering-add-drop="footer"]').click();
    await settle();
    await settle();
  };
  return { root, doc, updates, listed, searchOf, add, rowCount: () => rows.length };
}

describe('Add drop rule’s focus', () => {
  it('leaves the new rule’s list shut, so a second press adds a rule and picks nothing', async () => {
    const { doc, updates, listed, searchOf, add, rowCount } = await mountAdding();
    await add();
    assert.ok(doc.activeElement === searchOf('new-1'));
    assert.deepEqual(listed(), []);
    assert.equal(searchOf('new-1').getAttribute('aria-expanded'), 'false');
    await add();
    assert.equal(rowCount(), 2);
    assert.ok(doc.activeElement === searchOf('new-2'));
    assert.deepEqual(listed(), []);
    assert.deepEqual(updates, []);
  });

  it('opens the list on the GM’s first click into the new rule’s search', async () => {
    const { listed, searchOf, add } = await mountAdding();
    await add();
    searchOf('new-1').click();
    await settle();
    assert.deepEqual(
      listed().map((node) => node.getAttribute('data-recipe-option-suggestion')),
      ['cmp-ash', 'cmp-ore']
    );
  });
});
