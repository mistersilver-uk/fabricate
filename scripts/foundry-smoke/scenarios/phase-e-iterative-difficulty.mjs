/**
 * Phase E's Action Difficulty and landed-take probe on the Iterative Attempts forge,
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
import { deleteHeldCopies, withSystemPatch } from '../pageOps/iterativeForge.mjs';

import { startIterativeCraft } from './phase-e-iterative-supply-rest.mjs';

/** The success tiers a default take may answer, and the failure tier an `impossible` take answers. */
/** Stable conditions the difficulty probe throws, so a caller can tell them apart without wording. */
export const DIFFICULTY_PROBE_CODES = Object.freeze({
  UNEXPECTED_REPLY: 'ERR_DIFFICULTY_PROBE_UNEXPECTED_REPLY',
  INGOTS_SHORT: 'ERR_DIFFICULTY_PROBE_INGOTS_SHORT',
  RUN_NOT_READ: 'ERR_DIFFICULTY_PROBE_RUN_NOT_READ',
});

/** The take each judgement names, carried on an unexpected-reply error as `what`. */
export const DIFFICULTY_TAKE_LABELS = Object.freeze({
  DEFAULT: 'the default take',
  IMPOSSIBLE: 'the impossible take',
  LANDED: 'the landed take',
  RUN_BEGUN_ON: 'the run begun while on',
});

export const SUCCESS_OUTCOME_IDS = Object.freeze(['great', 'hit']);
export const FAILURE_OUTCOME_IDS = Object.freeze(['miss']);
/** A landed take's check: the least demanding success tier, with no value. */
export const LANDED_CHECK = Object.freeze({
  success: true,
  outcomeId: 'hit',
  value: null,
  landed: true,
});

/** Puts the difficulty check on the forge and appends the two rolling actions to its library. */
export const DIFFICULTY_PATCH = Object.freeze({
  pick: ['craftingCheck', 'iterative'],
  apply: (prior) => ({
    craftingCheck: { ...prior.craftingCheck, routed: ITERATIVE_SMOKE_DIFFICULTY_CHECK },
    iterative: {
      ...prior.iterative,
      actions: [...prior.iterative.actions, ...ITERATIVE_SMOKE_DIFFICULTY_ACTIONS],
    },
  }),
});

/**
 * Gives the crafter two more forge ingots, one for each run the probe starts, appending the ids
 * its reply holds to `given` before it fails a reply short of two.
 */
export async function giveIngots(page, { crafterId, ingotItemId }, given = []) {
  const ids = await page.evaluate(
    async ({ crafterId, ingotItemId }) => {
      const ingot = game.items.get(ingotItemId);
      const held = { name: ingot.name, type: ingot.type, img: ingot.img };
      const flags = { core: { sourceId: ingot.uuid } };
      const made = await game.actors.get(crafterId).createEmbeddedDocuments('Item', [
        { ...held, flags },
        { ...held, flags },
      ]);
      return (made ?? []).map((item) => item.id);
    },
    { crafterId, ingotItemId }
  );
  given.push(...ids);
  if (ids.length < 2) {
    throw Object.assign(new Error(`gave ${ids.length} of 2 ingots`), {
      code: DIFFICULTY_PROBE_CODES.INGOTS_SHORT,
    });
  }
  return ids;
}

/** Turns the forge's iterative check off, keeping the rest of its library. */
export async function switchCheckOff(page, systemId) {
  await page.evaluate(async (systemId) => {
    const csm = game.fabricate.getCraftingSystemManager();
    const { iterative } = await csm.getSystem(systemId);
    await csm.updateSystem(systemId, { iterative: { ...iterative, check: { enabled: false } } });
  }, systemId);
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
  throw Object.assign(new Error(`${what} was answered ${JSON.stringify(reply)}`), {
    code: DIFFICULTY_PROBE_CODES.UNEXPECTED_REPLY,
    what,
  });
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
  if (reply.success !== true || !exact || reply.postedByMe !== 0)
    fail(DIFFICULTY_TAKE_LABELS.LANDED, reply);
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
      throw Object.assign(new Error(`the player never read run ${runId}`), {
        code: DIFFICULTY_PROBE_CODES.RUN_NOT_READ,
        runId,
      });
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
  await withSystemPatch(ctx.page, systemId, DIFFICULTY_PATCH, async () => {
    const given = [];
    try {
      await giveIngots(ctx.page, { crafterId, ingotItemId }, given);
      const on = await startIterativeCraft(ctx.page, { crafterId, recipeId });
      judgeRolled(DIFFICULTY_TAKE_LABELS.DEFAULT, await take(on.runId, 'hammerDefault'), success);
      judgeRolled(
        DIFFICULTY_TAKE_LABELS.IMPOSSIBLE,
        await take(on.runId, 'hammerImpossible'),
        failure
      );
      await switchCheckOff(ctx.page, systemId);
      const off = await startIterativeCraft(ctx.page, { crafterId, recipeId });
      judgeLanded(await take(off.runId, 'hammerImpossible'));
      judgeRolled(
        DIFFICULTY_TAKE_LABELS.RUN_BEGUN_ON,
        await take(on.runId, 'hammerDefault'),
        success
      );
    } catch (error) {
      // The runs consume the copies on success; a failed walk deletes those still held.
      await deleteHeldCopies(ctx.page, crafterId, given).catch(() => {});
      throw error;
    }
  });
  const wallMs = Date.now() - started;
  process.stdout.write(`  Iterative difficulty probe: ${wallMs} ms\n`);
  return { wallMs };
}
