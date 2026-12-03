/**
 * Phase E's circumstance probe (issue 3090), on a forge of its own: a run started in Steady (+3)
 * takes a checked Crafting Session from the player's client, which posts `+ 3[Circumstance]` in its
 * roll, answers the circumstance it was worked in, advances the run to Hot on the constant roll of
 * 75, and reaches the GM as one run write; a free take then leaves Hot. Its system, ingot and
 * recipe join the walk's cleanup, so nothing needs restoring.
 */

import {
  ITERATIVE_SMOKE_CIRCUMSTANCE_LIBRARY,
  ITERATIVE_SMOKE_CIRCUMSTANCE_RECIPE,
  ROUTED_D20_CHECK,
} from '../fixtures/iterativeLibrary.mjs';
import { withinTime } from '../pageOps/chatCardCrafts.mjs';

import { awaitRunSeen } from './phase-e-iterative-difficulty.mjs';
import { startIterativeCraft } from './phase-e-iterative-supply-rest.mjs';

export const CIRCUMSTANCE_FORGE = Object.freeze({
  name: 'Smoke Circumstance Forge',
  ingotName: 'Smoke Circumstance Ingot',
  recipeName: 'Smoke circumstance blade',
});
/** The checked and the free action the probe takes, in order. */
export const CIRCUMSTANCE_TAKES = Object.freeze({ checked: 'strike', free: 'pause' });
/** What the checked take answers as `iterative.attempt.circumstance`. */
export const EXPECTED_CIRCUMSTANCE = Object.freeze({
  id: 'steady',
  checkBonus: 3,
  rolls: [{ kind: 'roll', total: 75 }],
  nextId: 'hot',
});
export const CIRCUMSTANCE_TERM = '+ 3[Circumstance]';
const NEXT_ID = EXPECTED_CIRCUMSTANCE.nextId;
/** The page global the GM's `updateActor` counter lives on while armed. */
const PROBE_KEY = '__fabricateCircumstanceWrites';

/**
 * The probe's system with `ITERATIVE_SMOKE_CIRCUMSTANCE_LIBRARY`, its ingot, a recipe consuming
 * one ingot that its takes never end, and one ingot on the crafter, each created on its own.
 */
export async function seedCircumstanceForge(page, crafterId) {
  return await page.evaluate(
    async ({ crafterId, forge, library, recipeBlock, routed }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const types = [...(game.documentTypes?.Item ?? [])];
      const type = types.includes('loot') ? 'loot' : types[0] || 'loot';
      const img = 'icons/commodities/metal/ingot-iron.webp';
      const [ingot] = await Item.createDocuments([{ name: forge.ingotName, type, img }]);
      const system = await csm.createSystem({ name: forge.name, description: 'Circumstances.' });
      const ingotId = (await csm.addItemFromUuid(system.id, ingot.uuid)).item.id;
      const created = await csm.getSystem(system.id);
      await csm.updateSystem(system.id, {
        resolutionMode: 'iterative',
        visibilityMode: 'global',
        features: { ...created.features, chatOutput: true, multiStepRecipes: false },
        craftingCheck: { ...created.craftingCheck, routed },
        iterative: library,
      });
      const ingots = [{ quantity: 1, match: { type: 'component', componentId: ingotId } }];
      const recipe = await game.fabricate.getRecipeManager().createRecipe({
        name: forge.recipeName,
        description: 'A blade worked through the circumstances.',
        craftingSystemId: system.id,
        img,
        ingredientSets: [{ ingredientGroups: [{ name: 'Ingot', options: ingots }] }],
        resultGroups: [
          {
            name: 'Blade',
            producedWhen: [{ end: 'success', rules: [] }],
            results: [{ componentId: ingotId, quantity: 1 }],
          },
        ],
        iterative: recipeBlock,
      });
      const flags = { core: { sourceId: ingot.uuid } };
      await game.actors
        .get(crafterId)
        .createEmbeddedDocuments('Item', [{ name: ingot.name, type, img, flags }]);
      return { systemId: system.id, recipeId: recipe.id, itemIds: [ingot.id] };
    },
    {
      crafterId,
      forge: CIRCUMSTANCE_FORGE,
      library: ITERATIVE_SMOKE_CIRCUMSTANCE_LIBRARY,
      recipeBlock: ITERATIVE_SMOKE_CIRCUMSTANCE_RECIPE,
      routed: ROUTED_D20_CHECK,
    }
  );
}

/** Adds the forge's ids to the walk's cleanup lists. */
export function cleanUpForge(cleanup, forge) {
  cleanup.executionSystemIds = [...(cleanup.executionSystemIds || []), forge.systemId];
  cleanup.executionItemIds = [...(cleanup.executionItemIds || []), ...forge.itemIds];
  cleanup.recipeIds = [...(cleanup.recipeIds || []), forge.recipeId];
}

/** The actor flag path every crafting run is written under. */
export const RUNS_PATH = 'flags.fabricate.fabricate.craftingRuns';

/**
 * Arms a GM `Hooks.on('updateActor')` counter for the crafter's run writes: diffs touching
 * `RUNS_PATH`, its V13 `-=`/`==` spellings read alike; any other update to the crafter is left out.
 */
export async function armActorWrites(page, crafterId) {
  await page.evaluate(
    ({ crafterId, key, runsPath }) => {
      const flatten = (value, prefix = '') =>
        Object.entries(value ?? {}).flatMap(([name, child]) =>
          child &&
          Object.getPrototypeOf(child) === Object.prototype &&
          Object.keys(child).length > 0
            ? flatten(child, `${prefix}${name}.`)
            : [[prefix + name]]
        );
      const clean = (path) =>
        path
          .split('.')
          .map((segment) => segment.replace(/^(==|-=)/, ''))
          .join('.');
      const touchesRuns = (diff) =>
        flatten(diff)
          .map(([path]) => clean(path))
          .some((path) => path === runsPath || path.startsWith(`${runsPath}.`));
      const probe = { count: 0, hookId: null };
      probe.hookId = Hooks.on('updateActor', (actor, diff) => {
        if (actor?.id === crafterId && touchesRuns(diff)) probe.count += 1;
      });
      globalThis[key] = probe;
    },
    { crafterId, key: PROBE_KEY, runsPath: RUNS_PATH }
  );
}

/** Waits `settleMs` for a late write, then disarms the counter; answers the writes it counted. */
export async function disarmActorWrites(page, settleMs) {
  return await page.evaluate(
    async ({ key, settleMs }) => {
      const probe = globalThis[key];
      if (!probe) return null;
      await new Promise((resolve) => setTimeout(resolve, settleMs));
      Hooks.off('updateActor', probe.hookId);
      delete globalThis[key];
      return probe.count;
    },
    { key: PROBE_KEY, settleMs }
  );
}

/** Polls up to `timeoutMs` until `page` reads `log` entries on the run; answers its circumstance. */
export async function awaitRunLog(page, { crafterId, runId, log, timeoutMs, intervalMs }) {
  return await page.evaluate(
    async ({ crafterId, runId, log, timeoutMs, intervalMs }) => {
      const manager = game.fabricate.getCraftingRunManager();
      const read = () => {
        manager.invalidateCache?.(crafterId);
        const step = manager.getActiveRun(game.actors.get(crafterId), runId)?.steps?.[0];
        const iterative = step?.iterative;
        return {
          found: Boolean(iterative),
          log: iterative?.log?.length ?? 0,
          circumstanceId: iterative?.circumstanceId ?? null,
        };
      };
      const deadline = Date.now() + timeoutMs;
      let run = read();
      while (run.log < log && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
        run = read();
      }
      return run;
    },
    { crafterId, runId, log, timeoutMs, intervalMs }
  );
}

/** `value` as JSON with its object keys sorted, so two readings compare whatever their order. */
function canonical(value) {
  return JSON.stringify(value, (_key, entry) =>
    entry && typeof entry === 'object' && !Array.isArray(entry)
      ? Object.fromEntries(Object.entries(entry).sort(([a], [b]) => a.localeCompare(b)))
      : entry
  );
}

function fail(what, facts) {
  throw new Error(`${what} read ${JSON.stringify(facts)}`);
}

/**
 * The checked take: committed and checked, one message posted and that by the player, answering
 * `EXPECTED_CIRCUMSTANCE`, its formula carrying `CIRCUMSTANCE_TERM`, one GM run write, and the run
 * left in Hot after one entry.
 */
export function judgeCheckedTake(reply, { writes, run }) {
  const ok =
    reply?.success === true &&
    reply.checked === true &&
    reply.posted === 1 &&
    reply.lastByMe === true &&
    canonical(reply.circumstance) === canonical(EXPECTED_CIRCUMSTANCE) &&
    String(reply.formula ?? '').includes(CIRCUMSTANCE_TERM) &&
    writes === 1 &&
    run?.found === true &&
    run.log === 1 &&
    run.circumstanceId === NEXT_ID;
  if (!ok) fail('the checked take', { reply, writes, run });
}

/** The free take: committed, and the run still in Hot after its second entry. */
export function judgeFreeTake(reply, run) {
  const ok =
    reply?.success === true &&
    run?.found === true &&
    run.log === 2 &&
    run.circumstanceId === NEXT_ID;
  if (!ok) fail('the free take', { reply, run });
}

/**
 * The circumstance probe: seeds its forge, starts on the GM, takes the checked session from the
 * player with the GM's `updateActor` counter armed around it, then the free action. `takeFrom` is
 * the walk's one take, answering `{ check, formula, circumstance, ... }`.
 */
export async function proveCircumstances(
  ctx,
  player,
  takeFrom,
  { settleMs = 1000, timeoutMs = 10_000, intervalMs = 100 } = {}
) {
  const started = Date.now();
  const { cleanup } = ctx.shared;
  const { crafterId } = cleanup;
  const forge = await seedCircumstanceForge(ctx.page, crafterId);
  cleanUpForge(cleanup, forge);
  const { runId } = await startIterativeCraft(ctx.page, { crafterId, recipeId: forge.recipeId });
  if (!(await awaitRunSeen(player.clientPage, { crafterId, runId }, timeoutMs))) {
    throw new Error(`the player never read run ${runId}`);
  }
  const take = async (actionId) =>
    await withinTime(
      takeFrom(player.clientPage, { crafterId, runId, actionId }),
      60_000,
      `the ${actionId} take never answered`
    );
  const runAt = (log) => awaitRunLog(ctx.page, { crafterId, runId, log, timeoutMs, intervalMs });
  await armActorWrites(ctx.page, crafterId);
  let checked;
  let run;
  let writes;
  try {
    checked = await take(CIRCUMSTANCE_TAKES.checked);
    run = await runAt(1);
  } finally {
    writes = await disarmActorWrites(ctx.page, settleMs);
  }
  judgeCheckedTake(checked, { writes, run });
  judgeFreeTake(await take(CIRCUMSTANCE_TAKES.free), await runAt(2));
  const wallMs = Date.now() - started;
  process.stdout.write(`  Iterative circumstance probe: ${wallMs} ms\n`);
  return { wallMs };
}
