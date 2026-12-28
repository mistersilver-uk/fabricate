/**
 * GA147: a choice group added in the task editor, saved, reopened and owed, on real Foundry.
 * Wildwood stores Simple with its check off and Scrape Ridge Moss untimed, its Success set holding
 * its moss row. In the task's editor the GM turns that row into a choice with `or…`, names a
 * second component for the new alternative and saves. After a reload the stored set holds one
 * group of the two, the player choosing, and the reopened editor draws it as the box of two
 * members. The player then attempts the task once: the run succeeds, owes that one choice of the
 * two, and awards nothing yet. The frame is the reopened editor's choice box, drawn once more after
 * the attempt. Before any write the row captures the system's check and features,
 * the gathering config, the places, the actor's gathering state and runs, the chat log and the
 * Items of both components, so the group, the run and every card and Item the attempt makes are
 * put back however the row ends.
 */

import { choiceFacts } from './choiceAwardRows.mjs';
import { heldItems, restoreHeldItems } from './d100FailureAwardRow.mjs';
import { captureFailureCosts, restoreFailureCosts } from './failureCostRow.mjs';
import { restoring, seeded, SPEC, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { closeApplication, MANAGER, openPlayerApp, PLAYER_APP } from './nav.mjs';
import { ROW } from './playerModeFactRows.mjs';
import { SIMPLE_TASK_ID } from './playerSimpleDetailRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { newRunId, runIds } from './simpleCurrencySaveRow.mjs';

// With the check off the set is drawn in the plain list, without a reserved role: found by its id.
const SUCCESS = `${TASK_EDITOR} [data-recipe-result-set-id="parity-moss-success"]`;
const BOX = `${SUCCESS} .fabricate-choice-group`;
const MEMBERS = `${BOX} [data-recipe-result-member]`;
const SAVE_TASK = `.fabricate-manager [data-gathering-task-back] ~ button:has(.fa-save)`;
const CARD = (id) => `${PLAYER_APP} .gathering-env-card[data-environment-id="${id}"]`;

/** In-page (GM): Simple with its check off and the task untimed, its Success set alone. Answers
 *  the set's first component and another of the system's, each `{ id, name }`. */
export async function storeSimpleChoice({ systemId, taskId }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const system = csm.getSystem(systemId);
  await csm.updateSystem(systemId, {
    gatheringCraftingCheck: {
      ...foundry.utils.deepClone(system.gatheringCraftingCheck),
      enabled: false,
    },
  });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.resolutionMode = 'simple';
  let firstId = null;
  slice.tasks = slice.tasks.map((task) => {
    if (task.id !== taskId) return task;
    const sets = (task.resultGroups ?? []).filter((group) => group?.role !== 'failure');
    firstId = sets[0]?.results?.[0]?.componentId ?? null;
    return { ...task, timeRequirement: null, resultGroups: sets };
  });
  await game.settings.set('fabricate', 'gatheringConfig', config);
  const pick = ({ id, name }) => ({ id, name });
  const first = system.components.find((component) => component.id === firstId);
  const other = system.components.find((component) => component.id !== firstId);
  return { first: pick(first), other: pick(other) };
}

/** In-page: the stored task's choice groups, each as its chooser and its members' components. */
export function storedChoices({ systemId, taskId }) {
  const tasks = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks ?? [];
  const task = tasks.find((entry) => entry.id === taskId);
  return (task?.resultGroups ?? [])
    .flatMap((group) => group?.results ?? [])
    .filter((result) => Array.isArray(result?.alternatives))
    .map((group) => ({
      chooser: group.chooser ?? 'playerChooses',
      members: group.alternatives.map((member) => member.componentId ?? null),
    }));
}

/** In the open editor: `or…` on the Success set's first row, a Component alternative naming
 *  `other`, then Save task. */
async function addChoiceAndSave(c, other) {
  await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="results"]`).first().click();
  const trigger = `${SUCCESS} [data-recipe-result-item] .manager-recipe-or-trigger`;
  await expectState(c.gm, trigger, "the Success row's or…");
  await c.gm.locator(trigger).first().click();
  await c.gm.locator('[data-menu-item="alternative-component"]').first().click();
  await expectState(c.gm, MEMBERS, 'the new choice');
  await c.gm.locator(MEMBERS).last().locator('[data-recipe-option-search]').fill(other.name);
  await c.gm.locator(`[data-recipe-option-suggestion="${other.id}"]`).first().click();
  await c.gm.locator(SAVE_TASK).first().click();
}

/** The task's editor opened on its Results tab, its choice box drawn. */
async function openChoiceBox(c, systemId) {
  await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, SIMPLE_TASK_ID);
  await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="results"]`).first().click();
  await expectState(c.gm, MEMBERS, 'the reopened choice');
}

/** The player attempts the task once from its inspector; answers the new run's id. */
async function attemptAsPlayer(c, seen) {
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, c.ids.actorId, 'gathering');
  await expectState(c.player, CARD(SPEC.environmentId), 'the place');
  await c.player.locator(CARD(SPEC.environmentId)).first().click();
  await c.player
    .locator(`${ROW(SIMPLE_TASK_ID)} .gathering-task-summary`)
    .first()
    .click();
  await c.player.locator(`${PLAYER_APP} [data-gathering-attempt]`).first().click();
  const where = { actorId: c.ids.actorId, taskId: SIMPLE_TASK_ID, seen };
  const handle = await c.gm.waitForFunction(newRunId, where, { timeout: 30_000 });
  return handle.jsonValue();
}

const total = (held) => held.reduce((sum, item) => sum + Number(item?.quantity ?? 0), 0);

const choiceEditorRow = {
  id: 'GA147',
  app: 'player',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    const where = { systemId, actorId, taskId: SIMPLE_TASK_ID };
    // Everything the row changes is captured before its first write, the Items once named.
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const items = [];
    const after = async () => {
      const failed = [];
      const step = async (name, run) => {
        try {
          await run();
        } catch (error) {
          failed.push(`${name}: ${error?.message ?? error}`);
        }
      };
      // An open manager keeps the system it read, and would save it over the one put back.
      await step('manager', () => c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) }));
      await step('player app', () =>
        c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) })
      );
      for (const { name, held } of items) {
        await step(name, () => c.gm.evaluate(restoreHeldItems, { actorId, name, held }));
      }
      failed.push(...(await c.gm.evaluate(restoreFailureCosts, { ...where, prior })));
      // A fresh client reads what was put back, not the page's memory of the row's writes.
      await step('reload', () => c.reloadGm());
      if (failed.length > 0) throw new Error(`GA147 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      const { first, other } = await c.gm.evaluate(storeSimpleChoice, where);
      for (const { name } of [first, other]) {
        items.push({ name, held: await c.gm.evaluate(heldItems, { actorId, name }) });
      }
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, SIMPLE_TASK_ID);
      await addChoiceAndSave(c, other);
      await c.gm.waitForFunction(storedChoicesReady, where, { timeout: 15_000 }).catch(() => null);
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      // What a fresh client reads from the stored setting, not the page's memory.
      await c.reloadGm();
      const stored = await c.gm.evaluate(storedChoices, where);
      await openChoiceBox(c, systemId);
      const reopened = await c.gm.locator(MEMBERS).count();
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      const before = await Promise.all(
        [first, other].map(({ name }) => c.gm.evaluate(heldItems, { actorId, name }))
      );
      const seenRuns = await c.gm.evaluate(runIds, { actorId });
      const runId = await attemptAsPlayer(c, seenRuns);
      const run = await c.gm.evaluate(choiceFacts, { actorId, runId });
      const held = await Promise.all(
        [first, other].map(({ name }) => c.gm.evaluate(heldItems, { actorId, name }))
      );
      const note = expectFacts(
        { first, other, stored, reopened, runId, run, before, held },
        {
          'the saved Success set holds one group of the two, the player choosing':
            JSON.stringify(stored) ===
            JSON.stringify([{ chooser: 'playerChooses', members: [first.id, other.id] }]),
          'the reopened editor draws it as the box of two members': reopened === 2,
          "the player's attempt succeeds": run.status === 'succeeded',
          'and owes that one choice of two': run.owed.length === 1 && run.owed[0].length === 2,
          'nothing of the choice is awarded yet': held.every(
            (list, index) => total(list) === total(before[index])
          ),
        },
        'a choice added in the editor, saved, reopened and owed'
      );
      // The frame is the reopened editor's choice box, the row's subject.
      await openChoiceBox(c, systemId);
      return { page: c.gm, root: BOX, size: null, note };
    });
  },
};

/** In-page: whether the stored task holds a choice group yet. */
export function storedChoicesReady({ systemId, taskId }) {
  const tasks = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks ?? [];
  const task = tasks.find((entry) => entry.id === taskId);
  return (task?.resultGroups ?? []).some((group) =>
    (group?.results ?? []).some((result) => Array.isArray(result?.alternatives))
  );
}

export const CHOICE_EDITOR_ROWS = Object.freeze([choiceEditorRow]);
