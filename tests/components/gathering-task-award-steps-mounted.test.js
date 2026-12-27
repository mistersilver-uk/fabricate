/**
 * A Progressive task's Award steps tab, mounted over the shared stage table, so its "Reached at"
 * and No DC read every row as the rail's ladder and the engine do; and over a task whose stored
 * sets hold a Failure set, alone or first, where a pick makes the Success set ahead of it and an
 * edit never touches the Failure set's results.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  PROGRESSIVE_STAGE_TABLE,
  stageComponents,
  stageResults,
} from '../fixtures/progressiveGatheringStageTable.js';
import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { TASK_TABS } from '../helpers/gatheringTaskOverrideCopy.js';
import { installKeyedI18n, localizedIn, mentions } from '../helpers/localizedCopy.js';

const TRY = `${TASK_TABS}.Try`;
const STEPS = `${TASK_TABS}.Results.AwardSteps`;
const settle = () => new Promise((done) => setTimeout(done, 0));

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-award-steps-');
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

const checkFor = (award = {}) => ({
  enabled: true,
  progressive: { rollFormula: '1d20', ...award },
});

/** Mount `resultGroups` on Results under a Progressive system, recording each patch. */
async function mountSteps({ resultGroups, components, award = { awardMode: 'equal' } }) {
  const patches = [];
  const root = await harness.mount({
    task: { id: 'task-hunt', name: 'Hunt', dropRows: [], resultGroups },
    activeTab: 'results',
    resolutionMode: 'progressive',
    managedItemOptions: components,
    gatheringCheck: checkFor(award),
    onUpdateTask: (patch) => {
      patches.push(patch);
    },
  });
  const rows = [...root.querySelectorAll(':scope [data-recipe-result-row]')];
  return { root, rows, patches };
}

describe('the Award steps tab, row by row from the shared stage table', () => {
  for (const row of PROGRESSIVE_STAGE_TABLE) {
    it(`${row.id}: each step's Reached at, or No DC`, async () => {
      const { rows } = await mountSteps({
        resultGroups: [{ id: 'steps', name: 'Steps', results: stageResults(row) }],
        components: stageComponents(row),
        award: row.award,
      });
      assert.equal(rows.length, row.costs.length, 'one row per step, none dropped');
      for (const [index, step] of rows.entries()) {
        const span = step.querySelector('[data-progressive-stage-threshold]');
        const dc = step.querySelector('[data-recipe-result-difficulty]');
        if (row.thresholds[index] === null) {
          assert.equal(span?.dataset.progressiveStageThreshold, 'danger', `${row.id} ${index + 1}`);
          assert.ok(mentions(span.textContent, `${STEPS}.NoDc`));
          // A DC of 0 is shown as authored; only a component with none reads No DC.
          if (row.costs[index] === null) {
            assert.ok(mentions(dc.textContent, `${TRY}.StepNoDc`), 'the unset DC reads No DC');
          }
        } else {
          assert.equal(
            span?.dataset.progressiveStageThreshold,
            'reached',
            `${row.id} ${index + 1}`
          );
          assert.ok(mentions(span.textContent, `${TRY}.StepReachedAt`));
          const [reading] = localizedIn(span.textContent);
          assert.equal(reading.data.threshold, String(row.thresholds[index]));
        }
      }
    });
  }
});

const COMPONENTS = Object.freeze([
  { id: 'cmp-hide', name: 'Hide', difficulty: 5 },
  { id: 'cmp-shard', name: 'Shard', difficulty: 3 },
]);
const FAILURE = Object.freeze({
  id: 'lost',
  name: 'Failure',
  role: 'failure',
  results: [{ id: 'f1', componentId: 'cmp-shard', quantity: 1 }],
});

/** Pick `name` from the open adder's options. */
async function pick(root, name) {
  root.querySelector(':scope [data-recipe-add="result-item"]').click();
  await settle();
  [...document.querySelectorAll('[role="option"]')]
    .find((entry) => entry.textContent.includes(name))
    .click();
  await settle();
}

describe('the Award steps tab over a stored Failure set', () => {
  it('draws no step for a task holding only a Failure set, and a pick makes the Success set first', async () => {
    const { root, rows, patches } = await mountSteps({
      resultGroups: [FAILURE],
      components: COMPONENTS,
    });
    assert.deepEqual(rows, [], 'the Failure set’s result is never drawn as a step');
    assert.ok(root.querySelector(':scope [data-gathering-task-award-empty]'));
    await pick(root, 'Hide');
    const [success, failure] = patches.at(-1).resultGroups;
    assert.notEqual(success.role, 'failure');
    assert.ok(success.name, 'the new set is named, as the engine requires');
    assert.deepEqual(
      success.results.map((result) => result.componentId),
      ['cmp-hide']
    );
    assert.deepEqual(failure, FAILURE, 'the Failure set is kept, after it, untouched');
  });

  it('edits the Success set when the Failure set is stored first, never the Failure set', async () => {
    const success = { id: 'win', name: 'Steps', results: [{ id: 's1', componentId: 'cmp-hide' }] };
    const { root, rows, patches } = await mountSteps({
      resultGroups: [FAILURE, success],
      components: COMPONENTS,
    });
    assert.equal(rows.length, 1, 'only the Success set’s step is drawn');
    assert.equal(
      rows[0].querySelector('[data-recipe-result-edit]').dataset.recipeResultEdit,
      'cmp-hide'
    );
    await pick(root, 'Shard');
    const groups = patches.at(-1).resultGroups;
    assert.deepEqual(groups[0], FAILURE, 'the Failure set keeps its place and its results');
    assert.deepEqual(
      groups[1].results.map((result) => result.componentId),
      ['cmp-hide', 'cmp-shard']
    );
    root
      .querySelector(':scope [data-recipe-result-row] [data-recipe-remove="result-item"]')
      .click();
    await settle();
    assert.deepEqual(patches.at(-1).resultGroups[0], FAILURE, 'a remove leaves it too');
  });
});

describe('the Award steps tab over a stored list with a hole', () => {
  it('reads each step’s Reached at by its own id, so a hole shifts none onto another', async () => {
    const results = [
      { id: 's1', componentId: 'cmp-hide' },
      null,
      { id: 's2', componentId: 'cmp-shard' },
    ];
    const { rows } = await mountSteps({
      resultGroups: [{ id: 'steps', name: 'Steps', results }],
      components: COMPONENTS,
    });
    const read = rows.map((row) => {
      const span = row.querySelector('[data-progressive-stage-threshold]');
      return span ? localizedIn(span.textContent)[0]?.data?.threshold : null;
    });
    assert.equal(
      read.at(-1),
      '8',
      'the last step is reached at ≥8 (5 + 3), whatever sits before it'
    );
  });
});
