/**
 * The progressive results row (GA35): a Progressive system's task authors its ordered steps on
 * Results. Its system stores its mode, so the row has nothing to do with the mode upgrade; it is
 * seeded by the row itself, over the mode-card seed's items, and deleted after its record or
 * before a failed drive rethrows. It walks last.
 */

import { summariseCondition } from '../../../src/ui/svelte/apps/manager/checks/checkTriggerSummary.js';

import { M, SPEC, TASK_EDITOR, restoring, seeded, shown, taskEditor } from './gatheringNav.mjs';
import { returnToLibrary } from './nav.mjs';
import {
  deleteProgressiveSystem,
  progressiveSeedSpec,
  seedProgressiveSystem,
  storedStepOrder,
  storesStepOrder,
} from './progressiveSeed.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const PROGRESSIVE = progressiveSeedSpec();
const STEP_IDS = Object.fromEntries(
  PROGRESSIVE.steps.map((step) => [step.item, PROGRESSIVE.task.stepId(step.item)])
);
const STEPS_PANEL = `${M} [data-gathering-task-panel="results"] [data-gathering-task-results="progressive"]`;
const SAVE_TASK = `${M} [data-gathering-task-back] ~ button:has(.fa-save)`;

/**
 * In-page: each step row of the Progressive Results list under `panel`, in drawn order: its
 * component id (its Edit's hook), its DC hook's value and drawn text, and the text of each
 * complication row its stage list draws.
 */
function stepRows(panel) {
  return [...document.querySelectorAll(`${panel} [data-recipe-result-row]`)].map((row) => {
    const dc = row.querySelector('[data-recipe-result-difficulty]');
    return {
      component: row.querySelector('[data-recipe-result-edit]')?.dataset.recipeResultEdit ?? '',
      dc: dc?.dataset.recipeResultDifficulty ?? null,
      dcText: dc?.textContent.trim().replaceAll(/\s+/g, ' ') ?? '',
      complications: [...row.querySelectorAll('[data-stage-complication]')].map((node) =>
        node.textContent.trim().replaceAll(/\s+/g, ' ')
      ),
    };
  });
}

/**
 * In-page: `fragment` (`{ key, fallback, data }`, as `summariseCondition` answers, each datum a
 * string or a `{ key, fallback }`) worded as the manager words a trigger's name: each key from the
 * live language file, its fallback where the file has none, then the data filled in.
 */
function triggerLabel(fragment) {
  const text = (key, fallback) => {
    const localized = key ? game.i18n.localize(key) : '';
    return localized && localized !== key ? localized : (fallback ?? '');
  };
  const data = Object.fromEntries(
    Object.entries(fragment?.data ?? {}).map(([name, entry]) => [
      name,
      entry && typeof entry === 'object' ? text(entry.key, entry.fallback) : String(entry),
    ])
  );
  return text(fragment?.key, fragment?.fallback).replaceAll(/\{(\w+)\}/g, (whole, name) =>
    name in data ? data[name] : whole
  );
}

/** In-page: whether the first step row under `panel` is `component`'s. */
function drawsFirst({ panel, component }) {
  const first = document.querySelector(`${panel} [data-recipe-result-row]`);
  return first?.querySelector('[data-recipe-result-edit]')?.dataset.recipeResultEdit === component;
}

/**
 * GA35: a Progressive system's task authors its ordered steps on Results: each step shows its
 * component's DC, the step whose component carries a gathering complication names that
 * complication's custom trigger, and a reorder is saved as the task's result order.
 */
const progressiveResultsRow = {
  id: 'GA35',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const system = await seedProgressiveSystem(c.gm, { spec: PROGRESSIVE, items: SPEC.items });
    const after = async () => {
      await c.gm.evaluate(deleteProgressiveSystem, { systemId: system.id });
      await returnToLibrary(c.gm);
    };
    return restoring(c, after, () => reorderSteps(c, system));
  },
};

/** GA35's drive in `system`: the steps read, the first moved down and saved, then read again. */
async function reorderSteps(c, system) {
  const { task, steps, trigger } = PROGRESSIVE;
  const order = steps.map((step) => system.components[step.item]);
  await taskEditor(c, system, task.id);
  await c.gm.locator(`${TASK_EDITOR} #gathering-task-tab-results`).first().click();
  await expectState(c.gm, `${STEPS_PANEL} [data-recipe-result-row]`, 'the ordered steps');
  const drawn = await c.gm.evaluate(stepRows, STEPS_PANEL);
  // The trigger's name as the manager words it, from the product's own condition summary.
  const name = await c.gm.evaluate(triggerLabel, summariseCondition(trigger.condition));
  const withComplication = steps.findIndex((step) => step.complication);
  // Down once: the first step swaps with the second, saved through the header's Save task.
  await c.gm
    .locator(`${STEPS_PANEL} [data-recipe-result-row]`)
    .first()
    .locator('[data-sortable-move="down"]')
    .first()
    .click();
  await c.gm.locator(SAVE_TASK).first().click();
  const moved = [STEP_IDS[steps[1].item], STEP_IDS[steps[0].item], STEP_IDS[steps[2].item]];
  const where = { systemId: system.id, taskId: task.id };
  // The save lands when the stored order is the moved one; a save that never lands fails the row.
  await c.gm
    .waitForFunction(storesStepOrder, { ...where, order: moved }, { timeout: 10_000 })
    .catch(() => {});
  const stored = await c.gm.evaluate(storedStepOrder, where);
  // Read once the panel draws the moved step first, as the save leaves it; a panel that never
  // does fails the row on its drawn order below.
  await c.gm
    .waitForFunction(drawsFirst, { panel: STEPS_PANEL, component: order[1] }, { timeout: 10_000 })
    .catch(() => {});
  const after = await c.gm.evaluate(stepRows, STEPS_PANEL);
  const note = expectFacts(
    { drawn, name, stored, after },
    {
      'the steps are drawn in the authored order':
        JSON.stringify(drawn.map((row) => row.component)) === JSON.stringify(order),
      "each step shows its component's DC": steps.every(
        (step, index) =>
          drawn[index]?.dc === String(step.dc) && drawn[index]?.dcText.includes(String(step.dc))
      ),
      "the complicated step names its complication's trigger": Boolean(
        name &&
        drawn[withComplication]?.complications.some(
          // The trigger's name may lead its sentence or sit mid-sentence, so its case is not read.
          (text) =>
            text.includes(steps[withComplication].complication.name) &&
            text.toLowerCase().includes(name.toLowerCase())
        )
      ),
      'no other step draws a complication': drawn.every(
        (row, index) => index === withComplication || row.complications.length === 0
      ),
      'the reorder is saved as the result order': JSON.stringify(stored) === JSON.stringify(moved),
      'the steps are drawn in the saved order':
        JSON.stringify(after.map((row) => row.component)) ===
        JSON.stringify([order[1], order[0], order[2]]),
    },
    'the Progressive task’s steps'
  );
  return shown(c, note);
}

export const PROGRESSIVE_ROWS = Object.freeze([progressiveResultsRow]);
