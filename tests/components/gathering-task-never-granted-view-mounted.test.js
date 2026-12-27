/**
 * The never-granted Validation row's View, mounted in the editor: it opens the Drops tab and
 * focuses the first never-granted rule's row.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-never-granted-view-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});

const settle = () => new Promise((done) => setTimeout(done, 0));
const drop = (id, componentId, dropRate) => ({ id, componentId, quantity: 1, dropRate });

describe('the never-granted row’s View', () => {
  it('opens the Drops tab on the first never-granted rule’s row', async () => {
    const root = await harness.mount({
      task: {
        id: 'task-ash',
        name: 'Sift',
        dropRows: [drop('a', 'cmp-ash', 90), drop('b', 'cmp-ore', 5), drop('c', 'cmp-ash', 20)],
        resultGroups: [],
      },
      activeTab: 'validation',
      resolutionMode: 'd100',
      managedItemOptions: [
        { id: 'cmp-ash', name: 'Ash', img: 'icons/ash.webp' },
        { id: 'cmp-ore', name: 'Ore', img: 'icons/ore.webp' },
      ],
      onTabChange: (activeTab) => harness.setProps({ activeTab }),
    });
    root
      .querySelector(
        ':scope [data-gathering-task-validation-check="neverGranted"] [data-gathering-task-validation-view]'
      )
      .click();
    await settle();
    await settle();
    const row = root.querySelector('[data-gathering-task-drop-id="b"]');
    assert.ok(row, 'the Drops tab is open');
    assert.ok(row.contains(document.activeElement), 'focus is in the rule’s row');
  });
});
