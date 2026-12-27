/**
 * GA103: a d100 task's drop rules as an ordered list, on real Foundry. Wildwood stores d100 under
 * Highest ranked successful drop, and Scrape Ridge Moss holds two rules: its 50% rule first and a
 * 10% rule second, which that 50% rule always beats. The GM opens the task's Drops tab, reads the
 * two rows numbered 1 and 2 with the second marked never granted, opens the second in place, adds
 * a biome modifier in its opened row, moves it up and saves. The stored order is then the moved
 * one, the moved rule is no longer marked, and only that rule's id gains the modifier. The frame is
 * that Drops tab with the rule still open. The row puts back all it changed.
 */

import { captureFailureCosts, restoreFailureCosts } from './failureCostRow.mjs';
import { M, restoring, seeded, shown, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { MANAGER, closeApplication } from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const FIRST = 'parity-drop-moss';
const SECOND = 'parity-drop-moss-rare';
const RULES = `${M} [data-gathering-task-panel="results"] [data-gathering-task-drop-rules]`;
const SAVE_TASK = `${M} [data-gathering-task-back] ~ button:has(.fa-save)`;

/** In-page (GM): Wildwood ranks its d100 drops, and `taskId` holds its rule, then a rarer copy. */
export async function storeRankedRules({ systemId, taskId, firstId, secondId }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const check = foundry.utils.deepClone(csm.getSystem(systemId).gatheringCraftingCheck);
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
  slice.rules = { ...slice.rules, rewardSelectionMode: 'highestRankedDrop' };
  slice.tasks = slice.tasks.map((task) => {
    if (task.id !== taskId) return task;
    const first = task.dropRows.find((row) => row.id === firstId);
    const rows = [
      { ...first, dropRate: 50 },
      { ...first, id: secondId, dropRate: 10 },
    ];
    return { ...task, dropRows: rows };
  });
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page: `taskId`'s stored drop rule ids, in order. */
export function storedRuleOrder({ systemId, taskId }) {
  const config = game.settings.get('fabricate', 'gatheringConfig');
  const task = config.systems[systemId]?.tasks?.find((entry) => entry.id === taskId);
  return (task?.dropRows ?? []).map((row) => row.id);
}

/** In-page: whether `taskId` stores its drop rules in `order`. */
export function storesRuleOrder({ systemId, taskId, order }) {
  const config = game.settings.get('fabricate', 'gatheringConfig');
  const task = config.systems[systemId]?.tasks?.find((entry) => entry.id === taskId);
  return JSON.stringify((task?.dropRows ?? []).map((row) => row.id)) === JSON.stringify(order);
}

/** In-page: each stored rule's id and its biome modifiers' count. */
export function storedBiomeCounts({ systemId, taskId }) {
  const config = game.settings.get('fabricate', 'gatheringConfig');
  const task = config.systems[systemId]?.tasks?.find((entry) => entry.id === taskId);
  return Object.fromEntries(
    (task?.dropRows ?? []).map((row) => [row.id, row.conditionModifiers?.biome?.length ?? 0])
  );
}

/** In-page: each drawn rule as its id, its number and whether it is marked never granted. */
export function drawnRules(rules) {
  return [...document.querySelectorAll(`${rules} [data-gathering-task-drop-id]`)].map((row) => ({
    id: row.dataset.gatheringTaskDropId,
    number: row.querySelector('[data-sortable-ordinal]')?.textContent?.trim() ?? null,
    never: Boolean(row.querySelector('[data-gathering-drop-never-granted]')),
  }));
}

const d100DropRulesRow = {
  id: 'GA103',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    const where = { systemId, actorId, taskId: TASK };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const after = async () => {
      // An open manager keeps the check it read, and would save it over the one put back.
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      const failed = await c.gm.evaluate(restoreFailureCosts, { ...where, prior });
      if (failed.length > 0) throw new Error(`GA103 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      const ids = { firstId: FIRST, secondId: SECOND };
      await c.gm.evaluate(storeRankedRules, { systemId, taskId: TASK, ...ids });
      await c.reloadGm();
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, TASK);
      await c.gm.locator(`${TASK_EDITOR} #gathering-task-tab-results`).first().click();
      await expectState(
        c.gm,
        `${RULES} [data-gathering-task-drop-id="${SECOND}"]`,
        'the rare rule'
      );
      const before = await c.gm.evaluate(drawnRules, RULES);
      const biomesBefore = await c.gm.evaluate(storedBiomeCounts, { systemId, taskId: TASK });
      const second = `${RULES} [data-gathering-task-drop-id="${SECOND}"]`;
      await c.gm.locator(`${second} [data-sortable-disclosure="${SECOND}"]`).first().click();
      const body = `${second} [data-gathering-drop-modifier-body="${SECOND}"]`;
      await expectState(c.gm, body, 'the opened rule');
      await c.gm
        .locator(
          `${body} [data-gathering-drop-condition-modifier-picker="biome"] .fabricate-icon-button`
        )
        .first()
        .click();
      await expectState(
        c.gm,
        `${body} [data-gathering-drop-condition-modifiers="biome"] [data-gathering-drop-modifier-id]`,
        'the added biome modifier'
      );
      await c.gm
        .locator(`${RULES} [data-gathering-task-drop-id="${SECOND}"] [data-sortable-move="up"]`)
        .first()
        .click();
      await c.gm.locator(SAVE_TASK).first().click();
      const moved = [SECOND, FIRST];
      // The save lands when the stored order is the moved one; one that never lands fails below.
      await c.gm
        .waitForFunction(
          storesRuleOrder,
          { systemId, taskId: TASK, order: moved },
          { timeout: 10_000 }
        )
        .catch(() => {});
      const stored = await c.gm.evaluate(storedRuleOrder, { systemId, taskId: TASK });
      const biomes = await c.gm.evaluate(storedBiomeCounts, { systemId, taskId: TASK });
      const open = await c.gm.evaluate(
        (selector) => Boolean(document.querySelector(selector)?.closest('.is-expanded')),
        `${RULES} [data-gathering-drop-modifier-body="${SECOND}"]`
      );
      const drawn = await c.gm.evaluate(drawnRules, RULES);
      const note = expectFacts(
        { before, stored, drawn, biomesBefore, biomes, open },
        {
          'the rules are drawn numbered 1 and 2, in their stored order':
            JSON.stringify(before.map((row) => [row.id, row.number])) ===
            JSON.stringify([
              [FIRST, '1'],
              [SECOND, '2'],
            ]),
          'the rarer rule below the commoner one is marked never granted':
            before[1]?.never === true && before[0]?.never === false,
          'Save stores the moved order': JSON.stringify(stored) === JSON.stringify(moved),
          'the moved rule is drawn first, and no rule is marked':
            drawn[0]?.id === SECOND && drawn.every((row) => !row.never),
          'Save stores the opened rule’s biome modifier on its id, and on no other rule':
            biomes[SECOND] === biomesBefore[SECOND] + 1 && biomes[FIRST] === biomesBefore[FIRST],
          'the rule stays open in the frame': open,
        },
        'a d100 task’s ordered drop rules'
      );
      return shown(c, `Drops tab: ${note}`);
    });
  },
};

export const D100_DROP_RULES_ROWS = Object.freeze([d100DropRulesRow]);
