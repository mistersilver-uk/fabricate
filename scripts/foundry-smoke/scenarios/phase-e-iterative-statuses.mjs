/**
 * Phase E's Workpiece Status and Every-session probe on the Iterative Attempts forge (issue 3089),
 * taken from the player's client. A status patch is merged into the forge library for one step; a
 * fresh one-step recipe whose goal cannot be met is then taken through `stoke` (applies `glowing`
 * for two sessions), `tend` (counts it down), the free `steady` (no countdown, no every-session
 * row) and `tend` again (ends it). The GM reads the same workpiece the player wrote, the run begun
 * before the patch carries none of it, and a reloaded player client reads the ended status gone.
 * The forge's library is restored whatever happens; times are never read, so none is pinned.
 */

import { isDeepStrictEqual as same } from 'node:util';

import { ITERATIVE_SMOKE_RECIPE, mergeStatusPatch } from '../fixtures/iterativeLibrary.mjs';
import { withinTime } from '../pageOps/chatCardCrafts.mjs';

import { awaitRunSeen } from './phase-e-iterative-difficulty.mjs';
import { startIterativeCraft, withRestore } from './phase-e-iterative-supply-rest.mjs';

const GLOW = Object.freeze({
  ingotName: 'Smoke Iterative Glow Ingot',
  barName: 'Smoke Iterative Glowing Bar',
  recipeName: 'Smoke iterative glowing',
});
/** The takes in order and what each leaves on the workpiece's step state and its newest log entry. */
export const STATUS_WALK = [
  {
    actionId: 'stoke',
    statuses: [{ statusId: 'glowing', remaining: 2, stacks: 1 }],
    everySession: [{ everySessionId: 'cool', counterId: 'heat', delta: -1, rolled: null }],
    statusChanges: [{ statusId: 'glowing', change: 'applied', remaining: 2, stacks: 1 }],
  },
  {
    actionId: 'tend',
    statuses: [{ statusId: 'glowing', remaining: 1, stacks: 1 }],
    everySession: [{ everySessionId: 'cool', counterId: 'heat', delta: -1, rolled: null }],
    statusChanges: [],
  },
  {
    actionId: 'steady',
    statuses: [{ statusId: 'glowing', remaining: 1, stacks: 1 }],
    everySession: [],
    statusChanges: [],
  },
  {
    actionId: 'tend',
    statuses: [],
    everySession: [{ everySessionId: 'cool', counterId: 'heat', delta: -1, rolled: null }],
    statusChanges: [{ statusId: 'glowing', change: 'ended', remaining: 1, stacks: 1 }],
  },
];

function fail(what, read) {
  throw new Error(`${what} read ${JSON.stringify(read)}`);
}

/** Throws unless `read` holds the `expected` statuses and newest-entry rows of a take. */
export function judgeStatusTake(what, read, expected) {
  const ok =
    read.found === true &&
    same(read.statuses, expected.statuses) &&
    same(read.last?.everySession, expected.everySession) &&
    same(read.last?.statusChanges, expected.statusChanges);
  if (!ok) fail(what, read);
}

/** Throws unless the run begun before the patch carries no status, and its terms none of the patch. */
export function judgeUnpatchedRun(read) {
  const ok =
    read.found === true &&
    same(read.statuses, []) &&
    same(read.terms.statusIds, []) &&
    same(read.terms.everySessionIds, []);
  if (!ok) fail('the run begun before the patch', read);
}

/** Throws unless the new run's terms carry the patch whole. */
export function judgePatchedTerms(read) {
  const ok =
    read.found === true &&
    same(read.terms.statusIds, ['glowing']) &&
    same(read.terms.everySessionIds, ['cool']);
  if (!ok) fail('the fresh run terms', read);
}

/** Throws unless `other` reads the very state `gm` does. */
export function judgeSameState(what, gm, other) {
  if (gm.found !== true || !same(gm, other)) {
    throw new Error(`${what} reads ${JSON.stringify(other)} against ${JSON.stringify(gm)}`);
  }
}

/**
 * Merges the status patch into the system's library; answers the prior `iterative`, and hands it
 * to `onPrior` before the write, so a failed write is still restored.
 */
export async function applyStatusPatch(page, systemId, onPrior = () => {}) {
  const prior = await page.evaluate(
    async (systemId) =>
      foundry.utils.deepClone(
        (await game.fabricate.getCraftingSystemManager().getSystem(systemId)).iterative
      ),
    systemId
  );
  onPrior(prior);
  const iterative = mergeStatusPatch(prior);
  await page.evaluate(
    async ({ systemId, iterative }) => {
      await game.fabricate.getCraftingSystemManager().updateSystem(systemId, { iterative });
    },
    { systemId, iterative }
  );
  return prior;
}

/** Writes back the `iterative` that `applyStatusPatch` answered. */
export async function restoreStatusPatch(page, systemId, prior) {
  await page.evaluate(
    async ({ systemId, prior }) => {
      await game.fabricate.getCraftingSystemManager().updateSystem(systemId, { iterative: prior });
    },
    { systemId, prior }
  );
}

/** The goal-less recipe, its own ingot and bar, and one ingot held; single creates only. */
export async function seedStatusRecipe(page, { crafterId, systemId }) {
  return await page.evaluate(
    async ({ crafterId, systemId, glow, recipeBlock }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const types = [...(game.documentTypes?.Item ?? [])];
      const type = types.includes('loot') ? 'loot' : types[0] || 'loot';
      const img = 'icons/commodities/metal/ingot-iron.webp';
      const create = async (name) => (await Item.createDocuments([{ name, type, img }]))[0];
      const ingot = await create(glow.ingotName);
      const bar = await create(glow.barName);
      const ingotId = (await csm.addItemFromUuid(systemId, ingot.uuid)).item.id;
      const barComponentId = (await csm.addItemFromUuid(systemId, bar.uuid)).item.id;
      const recipe = await game.fabricate.getRecipeManager().createRecipe({
        name: glow.recipeName,
        description: 'A goal the forge cannot meet.',
        craftingSystemId: systemId,
        img,
        ingredientSets: [
          {
            ingredientGroups: [
              {
                name: 'Ingot',
                options: [{ quantity: 1, match: { type: 'component', componentId: ingotId } }],
              },
            ],
          },
        ],
        resultGroups: [
          {
            name: 'Bar',
            producedWhen: [{ end: 'success', rules: [] }],
            results: [{ componentId: barComponentId, quantity: 1 }],
          },
        ],
        iterative: recipeBlock,
      });
      await game.actors
        .get(crafterId)
        .createEmbeddedDocuments('Item', [
          { name: ingot.name, type, img, flags: { core: { sourceId: ingot.uuid } } },
        ]);
      return { recipeId: recipe.id, itemIds: [ingot.id, bar.id] };
    },
    { crafterId, systemId, glow: GLOW, recipeBlock: ITERATIVE_SMOKE_RECIPE }
  );
}

/**
 * The run's first step as `page` reads it freshly from the actor flag: counters, statuses, the
 * revision, the log's length and newest entry's rows, and the ids the terms carry.
 */
export async function readStatusState(page, { crafterId, runId }) {
  return await page.evaluate(
    ({ crafterId, runId }) => {
      const crafter = game.actors.get(crafterId);
      const manager = game.fabricate.getCraftingRunManager();
      manager.invalidateCache?.(crafterId);
      const run = manager.getActiveRun(crafter, runId);
      const state = run?.steps?.[0]?.iterative;
      const last = state?.log?.at(-1);
      const terms = run?.termsSnapshot?.iterative;
      const ids = (list) => (Array.isArray(list) ? list.map((entry) => entry.id) : []);
      return foundry.utils.deepClone({
        found: Boolean(run),
        counters: state?.counters ?? null,
        statuses: state?.statuses ?? null,
        runRevision: run?.runRevision ?? null,
        log: state?.log?.length ?? 0,
        last: last
          ? { everySession: last.everySession ?? null, statusChanges: last.statusChanges ?? null }
          : null,
        terms: { statusIds: ids(terms?.statuses), everySessionIds: ids(terms?.everySession) },
      });
    },
    { crafterId, runId }
  );
}

/** The system's `iterative` library as `page` reads it. */
export async function readIterative(page, systemId) {
  return await page.evaluate(
    async (systemId) =>
      foundry.utils.deepClone(
        (await game.fabricate.getCraftingSystemManager().getSystem(systemId))?.iterative ?? null
      ),
    systemId
  );
}

/**
 * Polls up to `timeoutMs` until `readSeen()` equals `readExpected()`, rereading both on each pass
 * so a late write on either side converges; answers the last `{ expected, seen }`.
 */
export async function readUntilSame(
  readSeen,
  readExpected,
  { timeoutMs = 10_000, intervalMs = 200 } = {}
) {
  const deadline = Date.now() + timeoutMs;
  let expected = await readExpected();
  let seen = await readSeen();
  while (!same(expected, seen) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    expected = await readExpected();
    seen = await readSeen();
  }
  return { expected, seen };
}

/** Reloads `page` and waits for the same user's game and Fabricate's managers to be ready again. */
async function reloadClient(page, userId) {
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForFunction(
    (id) => {
      const { game } = globalThis;
      return (
        game?.ready === true &&
        game.user?.id === id &&
        game.fabricate?.getCraftingSystemManager?.()?.initialized === true &&
        game.fabricate?.getRecipeManager?.()?.initialized === true
      );
    },
    userId,
    { timeout: 180_000 }
  );
}

/** Restores the library, then reads it back on the GM page and on the player's until both match `prior`. */
async function restoreAndVerify(ctx, player, systemId, prior, timing) {
  await restoreStatusPatch(ctx.page, systemId, prior);
  for (const [who, page] of [
    ['the GM', ctx.page],
    ['the player', player.clientPage],
  ]) {
    const { seen } = await readUntilSame(
      () => readIterative(page, systemId),
      () => prior,
      timing
    );
    if (!same(seen, prior)) throw new Error(`${who} reads the forge library unrestored`);
  }
}

/**
 * The statuses probe. `staged` is the main run, begun before the patch; `takeFrom(page, request)`
 * is the walk's one take.
 */
export async function proveStatuses(ctx, player, forge, staged, takeFrom, timing = {}) {
  const started = Date.now();
  const { cleanup } = ctx.shared;
  const { crafterId } = cleanup;
  const { systemId } = forge;
  let prior = null;
  await withRestore(
    async () => {
      await applyStatusPatch(ctx.page, systemId, (read) => {
        prior = read;
      });
      const seeded = await seedStatusRecipe(ctx.page, { crafterId, systemId });
      cleanup.executionItemIds = [...(cleanup.executionItemIds || []), ...seeded.itemIds];
      cleanup.recipeIds = [...(cleanup.recipeIds || []), seeded.recipeId];
      const { runId } = await startIterativeCraft(ctx.page, {
        crafterId,
        recipeId: seeded.recipeId,
      });
      const ids = { crafterId, runId };
      judgePatchedTerms(await readStatusState(ctx.page, ids));
      if (!(await awaitRunSeen(player.clientPage, ids))) {
        throw new Error(`the player never read run ${runId}`);
      }
      for (const [index, expected] of STATUS_WALK.entries()) {
        const what = `take ${index + 1} (${expected.actionId})`;
        const reply = await withinTime(
          takeFrom(player.clientPage, { ...ids, actionId: expected.actionId }),
          60_000,
          `the ${expected.actionId} take never answered`
        );
        if (reply.success !== true) throw new Error(`${what} refused: ${reply.reason}`);
        judgeStatusTake(what, await readStatusState(ctx.page, ids), expected);
      }
      const readGm = () => readStatusState(ctx.page, ids);
      const readPlayer = () => readStatusState(player.clientPage, ids);
      const live = await readUntilSame(readPlayer, readGm, timing);
      judgeSameState('the player', live.expected, live.seen);
      judgeUnpatchedRun(await readStatusState(ctx.page, { crafterId, runId: staged.runId }));
      const userId = await player.clientPage.evaluate(() => game.user.id);
      await reloadClient(player.clientPage, userId);
      const reloaded = await readUntilSame(readPlayer, readGm, timing);
      judgeSameState('the reloaded player', reloaded.expected, reloaded.seen);
      if (!same(reloaded.seen.statuses, [])) fail('the reloaded player statuses', reloaded.seen);
    },
    async () => {
      if (prior !== null) await restoreAndVerify(ctx, player, systemId, prior, timing);
    }
  );
  const wallMs = Date.now() - started;
  process.stdout.write(`  Iterative statuses probe: ${wallMs} ms\n`);
  return { wallMs };
}
