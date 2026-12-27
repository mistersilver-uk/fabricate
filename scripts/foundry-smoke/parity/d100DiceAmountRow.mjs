/**
 * GA99: a d100 drop row with a dice amount, on real Foundry. Wildwood stores d100, and Scrape Ridge
 * Moss's one drop row drops on every attempt with `1d4 + 2` beside its fixed quantity of 1, written
 * through the `gatheringConfig` setting. The GM gathers once with the d100 pinned to 100 and the
 * next die to its lowest face, so the amount is 3: the stored run plans 3 once, records the roll,
 * and awards 3 while later dice read 4, so a second roll would award 6. After both clients reload,
 * the GM's task editor opens the rule's row on Rolled with the expression in its field, and the
 * player's drop breakdown sends it. The frame is that Results tab. The row puts back all it changed.
 */

import { actorItemCounts, restoreActorItems } from './d100FailureEventsRow.mjs';
import { captureFailureCosts, restoreFailureCosts } from './failureCostRow.mjs';
import { M, restoring, seeded, shown, SPEC, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { MANAGER, closeApplication } from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { heldCount } from './upgradeProbes.mjs';

const TASK = 'parity-gather-moss';
const ROW = 'parity-drop-moss';
const FORMULA = '1d4 + 2';
const AMOUNT = `[data-gathering-task-drop-id="${ROW}"] [data-recipe-option-formula]`;

/** In-page (GM): Wildwood stores d100 with no failure rule, and `rowId` drops always, rolled. */
export async function storeDiceDrop({ systemId, taskId, rowId, formula }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const system = csm.getSystem(systemId);
  const check = foundry.utils.deepClone(system.gatheringCraftingCheck);
  await csm.updateSystem(systemId, {
    gatheringCraftingCheck: {
      ...check,
      enabled: true,
      d100: { ...check.d100, failureRule: 'none' },
    },
  });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.resolutionMode = 'd100';
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? {
          ...task,
          dropRows: task.dropRows.map((row) =>
            row.id === rowId
              ? { ...row, dropRate: 100, quantity: 1, quantityFormula: formula }
              : row
          ),
        }
      : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/**
 * In-page (GM): gather `taskId` once, each die reading the next of `uniforms` and then 0.001,
 * pinned until the run's award is applied; answers acceptance, the run's plan and its award.
 */
export async function gatherWithDice({ actorId, environmentId, taskId, uniforms }) {
  const actor = game.actors.get(actorId);
  const runs = game.fabricate.getGatheringRunManager();
  const seen = new Set(runs.getRunHistory(actor).map((record) => record.id));
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const queue = [...uniforms];
  CONFIG.Dice.parityOriginal ??= CONFIG.Dice.randomUniform;
  CONFIG.Dice.randomUniform = () => (queue.length > 0 ? queue.shift() : 0.001);
  const applied = (run) =>
    (run?.executionJournal?.effects ?? []).find(
      (effect) => effect?.effectId === 'results' && effect?.phase === 'applied'
    );
  try {
    const started = await game.fabricate.startGatheringAttempt({
      rememberedActorId: actorId,
      environmentId,
      taskId,
    });
    let record = null;
    for (let turn = 0; turn < 120 && !applied(record); turn += 1) {
      record = runs.getRunHistory(actor).find((entry) => !seen.has(entry.id)) ?? null;
      if (!applied(record)) await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const receipt = applied(record)?.receipt ?? [];
    return {
      accepted: started?.accepted === true,
      status: record?.status ?? null,
      planned: (applied(record)?.planned ?? []).map((entry) => [
        entry.quantity,
        entry.rolled ?? null,
      ]),
      awarded: receipt.map((entry) => entry.quantity),
    };
  } finally {
    CONFIG.Dice.randomUniform = CONFIG.Dice.parityOriginal;
  }
}

/** In-page: the amount fields of `rowId` in the breakdown `actorId`'s client is sent. */
export async function breakdownAmount({ actorId, environmentId, taskId, rowId }) {
  const breakdown = await game.fabricate.getGatheringDropBreakdown({
    rememberedActorId: actorId,
    environmentId,
    taskId,
  });
  const drop = (breakdown?.drops ?? []).find((entry) => entry?.id === rowId);
  return { quantity: drop?.quantity ?? null, quantityFormula: drop?.quantityFormula ?? null };
}

const d100DiceAmountRow = {
  id: 'GA99',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    const where = { systemId, actorId, taskId: TASK };
    const name = await c.gm.evaluate((id) => game.items.get(id)?.name ?? null, SPEC.items.moss);
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const held = await c.gm.evaluate(actorItemCounts, { actorId });
    const after = async () => {
      // An open manager keeps the check it read, and would save it over the one put back.
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      const failed = [];
      try {
        await c.gm.evaluate(restoreActorItems, { actorId, held });
      } catch (error) {
        failed.push(`items: ${error?.message ?? error}`);
      }
      failed.push(...(await c.gm.evaluate(restoreFailureCosts, { ...where, prior })));
      if (failed.length > 0) throw new Error(`GA99 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      const environmentId = SPEC.environmentId;
      await c.gm.evaluate(storeDiceDrop, { systemId, taskId: TASK, rowId: ROW, formula: FORMULA });
      const before = await c.gm.evaluate(heldCount, { actorId, name });
      // Foundry rolls `ceil((1 - u) * faces)`: 0.001 is a 100 on the d100, 0.999 a 1 on the d4.
      const run = await c.gm.evaluate(gatherWithDice, {
        actorId,
        environmentId,
        taskId: TASK,
        uniforms: [0.001, 0.999],
      });
      const gained = (await c.gm.evaluate(heldCount, { actorId, name })) - before;
      await c.reloadGm();
      await c.reloadPlayer();
      const sent = await c.player.evaluate(breakdownAmount, {
        actorId,
        environmentId,
        taskId: TASK,
        rowId: ROW,
      });
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, TASK);
      await c.gm.locator(`${TASK_EDITOR} #gathering-task-tab-results`).first().click();
      const cell = `${M} [data-gathering-task-panel="results"] ${AMOUNT}`;
      await expectState(c.gm, cell, "the drop row's Rolled amount field");
      const drawn = (await c.gm.locator(cell).first().inputValue())?.trim() ?? null;
      const note = expectFacts(
        { run, gained, sent, drawn },
        {
          'the attempt is accepted and succeeds': run.accepted && run.status === 'succeeded',
          'the run plans 3 from one roll of the expression':
            JSON.stringify(run.planned) === JSON.stringify([[3, { formula: FORMULA, total: 3 }]]),
          'it awards the planned 3, never a second roll': JSON.stringify(run.awarded) === '[3]',
          'the actor holds 3 more': gained === 3,
          "the player's breakdown sends the expression beside the fixed count":
            sent.quantityFormula === FORMULA && sent.quantity === 1,
          'the GM reads the expression after a reload': drawn === FORMULA,
        },
        'a d100 drop row with a dice amount'
      );
      return shown(c, `Results tab: ${note}`);
    });
  },
};

export const D100_DICE_AMOUNT_ROWS = Object.freeze([d100DiceAmountRow]);
