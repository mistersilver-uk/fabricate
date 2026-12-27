/**
 * A d100 task's Drops tab, mounted: the tab named Drops with its rule count, the notes that say
 * how the rules are read leading the rules, the never-granted warning above them naming its rule,
 * and the Count column a rolled amount widens.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-drops-tab-');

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

const TASKS = 'FABRICATE.Admin.Manager.Environment.Tasks';
const COMPONENTS = Object.freeze([
  { id: 'cmp-ash', name: 'Ash', img: 'icons/ash.webp' },
  { id: 'cmp-ore', name: 'Ore', img: 'icons/ore.webp' },
]);
const drop = (id, componentId, dropRate) => ({ id, componentId, quantity: 1, dropRate });

async function mountTask({ mode = 'd100', dropRows, rewardRules = null }) {
  return harness.mount({
    task: { id: 'task-ash', name: 'Sift', dropRows, resultGroups: [] },
    activeTab: 'results',
    resolutionMode: mode,
    rewardRules,
    managedItemOptions: COMPONENTS,
  });
}

describe('a d100 task’s Drops tab', () => {
  it('names its tab Drops, counting the rules, and leaves other modes on Results', async () => {
    const root = await mountTask({ dropRows: [drop('a', 'cmp-ash', 5), drop('b', 'cmp-ore', 50)] });
    const tab = root.querySelector('[data-gathering-task-tab="results"]');
    assert.ok(mentions(tab.textContent, `${TASKS}.Tabs.Drops`));
    assert.equal(tab.getAttribute('aria-label'), `${localized(`${TASKS}.Tabs.Drops`)}, 2`);
    await harness.remount();
    const routed = await mountTask({ mode: 'routed', dropRows: [] });
    const results = routed.querySelector('[data-gathering-task-tab="results"]');
    assert.ok(mentions(results.textContent, `${TASKS}.Tabs.Results`));
    assert.equal(results.hasAttribute('aria-label'), false, 'no count to name');
  });

  it('leads the rules with the intro and the three rules, the Modifier one with its sources', async () => {
    const root = await mountTask({
      dropRows: [drop('a', 'cmp-ash', 5)],
      rewardRules: { rewardSelectionMode: 'rarestDrop' },
    });
    const notes = root.querySelector('[data-gathering-task-drop-notes]');
    assert.ok(notes.nextElementSibling.matches('[data-gathering-task-drops-table]'));
    assert.ok(mentions(notes.textContent, `${TASKS}.DropRuleNotes.IntroRarest`));
    assert.deepEqual(
      [...notes.querySelectorAll('[data-gathering-task-drop-note]')].map(
        (li) => li.dataset.gatheringTaskDropNote
      ),
      ['rewardSelectionMode', 'dropModifierMode', 'biomeModifierAggregation']
    );
    const modifier = notes.querySelector('[data-gathering-task-drop-note="dropModifierMode"]');
    assert.ok(mentions(modifier.textContent, `${TASKS}.DropRuleNotes.ModifierSources`));
  });

  it('warns above the rules while a rule is never granted, and not once it is moved up', async () => {
    const task = (dropRows) => ({ id: 'task-ash', name: 'Sift', dropRows, resultGroups: [] });
    const ash = drop('a', 'cmp-ash', 90);
    const ore = drop('b', 'cmp-ore', 5);
    const root = await mountTask({ dropRows: [ash, ore] });
    const stack = () => root.querySelector('[data-notice-position="stack"]');
    const named = localized(`${TASKS}.Validation.NeverGrantedOne`, { name: 'Ore' });
    assert.ok(stack().textContent.includes(named), 'the warning names the rule');
    await harness.setProps({ task: task([ore, ash]) });
    assert.equal(Boolean(stack()), false, 'the rarer rule first is granted');
  });

  it('lets a rolled amount set its Count column’s width, which a fixed amount keeps at 56px', async () => {
    // No Rewards rule given, so no rank column: Component, Drop chance, Count, Modifiers.
    const countCol = (root) =>
      root.querySelectorAll(':scope [data-gathering-task-drops-table] col')[2];
    const fixed = await mountTask({ dropRows: [drop('a', 'cmp-ash', 5)] });
    assert.equal(countCol(fixed).style.width, '56px');
    await harness.remount();
    const rolled = { ...drop('a', 'cmp-ash', 5), quantityFormula: '2d6 + @abilities.str.mod' };
    assert.equal(countCol(await mountTask({ dropRows: [rolled] })).style.width, '');
  });
});
