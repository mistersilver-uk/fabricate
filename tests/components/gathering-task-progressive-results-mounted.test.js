/**
 * A Progressive task's Results tab, mounted. Where the system stores Progressive, the tab authors
 * the one result set the engine spends the check's value down, in order: each step a component
 * whose own DC is its cost, reordered and saved as the task's result order. A legacy world keeps
 * its pointer to Overview's mode card, pinned in `gathering-task-editor-stepper-mounted.test.js`.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { TASK_TABS } from '../helpers/gatheringTaskOverrideCopy.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';

const SUMMARY = 'FABRICATE.Admin.Manager.Component.Complications.Summary';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-progressive-');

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
  {
    id: 'cmp-hide',
    name: 'Hide',
    difficulty: 5,
    complications: [{ id: 'cx-craft', name: 'Scorched', activities: { crafting: true } }],
  },
  {
    id: 'cmp-shard',
    name: 'Shard',
    difficulty: 3,
    complications: [{ id: 'cx-gather', name: 'Cut hand', activities: { gathering: true } }],
  },
]);

const task = () => ({
  id: 'task-hunt',
  name: 'Hunt',
  dropRows: [],
  resultGroups: [
    {
      id: 'steps',
      name: '',
      results: [
        { id: 'step-hide', componentId: 'cmp-hide' },
        { id: 'step-shard', componentId: 'cmp-shard' },
      ],
    },
  ],
});

/** Mount the Results tab of a Progressive task, recording each patch and each Edit. */
async function mountProgressive(props = {}) {
  const patches = [];
  const opened = [];
  const root = await harness.mount({
    task: task(),
    activeTab: 'results',
    resolutionMode: 'progressive',
    managedItemOptions: COMPONENTS,
    onUpdateTask: (patch) => {
      patches.push(patch);
    },
    onOpenComponent: (id) => {
      opened.push(id);
    },
    ...props,
  });
  const panel = root.querySelector(
    ':scope [role="tabpanel"] [data-gathering-task-results="progressive"]'
  );
  const rows = () => [...(panel?.querySelectorAll('[data-recipe-result-row]') ?? [])];
  return { root, panel, rows, patches, opened };
}

describe('a Progressive task`s Results tab where the system stores Progressive', () => {
  it('draws the one result set as ordered steps, each costing its component`s DC', async () => {
    const { panel, rows } = await mountProgressive();
    assert.ok(Boolean(panel), 'the Results panel renders');
    // The retired "not authored here" state's keys are gone from the language file.
    assert.doesNotMatch(panel.textContent, /Results\.Progressive(Title|Hint)\b/);
    assert.ok(mentions(panel.textContent, `${TASK_TABS}.Results.ProgressiveOrderHint`));
    assert.ok(panel.querySelector('ul.fabricate-sortable-list'), 'one ordered list');
    assert.deepEqual(
      rows().map((row) =>
        row
          .querySelector('[data-recipe-result-difficulty]')
          .getAttribute('data-recipe-result-difficulty')
      ),
      ['5', '3']
    );
  });

  it('saves a reorder as the task`s result order, keeping the set', async () => {
    const { rows, patches } = await mountProgressive();
    rows()[0].querySelector('[data-sortable-move="down"]').click();
    const [group] = patches.at(-1).resultGroups;
    assert.equal(group.id, 'steps');
    assert.deepEqual(
      group.results.map((result) => result.id),
      ['step-shard', 'step-hide']
    );
  });

  it('opens a step`s component from its Edit', async () => {
    const { rows, opened } = await mountProgressive();
    rows()[1].querySelector('[data-recipe-result-edit]').click();
    assert.deepEqual(opened, ['cmp-shard']);
  });

  it('shows a step`s gathering complications, not its crafting ones', async () => {
    const { rows } = await mountProgressive();
    const [hide, shard] = rows();
    assert.ok(!hide.querySelector('[data-stage-complications]'), 'a crafting complication');
    assert.equal(
      shard.querySelector('[data-stage-complications]')?.getAttribute('data-stage-complications'),
      'cmp-shard'
    );
  });

  it('names a step complication`s gathering trigger and macro, never a crafting trigger', async () => {
    const snapped = {
      id: 'cx-snap',
      name: 'Snapped line',
      activities: { gathering: true },
      when: { checkTrigger: 'trig-snap' },
    };
    const burst = {
      id: 'cx-burst',
      name: 'Burst',
      activities: { gathering: true },
      when: { stageMissed: true },
      macroUuid: 'Macro.burst',
    };
    const triggers = [
      { id: 'trig-snap', label: 'the spring snaps', activity: 'crafting' },
      { id: 'trig-snap', label: 'the line snaps', activity: 'gathering' },
    ];
    const macro = { uuid: 'Macro.burst', name: 'Shrapnel Burst' };
    const [hide, shard] = COMPONENTS;
    const { rows } = await mountProgressive({
      managedItemOptions: [hide, { ...shard, complications: [snapped, burst] }],
      complicationTriggerOptions: triggers,
      macroOptions: [macro],
    });
    const [trigger, effect] = [...rows()[1].querySelectorAll('.fab-complication-row-body')].map(
      (body) => body.getAttribute('title')
    );
    assert.equal(
      trigger,
      rendered(`${SUMMARY}.Sentence`, {
        clauses: rendered(`${SUMMARY}.CheckTriggerNamed`, { name: triggers[1].label }),
      })
    );
    assert.ok(!trigger.includes(triggers[0].label), 'the crafting trigger does not leak in');
    assert.equal(
      effect,
      rendered(`${SUMMARY}.SentenceWithEffects`, {
        clauses: localized(`${SUMMARY}.StageMissed`),
        effects: rendered(`${SUMMARY}.EffectMacro`, { name: macro.name }),
      })
    );
  });

  it('draws the not-upgraded callout, not a result editor, while the system has no mode', async () => {
    const { root, rows } = await mountProgressive({ resolutionMode: null });
    const tab = root.querySelector(':scope [role="tabpanel"]');
    assert.ok(tab.querySelector('[data-gathering-task-results]') === null);
    const callout = tab.querySelector('[data-gathering-not-upgraded]');
    assert.equal(callout?.dataset.calloutTone, 'neutral', 'one neutral Callout says how to finish');
    assert.match(callout.textContent, /FABRICATE\.Admin\.Manager\.GatheringMode\.NotUpgraded/);
    assert.doesNotMatch(tab.textContent, /Results\.Progressive(Title|Hint)\b/);
    assert.deepEqual(rows(), []);
  });
});
