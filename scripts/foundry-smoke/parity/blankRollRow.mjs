/**
 * GA149a and GA149b: a Rolled amount with no roll, and a Routed success outcome on a set with no
 * results, in the GM's task editor on real Foundry (#3886). Each records its own frame.
 * - GA149a: Wildwood stores d100, and Scrape Ridge Moss's drop rule a fixed amount of 2. In the
 *   editor the GM sets the rule to Rolled and types nothing: the row stays on Rolled and says it
 *   needs a roll, Save is disabled, and the stored rule is unchanged. The frame is that row.
 * - GA149b: the task stores Routed, its success outcome Steady assigned to the set Steady yield,
 *   which holds no results. After a name edit, Validation warns naming the outcome and the set, and
 *   Save is still possible. The frame is that Validation tab.
 * Before any write each row captures the stored systems and gathering config; with the manager
 * closed it puts each back in its own step, then reloads.
 */

import { M, restoring, seeded, shown, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { closeApplication, MANAGER } from './nav.mjs';
import { storeRoutedWorld } from './routedAssignRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const DROP = `${TASK_EDITOR} [data-gathering-task-drop-id="parity-drop-moss"]`;
const SAVE_TASK = `${M} [data-gathering-task-back] ~ button:has(.fa-save)`;
const EMPTY_SET = 'ga149-set-steady';
const WARNING = `${TASK_EDITOR} [data-gathering-task-validation-check="routedEmpty"]`;
const ROLL_MISSING = 'FABRICATE.Admin.Manager.Recipe.AmountRollMissing';
const VALIDATION = 'FABRICATE.Admin.Manager.Environment.Tasks.Validation';

/** In-page: detached copies of the two settings the rows write. */
export function captureSettings() {
  const read = (key) => JSON.parse(JSON.stringify(game.settings.get('fabricate', key) ?? null));
  return { craftingSystems: read('craftingSystems'), gatheringConfig: read('gatheringConfig') };
}

/** In-page: write one captured setting back. */
export async function putSetting({ key, value }) {
  await game.settings.set('fabricate', key, value);
}

/** In-page (GM): d100 stored, and `rowId` a fixed amount of 2 with no roll; answers that rule. */
export async function storeFixedDrop({ systemId, taskId, rowId }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.resolutionMode = 'd100';
  const task = slice.tasks.find((entry) => entry.id === taskId);
  task.dropRows = task.dropRows.map((row) => {
    if (row.id !== rowId) return row;
    const { quantityFormula: _formula, ...fixed } = row;
    return { ...fixed, quantity: 2 };
  });
  await game.settings.set('fabricate', 'gatheringConfig', config);
  return storedDrop({ systemId, taskId, rowId });
}

/** In-page: the stored drop rule `rowId`, as JSON. */
export function storedDrop({ systemId, taskId, rowId }) {
  const tasks = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks ?? [];
  const task = tasks.find((entry) => entry.id === taskId);
  return JSON.stringify(task?.dropRows?.find((row) => row.id === rowId) ?? null);
}

/** In-page (GM): the stored set `setId` left with no results. */
export async function emptyStoredSet({ systemId, taskId, setId }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const task = config.systems[systemId].tasks.find((entry) => entry.id === taskId);
  task.resultGroups = task.resultGroups.map((set) =>
    set.id === setId ? { ...set, results: [] } : set
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page: the copy the rows compare against, as this client localizes it. */
export function rowCopy({ outcome, set }) {
  const fill = (text) => text.replaceAll('{outcome}', outcome).replaceAll('{set}', set);
  return {
    missing: game.i18n.localize('FABRICATE.Admin.Manager.Recipe.AmountRollMissing'),
    title: game.i18n.localize(
      'FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedEmptyPass'
    ),
    detail: fill(
      game.i18n.localize('FABRICATE.Admin.Manager.Environment.Tasks.Validation.RoutedEmptyFail')
    ),
  };
}

/** A GM row that captures both settings, runs `act`, and puts each back in its own step. */
function blankRollRow(id, act) {
  return {
    id,
    app: 'gm',
    setup: seeded,
    async drive(c) {
      const { systemId } = await seeded(c);
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      const stored = await c.gm.evaluate(captureSettings);
      const after = async () => {
        const failed = [];
        const step = async (name, run) => {
          try {
            await run();
          } catch (error) {
            failed.push(`${name}: ${error?.message ?? error}`);
          }
        };
        // An open manager keeps the draft it read, and would save it over what is put back.
        await step('manager', () => c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) }));
        for (const key of ['craftingSystems', 'gatheringConfig']) {
          await step(key, () => c.gm.evaluate(putSetting, { key, value: stored[key] }));
        }
        // A fresh client reads what was put back, not the page's memory of the row's writes.
        await step('reload', () => c.reloadGm());
        if (failed.length > 0) throw new Error(`${id} could not restore ${failed.join('; ')}`);
      };
      return restoring(c, after, () => act(c, { systemId, taskId: TASK }));
    },
  };
}

const system = (systemId) => ({ id: systemId, name: GATHERING_SYSTEM });

const blockedAmountRow = blankRollRow('GA149a', async (c, where) => {
  const drop = { ...where, rowId: 'parity-drop-moss' };
  const before = await c.gm.evaluate(storeFixedDrop, drop);
  await taskEditor(c, system(where.systemId), where.taskId);
  await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="results"]`).first().click();
  await expectState(c.gm, `${DROP} [data-recipe-option-amount-mode="rolled"]`, 'the Rolled toggle');
  await c.gm.locator(`${DROP} [data-recipe-option-amount-mode="rolled"]`).first().click();
  const message = `${DROP} [data-recipe-option-invalid]`;
  await expectState(c.gm, message, "the row's missing-roll message");
  await c.gm.locator(message).first().scrollIntoViewIfNeeded();
  const copy = await c.gm.evaluate(rowCopy, { outcome: '', set: '' });
  const said = (await c.gm.locator(message).first().textContent())?.trim() ?? null;
  const rolled = await c.gm
    .locator(`${DROP} [data-recipe-option-amount-mode="rolled"] input:checked`)
    .count();
  const saveOff = await c.gm.locator(SAVE_TASK).first().isDisabled();
  const unsaved = await c.gm.evaluate(storedDrop, drop);
  const note = expectFacts(
    { before, said, rolled, saveOff, unsaved },
    {
      'the rule stays on Rolled': rolled === 1,
      'its row says a rolled amount needs a roll': said === copy.missing,
      'Save is disabled': saveOff === true,
      'the stored rule is unchanged, a fixed 2 with no roll': unsaved === before,
    },
    `a Rolled amount with no roll (${ROLL_MISSING})`
  );
  return shown(c, `Drops tab: ${note}`);
});

const emptySetRow = blankRollRow('GA149b', async (c, where) => {
  await c.gm.evaluate(storeRoutedWorld, {
    ...where,
    tiers: [
      { id: 'ga149-failure', name: 'Failure', success: false, dc: -100 },
      { id: 'ga149-steady', name: 'Steady', success: true, dc: 0 },
    ],
    formula: '1d1',
    policy: 'never',
    sets: [{ id: EMPTY_SET, name: 'Steady yield', ids: ['ga149-steady'] }],
  });
  await c.gm.evaluate(emptyStoredSet, { ...where, setId: EMPTY_SET });
  await taskEditor(c, system(where.systemId), where.taskId);
  // Save is off with no unsaved change, so an edit first leaves Validation alone to hold it.
  await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="overview"]`).first().click();
  await c.gm
    .locator(`${TASK_EDITOR} [data-gathering-task-field="name"]`)
    .first()
    .fill('GA149 edit');
  await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="validation"]`).first().click();
  await expectState(c.gm, WARNING, 'the Validation warning for the empty set');
  const part = async (name) =>
    (await c.gm.locator(`${WARNING} .manager-recipe-val-${name}`).first().textContent())?.trim();
  const copy = await c.gm.evaluate(rowCopy, { outcome: 'Steady', set: 'Steady yield' });
  const warned = {
    warn: await c.gm.locator(`${WARNING}.is-warn`).count(),
    title: await part('title'),
    detail: await part('detail'),
  };
  const blocking = await c.gm
    .locator(`${TASK_EDITOR} [data-gathering-task-validation-check].is-block`)
    .count();
  const saveOn = await c.gm.locator(SAVE_TASK).first().isEnabled();
  const note = expectFacts(
    { warned, blocking, saveOn },
    {
      'Validation warns once on the empty set': warned.warn === 1,
      'its title names the check': warned.title === copy.title,
      'its detail names the outcome and the set': warned.detail === copy.detail,
      'nothing blocks': blocking === 0,
      'Save is still possible': saveOn === true,
    },
    `a Routed success outcome on a set with no results (${VALIDATION}.RoutedEmpty)`
  );
  return shown(c, `Validation tab: ${note}`);
});

export const BLANK_ROLL_ROWS = Object.freeze([blockedAmountRow, emptySetRow]);
