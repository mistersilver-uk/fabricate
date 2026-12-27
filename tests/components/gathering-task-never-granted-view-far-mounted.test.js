/**
 * The never-granted row's View reaches its rule wherever the list has it: ranked sixth or lower,
 * since the list has no pages, and behind a search the GM left on the Drops tab.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-never-granted-far-');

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

const settle = () => new Promise((done) => setTimeout(done, 0));
const drop = (id, componentId, dropRate) => ({ id, componentId, quantity: 1, dropRate });
// Seven rules at 1% to 7%, each granted on its own face, then a 5% rule ranked eighth, which the
// 5% rule above it always beats.
const ROWS = [
  ...['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, index) => drop(id, 'cmp-ash', index + 1)),
  drop('h', 'cmp-ore', 5),
];

async function mountOn(activeTab) {
  return harness.mount({
    task: { id: 'task-ash', name: 'Sift', dropRows: ROWS, resultGroups: [] },
    activeTab,
    resolutionMode: 'd100',
    managedItemOptions: [
      { id: 'cmp-ash', name: 'Ash', img: 'icons/ash.webp' },
      { id: 'cmp-ore', name: 'Ore', img: 'icons/ore.webp' },
    ],
    onTabChange: (tab) => harness.setProps({ activeTab: tab }),
  });
}

async function view(root) {
  root
    .querySelector(
      ':scope [data-gathering-task-validation-check="neverGranted"] [data-gathering-task-validation-view]'
    )
    .click();
  await settle();
  await settle();
  const row = root.querySelector('[data-gathering-task-drop-id="h"]');
  assert.ok(row, 'the rule’s row is drawn');
  assert.ok(row.contains(document.activeElement), 'focus is in the rule’s row');
}

describe('the never-granted row’s View, far down the list', () => {
  it('focuses a rule ranked eighth, the list having no pages', async () => {
    await view(await mountOn('validation'));
  });

  it('focuses a rule a search on the Drops tab had hidden', async () => {
    const root = await mountOn('results');
    const search = root.querySelector(':scope [data-gathering-drop-search] input');
    search.value = 'ash';
    search.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await settle();
    assert.equal(Boolean(root.querySelector('[data-gathering-task-drop-id="h"]')), false);
    await harness.setProps({ activeTab: 'validation' });
    await view(root);
  });
});
