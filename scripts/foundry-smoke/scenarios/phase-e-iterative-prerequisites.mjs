/**
 * Phase E's prerequisite and start-rule probe (issue 3088), on a forge of its own: the GM captures
 * the raw world Character Prerequisite setting, then seeds a prerequisite the crafter fails before
 * any start, so the run's terms hold it. A fresh start records its ingot's +2 heat contribution in
 * `startedWith`; the gated action is refused `prerequisite-unmet` with the run unchanged and
 * nothing posted, and Bellows halves the ungated action's fuel cost in `paid`. A second recipe that
 * requires the prerequisite is refused `recipe-prerequisite-unmet` with no run created. A
 * `finally` writes the captured raw setting back and reloads the store, because a save through the
 * store marks both libraries seeded. Its system, items and recipes join the walk's cleanup.
 */

import {
  ITERATIVE_SMOKE_E6_LIBRARY,
  ITERATIVE_SMOKE_E6_PREREQUISITE,
  ITERATIVE_SMOKE_E6_RECIPE,
  ROUTED_D20_CHECK,
} from '../fixtures/iterativeLibrary.mjs';
import { withinTime } from '../pageOps/chatCardCrafts.mjs';
import { seedIterativeRecipe } from '../pageOps/seedIterativeRecipe.mjs';

import { awaitRunSeen } from './phase-e-iterative-difficulty.mjs';
import { startIterativeCraft } from './phase-e-iterative-supply-rest.mjs';

export const PREREQUISITE_FORGE = Object.freeze({
  name: 'Smoke Prerequisite Forge',
  fresh: { ingotName: 'Smoke Rule Ingot', barName: 'Smoke Rule Bar', recipeName: 'Smoke rule bar' },
  required: {
    ingotName: 'Smoke Guild Ingot',
    barName: 'Smoke Guild Bar',
    recipeName: 'Smoke guild bar',
  },
});
/** The gated and the ungated action the probe takes, in order. */
export const PREREQUISITE_TAKES = Object.freeze({ gated: 'temper', adjusted: 'stoke' });
/** The setting the store persists, read and written raw. */
export const CHARACTER_LIBRARIES_SETTING = Object.freeze({
  namespace: 'fabricate',
  key: 'characterLibraries',
});
/** What the fresh start's ingot adds to heat, per unit consumed. */
export const RULE_HEAT = 2;

/** Appends `ids` to the walk's cleanup list `key`, as soon as they exist. */
export function registerCleanup(cleanup, key, ids) {
  cleanup[key] = [...(cleanup[key] || []), ...ids];
}

/**
 * The probe's system with `ITERATIVE_SMOKE_E6_LIBRARY`, the fresh recipe (whose ingot carries the
 * +2 heat rule) and the required one through the shared seed, one ingot each on the crafter.
 */
export async function seedPrerequisiteForge(page, cleanup) {
  const { crafterId } = cleanup;
  const systemId = await page.evaluate(
    async (name) =>
      (
        await game.fabricate
          .getCraftingSystemManager()
          .createSystem({ name, description: 'Prerequisites.' })
      ).id,
    PREREQUISITE_FORGE.name
  );
  registerCleanup(cleanup, 'executionSystemIds', [systemId]);
  await page.evaluate(
    async ({ systemId, library, routed }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const created = await csm.getSystem(systemId);
      await csm.updateSystem(systemId, {
        resolutionMode: 'iterative',
        visibilityMode: 'global',
        features: { ...created.features, chatOutput: true, multiStepRecipes: false },
        craftingCheck: { ...created.craftingCheck, routed },
        iterative: library,
      });
    },
    { systemId, library: ITERATIVE_SMOKE_E6_LIBRARY, routed: ROUTED_D20_CHECK }
  );
  const seed = async (names, recipeBlock) => {
    const seeded = await seedIterativeRecipe(page, {
      crafterId,
      systemId,
      names,
      description: 'A bar worked under requirements.',
      recipeBlock,
    });
    registerCleanup(cleanup, 'recipeIds', [seeded.recipeId]);
    registerCleanup(cleanup, 'executionItemIds', seeded.itemIds);
    return seeded;
  };
  const fresh = await seed(PREREQUISITE_FORGE.fresh, ITERATIVE_SMOKE_E6_RECIPE);
  const required = await seed(PREREQUISITE_FORGE.required, {
    ...ITERATIVE_SMOKE_E6_RECIPE,
    prerequisiteIds: [ITERATIVE_SMOKE_E6_PREREQUISITE.id],
  });
  const ingotId = await page.evaluate(
    async ({ systemId, ingotName, amount }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const system = await csm.getSystem(systemId);
      const ingot = system.components.find((entry) => entry.name === ingotName);
      const rules = [{ id: 'ingotHeat', counterId: 'heat', op: 'add', amount, per: 'unit' }];
      const componentRules = [{ componentId: ingot.id, rules }];
      await csm.updateSystem(systemId, { iterative: { ...system.iterative, componentRules } });
      return ingot.id;
    },
    { systemId, ingotName: PREREQUISITE_FORGE.fresh.ingotName, amount: String(RULE_HEAT) }
  );
  return {
    systemId,
    ingotId,
    freshRecipeId: fresh.recipeId,
    requiredRecipeId: required.recipeId,
    recipeIds: [fresh.recipeId, required.recipeId],
    itemIds: [...fresh.itemIds, ...required.itemIds],
  };
}

/** The raw world setting, `{ value }`, before anything here writes it. */
export async function captureRawPrerequisites(page) {
  return await page.evaluate(
    ({ namespace, key }) => ({
      value: foundry.utils.deepClone(game.settings.get(namespace, key)),
    }),
    CHARACTER_LIBRARIES_SETTING
  );
}

/** Adds the probe's prerequisite to the world library through the store. */
export async function seedPrerequisite(page, prerequisite = ITERATIVE_SMOKE_E6_PREREQUISITE) {
  await page.evaluate(async (entry) => {
    const store = game.fabricate.getCharacterLibrariesStore();
    const held = store.listCharacterPrerequisites().filter((row) => row.id !== entry.id);
    await store.saveCharacterPrerequisites([...held, entry]);
  }, prerequisite);
}

/** Writes the captured raw setting back and reloads the store from it. */
export async function restoreRawPrerequisites(page, raw) {
  await page.evaluate(
    async ({ namespace, key, value }) => {
      await game.settings.set(namespace, key, value);
      game.fabricate.getCharacterLibrariesStore().load();
    },
    { ...CHARACTER_LIBRARIES_SETTING, value: raw.value }
  );
}

/**
 * The run as the GM holds it: its revision, step 1's `startedWith` and log length, its last entry's
 * `paid` and `adjustments`, the prerequisite ids its terms hold, and the whole run flag as JSON.
 */
export async function readPrerequisiteRun(page, { crafterId, runId }) {
  return await page.evaluate(
    ({ crafterId, runId }) => {
      const manager = game.fabricate.getCraftingRunManager();
      manager.invalidateCache?.(crafterId);
      const run = manager.getActiveRun(game.actors.get(crafterId), runId);
      const iterative = run?.steps?.[0]?.iterative;
      const last = iterative?.log?.at(-1) ?? null;
      return {
        found: Boolean(iterative),
        runRevision: run?.runRevision ?? null,
        startedWith: iterative?.startedWith ?? [],
        log: iterative?.log?.length ?? 0,
        paid: last?.paid ?? null,
        adjustments: last?.adjustments ?? null,
        termIds: (run?.termsSnapshot?.iterative?.prerequisites ?? []).map((entry) => entry.id),
        flag: JSON.stringify(run ?? null),
      };
    },
    { crafterId, runId }
  );
}

/** A start of `recipeId` on the GM, answering its reason and the crafter's active runs of it. */
export async function startRefused(page, { crafterId, recipeId }) {
  return await withinTime(
    page.evaluate(
      async ({ crafterId, recipeId }) => {
        const crafter = game.actors.get(crafterId);
        const recipe = game.fabricate.getRecipeManager().getRecipe(recipeId);
        const runsOf = () =>
          (game.fabricate.getCraftingRunManager().getActiveRuns(crafter) ?? []).filter(
            (run) => run.recipeId === recipeId
          ).length;
        const before = runsOf();
        const result = await game.fabricate.craft(crafter, recipe, {
          interactive: false,
          componentSourceActors: [crafter],
        });
        return {
          success: result?.success ?? null,
          reason: result?.reason ?? null,
          before,
          after: runsOf(),
        };
      },
      { crafterId, recipeId }
    ),
    60_000,
    'the required start never answered'
  );
}

/** The world time, read only to measure what the probe moved it by. */
export async function readWorldTime(page) {
  return await page.evaluate(() => game.time.worldTime);
}

function fail(what, facts) {
  throw new Error(`${what} read ${JSON.stringify(facts)}`);
}

/** The fresh start: heat started at `RULE_HEAT`, from the ingot's one unit, and the terms hold the prerequisite. */
export function judgeStartedWith(run, { ingotId, prerequisiteId }) {
  const heat = run?.startedWith?.find((row) => row.counterId === 'heat');
  const [part] = heat?.contributions ?? [];
  const ok =
    run?.found === true &&
    heat?.value === RULE_HEAT &&
    heat.contributions.length === 1 &&
    part.componentId === ingotId &&
    part.units === 1 &&
    part.delta === RULE_HEAT &&
    run.termIds.includes(prerequisiteId);
  if (!ok) fail('the fresh start', run);
}

/**
 * The gated take: refused `prerequisite-unmet` with no message the take posted, and the run's
 * revision, log and flag as they were.
 */
export function judgeGatedRefusal(reply, before, after) {
  const ok =
    reply?.success === false &&
    reply.reason === 'prerequisite-unmet' &&
    reply.posted === 0 &&
    after?.runRevision === before?.runRevision &&
    after.log === before.log &&
    after.flag === before.flag;
  if (!ok) fail('the gated take', { reply, before, after });
}

/** The ungated take: committed, paying 1 fuel of its 2, Bellows named on its cost. */
export function judgeHalvedCost(reply, run) {
  const ok =
    reply?.success === true &&
    JSON.stringify(run?.paid) === JSON.stringify([{ counterId: 'fuel', delta: -1 }]) &&
    JSON.stringify(run.adjustments) ===
      JSON.stringify([{ kind: 'cost', entryId: 'burn', adjustmentIds: ['bellows'] }]);
  if (!ok) fail('the adjusted take', { reply, run });
}

/** The required start: refused `recipe-prerequisite-unmet`, with no run of the recipe before or after. */
export function judgeRecipeRefusal(refused) {
  const ok =
    refused?.success === false &&
    refused.reason === 'recipe-prerequisite-unmet' &&
    refused.before === 0 &&
    refused.after === 0;
  if (!ok) fail('the required start', refused);
}

/** The page operations the probe makes, a seam for its unit test. */
export const PREREQUISITE_PAGE_OPS = Object.freeze({
  seedForge: seedPrerequisiteForge,
  captureRaw: captureRawPrerequisites,
  seedPrerequisite,
  restoreRaw: restoreRawPrerequisites,
  start: startIterativeCraft,
  readRun: readPrerequisiteRun,
  startRefused,
  worldTime: readWorldTime,
  runSeen: awaitRunSeen,
});

/** The fresh start, the gated and adjusted takes, then the required start; answers nothing. */
async function walkPrerequisites({ ctx, player, takeFrom, forge, ops, timeoutMs }) {
  const { crafterId } = ctx.shared.cleanup;
  const { runId } = await ops.start(ctx.page, { crafterId, recipeId: forge.freshRecipeId });
  const begun = await ops.readRun(ctx.page, { crafterId, runId });
  judgeStartedWith(begun, {
    ingotId: forge.ingotId,
    prerequisiteId: ITERATIVE_SMOKE_E6_PREREQUISITE.id,
  });
  if (!(await ops.runSeen(player.clientPage, { crafterId, runId }, timeoutMs))) {
    throw new Error(`the player never read run ${runId}`);
  }
  const take = async (actionId) =>
    await withinTime(
      takeFrom(player.clientPage, { crafterId, runId, actionId }),
      60_000,
      `the ${actionId} take never answered`
    );
  const gated = await take(PREREQUISITE_TAKES.gated);
  judgeGatedRefusal(gated, begun, await ops.readRun(ctx.page, { crafterId, runId }));
  const adjusted = await take(PREREQUISITE_TAKES.adjusted);
  judgeHalvedCost(adjusted, await ops.readRun(ctx.page, { crafterId, runId }));
  judgeRecipeRefusal(
    await ops.startRefused(ctx.page, { crafterId, recipeId: forge.requiredRecipeId })
  );
}

/**
 * The probe: captures the raw setting, seeds the prerequisite (before the forge, so the required
 * recipe enables against a library that holds it), seeds its forge, walks, and always writes the
 * captured setting back. World time is read only relatively: the walk never moves it backwards.
 * A restore that throws never masks the walk's own error.
 */
export async function provePrerequisites(
  ctx,
  player,
  takeFrom,
  { ops = PREREQUISITE_PAGE_OPS, timeoutMs = 10_000 } = {}
) {
  const started = Date.now();
  const { cleanup } = ctx.shared;
  const raw = await ops.captureRaw(ctx.page);
  let walkError = null;
  try {
    await ops.seedPrerequisite(ctx.page);
    const forge = await ops.seedForge(ctx.page, cleanup);
    const from = await ops.worldTime(ctx.page);
    await walkPrerequisites({ ctx, player, takeFrom, forge, ops, timeoutMs });
    const moved = (await ops.worldTime(ctx.page)) - from;
    if (moved < 0) throw new Error(`the walk moved world time back by ${-moved}`);
  } catch (error) {
    walkError = error;
  }
  let restoreError = null;
  try {
    await ops.restoreRaw(ctx.page, raw);
  } catch (error) {
    restoreError = error;
  }
  if (walkError && restoreError) {
    process.stdout.write(`  Prerequisites restore failed after the walk failed: ${restoreError}\n`);
  }
  if (walkError || restoreError) throw walkError || restoreError;
  const wallMs = Date.now() - started;
  process.stdout.write(`  Iterative prerequisites probe: ${wallMs} ms\n`);
  return { wallMs };
}
