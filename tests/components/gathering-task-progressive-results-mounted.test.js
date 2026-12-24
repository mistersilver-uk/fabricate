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
import { installKeyedI18n, mentions } from '../helpers/localizedCopy.js';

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
    modeFromSystem: true,
    managedItemOptions: COMPONENTS,
    onUpdateTask: (patch) => patches.push(patch),
    onOpenComponent: (id) => opened.push(id),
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
    assert.ok(!mentions(panel.textContent, `${TASK_TABS}.Results.ProgressiveTitle`));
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

  it('keeps the pointer to Overview in a world whose tasks still choose their mode', async () => {
    const { panel, rows } = await mountProgressive({ modeFromSystem: false });
    assert.ok(mentions(panel.textContent, `${TASK_TABS}.Results.ProgressiveHint`));
    assert.deepEqual(rows(), []);
  });
});
