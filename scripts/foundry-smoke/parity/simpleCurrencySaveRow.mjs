/**
 * GA113: a currency result added in the task editor, saved and paid, on real Foundry with dnd5e.
 * Wildwood stores Simple with its check off, its currency on and its chat card on, and the
 * world's ladder leads with gold at `system.currency.gp`. In Scrape Ridge Moss's editor the GM
 * adds a Currency row of 25 gold to the Success set and saves. After a reload the stored set holds
 * it; the player attempts the untimed task once, and the run, found by its id, credited 25 gold
 * once, the actor holds 25 more gold, the chat card names the credit, and the player's Journal
 * history lists it. The row closes the manager, then puts back the system, the whole gathering
 * config, the world's currency config, and the actor's gold, moss, runs and chat cards.
 */

import { gpLadder, writeCurrencyConfig } from '../pageOps/iterativeForge.mjs';

import { captureCurrency, creditFacts } from './currencyAwardRow.mjs';
import { heldItems, restoreHeldItems } from './d100FailureAwardRow.mjs';
import { captureFailureCosts, restoreFailureCosts } from './failureCostRow.mjs';
import { restoring, seeded, SPEC, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { closeApplication, MANAGER, openPlayerApp, PLAYER_APP, selectWorkpiece } from './nav.mjs';
import { ROW } from './playerModeFactRows.mjs';
import { messageIds } from './playerPicksRow.mjs';
import { SIMPLE_TASK_ID } from './playerSimpleDetailRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const AMOUNT = 25;
const GP = Object.freeze({
  id: 'gp',
  label: 'Gold',
  abbreviation: 'gp',
  actorPath: 'system.currency.gp',
  contains: [],
});
// With the check off the set is drawn in the plain list, without a reserved role: found by its id.
const SUCCESS = `${TASK_EDITOR} [data-recipe-result-set-id="parity-moss-success"]`;
const ADDER = `${SUCCESS} [data-recipe-add="result-item"]`;
const ROWS = `${SUCCESS} [data-recipe-result-item]`;
const SAVE_TASK = `.fabricate-manager [data-gathering-task-back] ~ button:has(.fa-save)`;
const CARD = (id) => `${PLAYER_APP} .gathering-env-card[data-environment-id="${id}"]`;
const PROMPT_SUBMIT = `${PLAYER_APP} [data-roll-prompt] button[type="submit"]`;
const HISTORY = `${PLAYER_APP} [data-journal-history-detail]`;

/** In-page (GM): Simple with its check off, currency and the chat card on, the task untimed. */
export async function storeSimpleCurrency({ systemId, taskId }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const system = csm.getSystem(systemId);
  await csm.updateSystem(systemId, {
    requirements: { ...system.requirements, currency: { enabled: true } },
    features: { ...system.features, chatOutput: true },
    gatheringCraftingCheck: {
      ...foundry.utils.deepClone(system.gatheringCraftingCheck),
      enabled: false,
    },
  });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.resolutionMode = 'simple';
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? {
          ...task,
          timeRequirement: null,
          resultGroups: (task.resultGroups ?? []).filter((group) => group?.role !== 'failure'),
        }
      : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page (GM): put back the system's requirements, its currency switch among them. */
export async function restoreRequirements({ systemId, requirements }) {
  await game.fabricate.getCraftingSystemManager().updateSystem(systemId, { requirements });
}

/** In-page (GM): put back the actor's gold. */
export async function restoreGold({ actorId, gold }) {
  await game.actors.get(actorId)?.update({ 'system.currency.gp': gold });
}

/** In-page: the stored task's currency rows, as `[unit, quantity]`. */
export function storedCurrencyRows({ systemId, taskId }) {
  const tasks = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.tasks ?? [];
  const task = tasks.find((entry) => entry.id === taskId);
  return (task?.resultGroups ?? [])
    .flatMap((group) => group?.results ?? [])
    .filter((result) => result?.kind === 'currency')
    .map((result) => [result.unit, result.quantity]);
}

/** In-page: the id of the actor's newest finished run of `taskId` not in `seen`, or false. */
export function newRunId({ actorId, taskId, seen }) {
  const actor = game.actors.get(actorId);
  const history = game.fabricate.getGatheringRunManager().getRunHistory(actor) ?? [];
  const run = history.find((entry) => entry?.taskId === taskId && !seen.includes(entry.id));
  return run?.id ?? false;
}

/** In-page: the ids of the actor's finished runs. */
export function runIds({ actorId }) {
  const actor = game.actors.get(actorId);
  return (game.fabricate.getGatheringRunManager().getRunHistory(actor) ?? []).map(
    (entry) => entry.id
  );
}

/** In-page (GM): the gathering chat cards posted since `seen`, as their text. */
export function newCards({ seen }) {
  const known = new Set(seen);
  return game.messages.contents
    .filter((message) => !known.has(message.id))
    .map((message) => message.content ?? '')
    .filter((content) => content.includes('fabricate-gather-chat'));
}

/** In-page (GM): whether run `runId`'s credit is applied and a gathering card has been posted. */
export function creditSettled({ actorId, runId, seen }) {
  const actor = game.actors.get(actorId);
  const run = game.fabricate.getGatheringRunManager().getRun(actor, runId);
  const credit = (run?.executionJournal?.effects ?? []).find((e) => e.effectId === 'rewards');
  const known = new Set(seen);
  const posted = game.messages.contents.some(
    (message) => !known.has(message.id) && (message.content ?? '').includes('fabricate-gather-chat')
  );
  return credit?.phase === 'applied' && posted;
}

/** In-page: the reward rows of the Journal history's open run, as their text. */
export function historyRewards({ root }) {
  return [...document.querySelectorAll(`${root} [data-fact-row]`)]
    .filter((row) => row.querySelector('i.fa-coins') !== null)
    .map((row) => row.textContent.trim().replaceAll(/\s+/g, ' '));
}

/** In the open editor, add a Currency row of `AMOUNT` gold to the Success set and save. */
async function addGoldAndSave(c) {
  await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="results"]`).first().click();
  await expectState(c.gm, ADDER, "the Success set's adder");
  await c.gm.locator(ADDER).first().click();
  await c.gm.locator('[data-menu-item="result-currency"]').first().click();
  // The row just added is the set's last, its subject search focused.
  const row = c.gm.locator(ROWS).last();
  await row.locator('[data-recipe-option-search]').fill('Gold');
  await c.gm.locator('[data-recipe-option-suggestion="gp"]').first().click();
  const amount = row.locator('[data-recipe-currency-amount]');
  await amount.fill(String(AMOUNT));
  await amount.press('Tab');
  await c.gm.locator(SAVE_TASK).first().click();
}

/** The player attempts the task once from its inspector, answering a roll prompt if one opens. */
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
  const prompt = c.player.locator(PROMPT_SUBMIT).first();
  if (await prompt.isVisible({ timeout: 3000 }).catch(() => false)) await prompt.click();
  const handle = await c.gm.waitForFunction(newRunId, where, { timeout: 30_000 });
  return handle.jsonValue();
}

const simpleCurrencySaveRow = {
  id: 'GA113',
  app: 'player',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    const where = { systemId, actorId, taskId: SIMPLE_TASK_ID };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const priorCurrency = await c.gm.evaluate(captureCurrency, where);
    // The attempt also awards moss, which a raised stack or a new item keeps on the actor.
    const moss = await c.gm.evaluate((id) => game.items.get(id)?.name ?? null, SPEC.items.moss);
    const held = await c.gm.evaluate(heldItems, { actorId, name: moss });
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
      await step('currency config', () => writeCurrencyConfig(c.gm, priorCurrency.currency));
      await step('currency switch', () =>
        c.gm.evaluate(restoreRequirements, { systemId, requirements: priorCurrency.requirements })
      );
      await step('gold', () => c.gm.evaluate(restoreGold, { actorId, gold: priorCurrency.gold }));
      await step('moss', () => c.gm.evaluate(restoreHeldItems, { actorId, name: moss, held }));
      failed.push(...(await c.gm.evaluate(restoreFailureCosts, { ...where, prior })));
      if (failed.length > 0) throw new Error(`GA113 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      await writeCurrencyConfig(c.gm, gpLadder(priorCurrency.currency, GP));
      await c.gm.evaluate(storeSimpleCurrency, where);
      await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, SIMPLE_TASK_ID);
      await addGoldAndSave(c);
      await c.gm.waitForFunction(
        (args) => {
          const tasks =
            game.settings.get('fabricate', 'gatheringConfig')?.systems?.[args.systemId]?.tasks ??
            [];
          const task = tasks.find((entry) => entry.id === args.taskId);
          return (task?.resultGroups ?? []).some((group) =>
            (group?.results ?? []).some((result) => result?.kind === 'currency')
          );
        },
        where,
        { timeout: 15_000 }
      );
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      // What a fresh client reads from the stored setting, not the page's memory.
      await c.reloadGm();
      const stored = await c.gm.evaluate(storedCurrencyRows, where);
      const seenRuns = await c.gm.evaluate(runIds, { actorId });
      const seenCards = await c.gm.evaluate(messageIds);
      const runId = await attemptAsPlayer(c, seenRuns);
      // The run succeeds before its credit is applied and its card posted; a timeout throws
      // nothing of its own, so the facts name what is missing.
      await c.gm
        .waitForFunction(creditSettled, { actorId, runId, seen: seenCards }, { timeout: 15_000 })
        .catch(() => null);
      const facts = await c.gm.evaluate(creditFacts, { actorId, runId });
      await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
      await openPlayerApp(c.player, actorId, 'journal');
      await expectState(c.player, `${PLAYER_APP} [data-journal-state]`, 'the Journal');
      await selectWorkpiece(c.player, runId);
      await expectState(c.player, HISTORY, "the run's history");
      const rewards = await c.player.evaluate(historyRewards, { root: HISTORY });
      // Read last, so a second card posted meanwhile is still counted.
      const cards = await c.gm.evaluate(newCards, { seen: seenCards });
      const credited = `${AMOUNT} gp`;
      const note = expectFacts(
        { stored, runId, facts, cards, rewards, before: priorCurrency.gold },
        {
          'the saved Success set holds 25 gold':
            JSON.stringify(stored) === JSON.stringify([['gp', AMOUNT]]),
          'the attempt succeeds and its run is found by id': facts.status === 'succeeded',
          'the run credits 25 gold once':
            facts.phase === 'applied' &&
            JSON.stringify(facts.credits) === JSON.stringify([credited]),
          'the actor holds 25 more gold': facts.gold === priorCurrency.gold + AMOUNT,
          'one chat card names the credit':
            cards.length === 1 &&
            cards[0].includes('data-reward-kind="currency"') &&
            cards[0].includes(credited),
          "the player's Journal history lists the credit":
            rewards.length === 1 && rewards[0].includes(credited),
        },
        'a currency result added in the editor, saved and paid'
      );
      return { page: c.player, root: HISTORY, size: null, note };
    });
  },
};

export const SIMPLE_CURRENCY_SAVE_ROWS = Object.freeze([simpleCurrencySaveRow]);
