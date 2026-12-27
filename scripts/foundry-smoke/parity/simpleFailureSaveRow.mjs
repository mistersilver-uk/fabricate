/**
 * GA108: a Simple task whose Failure set has an amount Foundry cannot roll, on real Foundry.
 * Wildwood stores Simple with its check on, so a failed attempt awards the Failure set, and Scrape
 * Ridge Moss is given a Failure set whose one result's amount cannot be rolled. In the task editor
 * the Validation tab blocks Save, and its row leads to the Failure set; a rename leaves Save off.
 * After a reload the stored task is unchanged, and the reopened editor still blocks. The row puts
 * back the system's check and the whole stored gathering config after it is recorded.
 */

import { captureFailureCosts, restoreFailureCosts } from './failureCostRow.mjs';
import { M, restoring, seeded, shown, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { patchGatheringSlice, storedSlice } from './gatheringWrites.mjs';
import { MANAGER, closeApplication } from './nav.mjs';
import { storeModeFacts } from './playerModeFactRows.mjs';
import { SIMPLE_TASK_ID } from './playerSimpleDetailRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const CHECK = { enabled: true, simple: { rollFormula: '1d20', dc: 12, thresholdMode: 'meet' } };
const FAILURE_SET_ID = 'parity-moss-failure';
const BROKEN_SET = Object.freeze({
  id: FAILURE_SET_ID,
  name: 'Failure',
  role: 'failure',
  results: [{ id: 'parity-moss-failure-scrap', componentId: 'moss', quantityFormula: '1d6 + (' }],
});
const VALIDATION_TAB = `${TASK_EDITOR} [data-gathering-task-tab="validation"]`;
const VALIDATION = `${TASK_EDITOR} [data-gathering-task-validation]`;
const RESULT_ROW = `${VALIDATION} [data-gathering-task-validation-check^="result-"]`;
const NAME = `${TASK_EDITOR} [data-gathering-task-field="name"]`;
const SAVE_TASK = `${M} [data-gathering-task-back] ~ button:has(.fa-save)`;

/** In-page: the task as stored, as JSON, so a comparison reads every field. */
export function storedTaskJson({ systemId, taskId }) {
  const tasks = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks ?? [];
  return JSON.stringify(tasks.find((task) => task.id === taskId) ?? null);
}

/**
 * In-page: the Validation tab's blocking Results rows, as `{ blocking, routes, saveOff }`: how many
 * block, the route each one's View carries, and whether Save is off.
 */
export function validationFacts({ validation, save }) {
  const rows = [
    ...document.querySelectorAll(`${validation} [data-gathering-task-validation-check]`),
  ];
  const blocking = rows.filter((row) =>
    row.dataset.gatheringTaskValidationCheck.startsWith('result-')
  );
  return {
    blocking: blocking.length,
    routes: blocking.map(
      (row) =>
        row.querySelector('[data-gathering-task-validation-view]')?.dataset
          .gatheringTaskValidationView ?? null
    ),
    saveOff: document.querySelector(save)?.disabled === true,
  };
}

/** In-page: whether focus sits in the Failure set `setId`'s card. */
export function focusInSet({ setId }) {
  return (
    document.activeElement?.closest(
      `[data-validation-target="result-group-${CSS.escape(setId)}"]`
    ) !== null
  );
}

/** Open the task's editor on its Validation tab. */
async function openValidation(c, systemId) {
  await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, SIMPLE_TASK_ID);
  await c.gm.locator(VALIDATION_TAB).first().click();
  await expectState(c.gm, VALIDATION, 'the Validation tab');
  return c.gm.evaluate(validationFacts, { validation: VALIDATION, save: SAVE_TASK });
}

const simpleFailureSaveRow = {
  id: 'GA108',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, taskId: SIMPLE_TASK_ID };
    const world = { systemId, actorId: c.ids.actorId };
    // The reload upgrades every system the world holds, so the whole stored config is put back.
    const stored = await c.gm.evaluate(captureFailureCosts, world);
    const after = async () => {
      // An open manager keeps the check it read, and would save it over the one put back.
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      const failed = await c.gm.evaluate(restoreFailureCosts, { ...world, prior: stored });
      if (failed.length > 0) throw new Error(`GA108 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      await c.gm.evaluate(storeModeFacts, { systemId, mode: 'simple', check: CHECK });
      const { tasks: storedTasks } = await c.gm.evaluate(storedSlice, { systemId });
      const prior = storedTasks.find((task) => task.id === SIMPLE_TASK_ID);
      const resultGroups = [...prior.resultGroups, BROKEN_SET];
      const tasks = { [SIMPLE_TASK_ID]: { resultGroups } };
      await c.gm.evaluate(patchGatheringSlice, { systemId, tasks });
      const seededTask = await c.gm.evaluate(storedTaskJson, where);
      const opened = await openValidation(c, systemId);
      await c.gm.locator(`${RESULT_ROW} [data-gathering-task-validation-view]`).first().click();
      const ledToSet = await c.gm.evaluate(focusInSet, { setId: FAILURE_SET_ID });
      await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="overview"]`).first().click();
      await c.gm.locator(NAME).first().fill(`${prior.name} (renamed)`);
      const renamed = await c.gm.evaluate(validationFacts, {
        validation: VALIDATION,
        save: SAVE_TASK,
      });
      // What a fresh client reads from the stored setting, not the page's memory.
      await c.reloadGm();
      const reloadedTask = await c.gm.evaluate(storedTaskJson, where);
      const reopened = await openValidation(c, systemId);
      const note = expectFacts(
        { opened, ledToSet, renamed, reloadedTask, seededTask, reopened },
        {
          'the Validation tab blocks Save on the Failure set, and Save is off':
            opened.blocking > 0 && opened.saveOff,
          "the blocking row's View leads to the Failure set": ledToSet,
          'a rename leaves Save off': renamed.saveOff,
          'after a reload the stored task is unchanged': reloadedTask === seededTask,
          'the reopened editor still blocks': reopened.blocking > 0 && reopened.saveOff,
        },
        "a Simple task's broken Failure set"
      );
      return shown(c, note);
    });
  },
};

export const SIMPLE_FAILURE_SAVE_ROWS = Object.freeze([simpleFailureSaveRow]);
