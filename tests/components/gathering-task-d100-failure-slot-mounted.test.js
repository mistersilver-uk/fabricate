/**
 * A d100 task's Failure set on its Failure tab, mounted: Simple's reserved Failure slot, drawn
 * apart from the drop rules while results on failure are on or while the task holds a set, so a
 * set a failed attempt awards is always in view. Removing its last row removes the set, and its
 * Validation row lands on it.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-d100-failure-slot-');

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

const COMPONENTS = Object.freeze([{ id: 'cmp-ash', name: 'Ash', img: 'icons/ash.webp' }]);
const DROPS = [{ id: 'row-a', componentId: 'cmp-ash', quantity: 1, dropRate: 10 }];
const FAILURE = {
  id: 'set-failure',
  name: 'Failure',
  role: 'failure',
  results: [{ id: 'r-ash', componentId: 'cmp-ash', quantity: 2 }],
};
const KEPT = { id: 'set-kept', name: 'Kept', results: [] };
const SLOT = '[data-gathering-task-results="d100-failure"] [data-recipe-set-role="failure"]';

/** Mount a d100 task on `tab` under `policy`, recording its patches and tab changes. */
async function mountD100({ policy = 'perRecord', resultGroups = [FAILURE], tab = 'failure' }) {
  const patches = [];
  const tabs = [];
  const root = await harness.mount({
    task: { id: 'task-ash', name: 'Sift', dropRows: DROPS, resultGroups },
    activeTab: tab,
    resolutionMode: 'd100',
    gatheringCheck: { failureResultPolicy: policy, d100: { failureRule: 'natural1' } },
    managedItemOptions: COMPONENTS,
    onUpdateTask: (patch) => {
      patches.push(patch);
    },
    onTabChange: (next) => {
      tabs.push(next);
      void harness.setProps({ activeTab: next });
    },
  });
  return { root, patches, tabs, slot: () => root.querySelector(`:scope ${SLOT}`) };
}

describe('a d100 task’s Failure slot', () => {
  it('draws the set the task holds, apart from the drop rules, whatever the policy', async () => {
    // While results on failure are off the card's lead says the set awards nothing, so no note does.
    for (const [policy, note] of [
      ['perRecord', 'optional'],
      ['never', null],
    ]) {
      const { root, slot } = await mountD100({ policy });
      const card = slot();
      assert.equal(Boolean(card), true, `${policy}: the slot is drawn`);
      assert.equal(card.dataset.recipeResultSetId, 'set-failure', policy);
      assert.equal(card.querySelectorAll('[data-recipe-result-item]').length, 1, policy);
      const drops = root.querySelector(':scope [data-gathering-task-drop-rules]');
      assert.ok(drops === null, `${policy}: the drop rules stay on Drops`);
      const drawn = card.querySelector('[data-recipe-failure-set-note]');
      assert.equal(drawn?.dataset.recipeFailureSetNote ?? null, note, policy);
      await harness.remount();
    }
  });

  it('draws an empty slot while results on failure are on, and none while they are off', async () => {
    const on = await mountD100({ resultGroups: [KEPT] });
    assert.equal(Boolean(on.slot()), true, 'on: an empty slot to fill');
    await harness.remount();
    const off = await mountD100({ policy: 'never', resultGroups: [KEPT] });
    assert.equal(Boolean(off.slot()), false, 'off: nothing to show');
  });

  it('removes the set with its last row, keeping every other set, under either policy', async () => {
    for (const [policy, stays] of [
      ['perRecord', true],
      ['never', false],
    ]) {
      const { root, slot, patches } = await mountD100({ policy, resultGroups: [KEPT, FAILURE] });
      const remove = slot().querySelector('[data-recipe-remove="result-item"]');
      remove.focus();
      remove.click();
      const { resultGroups } = patches.at(-1);
      assert.deepEqual(
        resultGroups.map((group) => group.id),
        ['set-kept'],
        `${policy}: the emptied Failure set is removed`
      );
      await harness.setProps({
        task: { id: 'task-ash', name: 'Sift', dropRows: DROPS, resultGroups },
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
      assert.equal(Boolean(slot()), stays, `${policy}: the slot stays only while results are on`);
      const focused = document.activeElement;
      assert.ok(
        focused !== document.body && root.contains(focused),
        `${policy}: focus stays in the editor`
      );
      if (!stays) assert.ok(focused.matches('[data-gathering-task-panel]'), 'on the panel');
      await harness.remount();
    }
  });

  it('is where its Validation row’s View lands', async () => {
    const view = await mountD100({ tab: 'validation' });
    const row = view.root.querySelector('[data-gathering-task-validation-check="failureSet"]');
    row.querySelector('[data-gathering-task-validation-view]').click();
    await harness.setProps({});
    assert.deepEqual(view.tabs, ['failure']);
    assert.equal(document.activeElement === view.slot(), true, 'the Failure set takes focus');
  });
});
