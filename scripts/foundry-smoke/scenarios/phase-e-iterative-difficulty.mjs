/**
 * Phase E's Action Difficulty and landed-take probe on the Iterative Attempts forge (issue 3087),
 * taken from the player's client. Under a relative check, a default take rolls a success tier and
 * an `impossible` take the failure tier; with the iterative check off, a fresh run's take lands on
 * the least demanding success tier with no value and no message, while the run begun with the
 * check on still rolls. The forge's check and library are restored whatever happens.
 */

import {
  ITERATIVE_SMOKE_DIFFICULTY_ACTIONS,
  ITERATIVE_SMOKE_DIFFICULTY_CHECK,
} from '../fixtures/iterativeLibrary.mjs';
import { withinTime } from '../pageOps/chatCardCrafts.mjs';

import { startIterativeCraft, withRestore } from './phase-e-iterative-supply-rest.mjs';

/** The success tiers a default take may answer, and the failure tier an `impossible` take answers. */
export const SUCCESS_OUTCOME_IDS = Object.freeze(['great', 'hit']);
export const FAILURE_OUTCOME_IDS = Object.freeze(['miss']);
/** A landed take's check: the least demanding success tier, with no value. */
export const LANDED_CHECK = Object.freeze({
  success: true,
  outcomeId: 'hit',
  value: null,
  landed: true,
});

/**
 * Puts the difficulty check on the forge and appends the two rolling actions in the one read that
 * captures the prior `craftingCheck` and `iterative`, which it answers for the restore.
 */
export async function applyDifficultyCheck(page, systemId) {
  return await page.evaluate(
    async ({ systemId, routed, actions }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const current = await csm.getSystem(systemId);
      const prior = foundry.utils.deepClone({
        craftingCheck: current.craftingCheck,
        iterative: current.iterative,
      });
      await csm.updateSystem(systemId, {
        craftingCheck: { ...prior.craftingCheck, routed },
        iterative: { ...prior.iterative, actions: [...prior.iterative.actions, ...actions] },
      });
      return prior;
    },
    {
      systemId,
      routed: ITERATIVE_SMOKE_DIFFICULTY_CHECK,
      actions: ITERATIVE_SMOKE_DIFFICULTY_ACTIONS,
    }
  );
}

/** Gives the crafter two more forge ingots, one for each run the probe starts. */
export async function giveIngots(page, { crafterId, ingotItemId }) {
  await page.evaluate(
    async ({ crafterId, ingotItemId }) => {
      const ingot = game.items.get(ingotItemId);
      const held = { name: ingot.name, type: ingot.type, img: ingot.img };
      const flags = { core: { sourceId: ingot.uuid } };
      await game.actors.get(crafterId).createEmbeddedDocuments('Item', [
        { ...held, flags },
        { ...held, flags },
      ]);
    },
    { crafterId, ingotItemId }
  );
}

/** Turns the forge's iterative check off, keeping the rest of its library. */
export async function switchCheckOff(page, systemId) {
  await page.evaluate(async (systemId) => {
    const csm = game.fabricate.getCraftingSystemManager();
    const { iterative } = await csm.getSystem(systemId);
    await csm.updateSystem(systemId, { iterative: { ...iterative, check: { enabled: false } } });
  }, systemId);
}

/** Writes back the `craftingCheck` and `iterative` that `applyDifficultyCheck` answered. */
export async function restoreDifficultyCheck(page, systemId, prior) {
  await page.evaluate(
    async ({ systemId, prior }) => {
      await game.fabricate.getCraftingSystemManager().updateSystem(systemId, prior);
    },
    { systemId, prior }
  );
}

/** Polls up to `timeoutMs` until `page` reads the run as active; answers whether it does. */
export async function awaitRunSeen(page, { crafterId, runId }, timeoutMs = 10_000) {
  return await page.evaluate(
    async ({ crafterId, runId, timeoutMs }) => {
      const manager = game.fabricate.getCraftingRunManager();
      const crafter = game.actors.get(crafterId);
      const seen = () => {
        manager.invalidateCache?.(crafterId);
        return Boolean(manager.getActiveRun(crafter, runId));
      };
      const deadline = Date.now() + timeoutMs;
      let found = seen();
      while (!found && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        found = seen();
      }
      return found;
    },
    { crafterId, runId, timeoutMs }
  );
}

function fail(what, reply) {
  throw new Error(`${what} was answered ${JSON.stringify(reply)}`);
}

/**
 * A rolled take: committed, its check a finite value on one of `outcomeIds` with `success`, never
 * landed, and the player posted one message for it, carrying its roll.
 */
export function judgeRolled(what, reply, { success, outcomeIds }) {
  const { check } = reply;
  const rolled =
    check !== null &&
    !Object.hasOwn(check, 'landed') &&
    Number.isFinite(check.value) &&
    check.success === success &&
    outcomeIds.includes(check.outcomeId);
  const posted = reply.postedByMe === 1 && reply.myLastRolls === 1;
  if (reply.success !== true || !rolled || !posted) fail(what, reply);
}

/** A landed take: committed, its check exactly `LANDED_CHECK`, and the player posted nothing. */
export function judgeLanded(reply) {
  const check = reply.check ?? {};
  const keys = Object.keys(check).sort((a, b) => a.localeCompare(b));
  const expected = Object.keys(LANDED_CHECK).sort((a, b) => a.localeCompare(b));
  const exact =
    JSON.stringify(keys) === JSON.stringify(expected) &&
    expected.every((key) => check[key] === LANDED_CHECK[key]);
  if (reply.success !== true || !exact || reply.postedByMe !== 0) fail('the landed take', reply);
}

/**
 * The difficulty probe: on a fresh run the default take succeeds and the `impossible` one fails;
 * with the check off a second run's `impossible` take lands, and the first run still rolls.
 * `takeFrom(page, request)` is the walk's one take, answering `{ check, postedByMe, ... }`.
 */
export async function proveActionDifficulty(ctx, player, forge, takeFrom) {
  const started = Date.now();
  const { crafterId } = ctx.shared.cleanup;
  const { systemId, recipeId } = forge;
  const take = async (runId, actionId) => {
    if (!(await awaitRunSeen(player.clientPage, { crafterId, runId }))) {
      throw new Error(`the player never read run ${runId}`);
    }
    return await withinTime(
      takeFrom(player.clientPage, { crafterId, runId, actionId }),
      60_000,
      `the ${actionId} take never answered`
    );
  };
  const success = { success: true, outcomeIds: SUCCESS_OUTCOME_IDS };
  const failure = { success: false, outcomeIds: FAILURE_OUTCOME_IDS };
  const ingotItemId = forge.itemIds[0];
  const prior = await applyDifficultyCheck(ctx.page, systemId);
  await withRestore(
    async () => {
      await giveIngots(ctx.page, { crafterId, ingotItemId });
      const on = await startIterativeCraft(ctx.page, { crafterId, recipeId });
      judgeRolled('the default take', await take(on.runId, 'hammerDefault'), success);
      judgeRolled('the impossible take', await take(on.runId, 'hammerImpossible'), failure);
      await switchCheckOff(ctx.page, systemId);
      const off = await startIterativeCraft(ctx.page, { crafterId, recipeId });
      judgeLanded(await take(off.runId, 'hammerImpossible'));
      judgeRolled('the run begun while on', await take(on.runId, 'hammerDefault'), success);
    },
    () => restoreDifficultyCheck(ctx.page, systemId, prior)
  );
  const wallMs = Date.now() - started;
  process.stdout.write(`  Iterative difficulty probe: ${wallMs} ms\n`);
  return { wallMs };
}
