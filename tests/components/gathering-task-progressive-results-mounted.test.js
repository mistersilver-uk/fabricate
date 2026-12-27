/**
 * A Progressive task's Award steps tab, mounted. Where the system stores Progressive, the tab
 * authors the one result set the engine spends the check's value down, in order: its award-card
 * sentence, the task's player re-ordering switch, and each step a component whose own DC is its
 * cost, with the total that reaches it under the system's award mode, reordered and saved as the
 * task's result order; an empty task says it cannot be saved, and a pick always adds a step. A
 * legacy world keeps its pointer to Overview's mode card, pinned in
 * `gathering-task-editor-stepper-mounted.test.js`.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { TASK_TABS } from '../helpers/gatheringTaskOverrideCopy.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';

const SUMMARY = 'FABRICATE.Admin.Manager.Component.Complications.Summary';
const STEPS = `${TASK_TABS}.Results.AwardSteps`;
const TRY = `${TASK_TABS}.Try`;
const settle = () => new Promise((done) => setTimeout(done, 0));
const checkFor = (progressive = {}) => ({
  enabled: true,
  progressive: { rollFormula: '1d20', awardMode: 'equal', ...progressive },
});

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
    gatheringCheck: checkFor(),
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

/** Each row's threshold text, as `[tone, text]`, or null where it draws none. */
const thresholds = (rows) =>
  rows.map((row) => {
    const span = row.querySelector('[data-progressive-stage-threshold]');
    return span ? [span.dataset.progressiveStageThreshold, span.textContent.trim()] : null;
  });
const reachedAt = (threshold) => ['reached', rendered(`${TRY}.StepReachedAt`, { threshold })];

describe('a Progressive task`s Results tab where the system stores Progressive', () => {
  it('draws the one result set as ordered steps, each costing its component`s DC', async () => {
    const { panel, rows } = await mountProgressive();
    assert.ok(Boolean(panel), 'the Results panel renders');
    // The retired "not authored here" state's keys are gone from the language file.
    assert.doesNotMatch(panel.textContent, /Results\.Progressive(Title|Hint)\b/);
    assert.ok(mentions(panel.textContent, `${STEPS}.Title`));
    const intro = panel.querySelector('[data-gathering-task-award-intro]').textContent;
    assert.ok(mentions(intro, `${TRY}.ProgressiveAwardAll`), 'the award card’s sentence');
    assert.ok(mentions(intro, `${STEPS}.DcNote`));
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

  it('says how the total is spent under the award card, as the rail does', async () => {
    const { panel } = await mountProgressive({
      gatheringCheck: checkFor({ awardStages: 'highest' }),
    });
    const intro = panel.querySelector('[data-gathering-task-award-intro]').textContent;
    assert.ok(mentions(intro, `${TRY}.ProgressiveAwardHighest`));
  });

  it('draws each step’s "Reached at" in the drawn order under the award mode', async () => {
    const { rows } = await mountProgressive();
    assert.deepEqual(thresholds(rows()), [reachedAt(5), reachedAt(8)], 'every step at its DC');
    await harness.remount();
    const exceed = await mountProgressive({ gatheringCheck: checkFor({ awardMode: 'exceed' }) });
    assert.deepEqual(thresholds(exceed.rows()), [reachedAt(6), reachedAt(9)], 'must beat');
    await harness.remount();
    const reordered = task();
    reordered.resultGroups[0].results.reverse();
    const moved = await mountProgressive({ task: reordered });
    assert.deepEqual(thresholds(moved.rows()), [reachedAt(3), reachedAt(8)], 'in the drawn order');
  });

  it('says why a step whose component has no usable DC has no threshold', async () => {
    const [hide, shard] = COMPONENTS;
    const { rows } = await mountProgressive({
      managedItemOptions: [{ ...hide, difficulty: 0 }, shard],
    });
    assert.deepEqual(thresholds(rows()), [['danger', localized(`${STEPS}.NoDc`)], reachedAt(3)]);
  });

  it('switches player re-ordering off and on through the task draft', async () => {
    const card = (root) =>
      root.querySelector(':scope [data-recipe-section="allow-player-result-reorder"]');
    const on = await mountProgressive();
    assert.ok(mentions(card(on.root).textContent, `${STEPS}.ReorderOn`), 'absent reads as on');
    card(on.root).querySelector('[data-recipe-field="allowPlayerResultReorder"]').click();
    assert.deepEqual(on.patches.at(-1), { allowPlayerResultReorder: false });
    await harness.remount();
    const off = await mountProgressive({ task: { ...task(), allowPlayerResultReorder: false } });
    assert.ok(mentions(card(off.root).textContent, `${STEPS}.ReorderOff`));
    card(off.root).querySelector('[data-recipe-field="allowPlayerResultReorder"]').click();
    // On clears the key, so switching off and on again leaves the draft as it was saved.
    const patch = off.patches.at(-1);
    assert.ok(
      Object.hasOwn(patch, 'allowPlayerResultReorder') &&
        patch.allowPlayerResultReorder === undefined
    );
    assert.equal(JSON.stringify({ ...task(), ...patch }), JSON.stringify(task()));
  });

  it('says a task with no step cannot be saved, and adds a step for each pick', async () => {
    const empty = { ...task(), resultGroups: [{ id: 'steps', name: '', results: [] }] };
    const { root: host, panel, patches } = await mountProgressive({ task: empty });
    const root = () => host;
    const state = panel.querySelector('[data-gathering-task-award-empty]');
    assert.ok(state && mentions(state.textContent, `${STEPS}.EmptyHint`));
    const adder = panel.querySelector('[data-recipe-add="result-item"]');
    assert.ok(mentions(adder.textContent, `${STEPS}.Add`));
    panel.querySelector('[data-recipe-add="result-item"]').click();
    await settle();
    const option = [...document.querySelectorAll('[role="option"]')].find((entry) =>
      entry.textContent.includes('Hide')
    );
    option.click();
    await settle();
    const [first] = patches.at(-1).resultGroups;
    assert.equal(first.id, 'steps', 'the set keeps its id');
    assert.deepEqual(
      first.results.map((result) => result.componentId),
      ['cmp-hide']
    );
    // A component already a step is picked again as a second step, never a larger amount.
    await harness.setProps({ task: { ...empty, resultGroups: patches.at(-1).resultGroups } });
    await settle();
    root().querySelector(':scope [data-recipe-add="result-item"]').click();
    await settle();
    [...document.querySelectorAll('[role="option"]')]
      .find((entry) => entry.textContent.includes('Hide'))
      .click();
    await settle();
    const [twice] = patches.at(-1).resultGroups;
    assert.deepEqual(
      twice.results.map((result) => [result.componentId, result.quantity]),
      [
        ['cmp-hide', 1],
        ['cmp-hide', 1],
      ]
    );
  });

  it('draws several sets kept from another mode as result sets, under the switch, saying none can start', async () => {
    const sets = task();
    sets.resultGroups.push({ id: 'more', name: 'More', results: [] });
    const { panel } = await mountProgressive({ task: sets });
    const tab = panel.querySelector('[data-gathering-task-award-steps]');
    const intro = tab.querySelector('[data-gathering-task-award-intro]').textContent;
    assert.ok(
      mentions(intro, `${TASK_TABS}.Results.ProgressiveHintSeveral`),
      'no attempt can start'
    );
    assert.ok(!mentions(intro, `${STEPS}.DcNote`));
    assert.ok(
      tab.querySelector('[data-recipe-section="allow-player-result-reorder"]'),
      'the switch stays'
    );
    assert.equal(tab.querySelectorAll('[data-recipe-result-set-id]').length, 2);
    assert.ok(
      !tab.querySelector('[data-progressive-stage-threshold]'),
      'no steps list beside them'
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
