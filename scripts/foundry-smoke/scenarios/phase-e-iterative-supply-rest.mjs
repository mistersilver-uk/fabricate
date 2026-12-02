/**
 * Phase E's Session Supply and Post-goal Rest probes on the Iterative Attempts forge (issue 3081),
 * taken from the player's client: a GM-granted session spent in the attempt's own actor write,
 * an empty supply refused with nothing written, a free action taken at zero and a GM top-up seen
 * live; then a one-step recipe whose goal rests an hour, settled by the GM's world-time advance
 * into one result Item and one card. World time is read relatively, never pinned.
 */

import { ITERATIVE_SMOKE_RECIPE } from '../fixtures/iterativeLibrary.mjs';
import { withinTime } from '../pageOps/chatCardCrafts.mjs';

const SUPPLY_POLICY = Object.freeze({ mode: 'gm', start: 1 });
const FLAG_PATHS = Object.freeze({
  supplyPath: 'flags.fabricate.fabricate.sessionSupply',
  runsPath: 'flags.fabricate.fabricate.craftingRuns',
});
const REST = Object.freeze({
  ingotName: 'Smoke Iterative Rest Ingot',
  barName: 'Smoke Iterative Cooled Bar',
  recipeName: 'Smoke iterative cooling',
  seconds: 3600,
});
/** One stoke meets the goal, which then rests an hour as "Cooling". */
const REST_RECIPE_BLOCK = Object.freeze({
  ...ITERATIVE_SMOKE_RECIPE,
  step: {
    ...ITERATIVE_SMOKE_RECIPE.step,
    success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 1 }],
    rest: {
      time: { years: 0, months: 0, days: 0, hours: 1, minutes: 0 },
      label: 'Cooling',
      description: '',
    },
  },
});

/** Starts `recipeId` for the crafter on the GM page, answering `{ runId }` or throwing. */
export async function startIterativeCraft(page, { crafterId, recipeId }) {
  const started = await withinTime(
    page.evaluate(
      async ({ crafterId, recipeId }) => {
        const crafter = game.actors.get(crafterId);
        const recipe = game.fabricate.getRecipeManager().getRecipe(recipeId);
        const result = await game.fabricate.craft(crafter, recipe, {
          interactive: false,
          componentSourceActors: [crafter],
        });
        return {
          success: result?.success ?? null,
          runId: result?.runId ?? null,
          message: result?.message ?? null,
        };
      },
      { crafterId, recipeId }
    ),
    60_000,
    'the iterative start never answered'
  );
  if (started.success !== true || !started.runId) {
    throw new Error(`the start failed: ${started.message}`);
  }
  return { runId: started.runId };
}

/** Writes the system's `iterative` with `policy` as its supply, or none; answers the prior one. */
async function swapSupplyPolicy(page, systemId, policy) {
  return await page.evaluate(
    async ({ systemId, policy }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const prior = foundry.utils.deepClone((await csm.getSystem(systemId)).iterative);
      await csm.updateSystem(systemId, { iterative: { ...prior, sessionSupply: policy } });
      return prior;
    },
    { systemId, policy }
  );
}

async function restoreIterative(page, systemId, prior) {
  await page.evaluate(
    async ({ systemId, prior }) => {
      await game.fabricate.getCraftingSystemManager().updateSystem(systemId, { iterative: prior });
    },
    { systemId, prior }
  );
}

/**
 * The crafter's effective count under a `gm` policy as `page` reads its flag; with `until`, polls
 * up to `timeoutMs` for that count. The page cannot import, so `read` mirrors `supplyEntryOf` and
 * `readSupplyEntry` in src/systems/iterative/sessionSupply.js (a drift test pins the two).
 */
export async function readSupply(
  page,
  { crafterId, systemId, start },
  { until = null, timeoutMs = 0 } = {}
) {
  return await page.evaluate(
    async ({ crafterId, systemId, start, until, timeoutMs }) => {
      const isPlain = (value) =>
        value != null && typeof value === 'object' && !Array.isArray(value);
      const read = () => {
        const flag = game.actors.get(crafterId)?.getFlag('fabricate', 'fabricate.sessionSupply');
        if (flag != null && !isPlain(flag)) return { available: 0 };
        if (!isPlain(flag) || !Object.hasOwn(flag, systemId)) return { available: start };
        const entry = flag[systemId];
        if (entry === undefined) return { available: start };
        const { available } = isPlain(entry) ? entry : {};
        return { available: Number.isSafeInteger(available) && available >= 0 ? available : 0 };
      };
      const deadline = Date.now() + timeoutMs;
      let state = read();
      if (until !== null) {
        while (state.available !== until && Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, 100));
          state = read();
        }
      }
      return state;
    },
    { crafterId, systemId, start, until, timeoutMs }
  );
}

/** Polls the player's copy for `available` and throws unless it arrives, with no reload. */
async function awaitPlayerSupply(page, ids, available) {
  const seen = await withinTime(
    readSupply(page, ids, { until: available, timeoutMs: 15_000 }),
    20_000,
    `the player never read ${available} sessions`
  );
  if (seen.available !== available) {
    throw new Error(`the player reads ${seen.available} sessions, not ${available}`);
  }
}

/** The GM's `adjustCraftingSessions` of one row, answering its success and new count. */
async function adjustSessions(page, { crafterId, systemId }, delta) {
  return await page.evaluate(
    async ({ crafterId, systemId, delta }) => {
      const reply = await game.fabricate.adjustCraftingSessions({
        systemId,
        adjustments: [{ actorId: crafterId, delta }],
      });
      const [row] = reply?.results ?? [];
      return {
        success: reply?.success ?? null,
        reason: reply?.reason ?? row?.reason ?? null,
        available: row?.available ?? null,
      };
    },
    { crafterId, systemId, delta }
  );
}

/** One `takeCraftingAction` from `page` at the revision it reads, answering the reply's facts. */
async function take(page, { crafterId, runId }, actionId) {
  return await withinTime(
    page.evaluate(
      async ({ crafterId, runId, actionId }) => {
        const reply = await game.fabricate.takeCraftingAction({
          actorId: crafterId,
          runId,
          actionId,
          interactive: false,
        });
        return {
          success: reply?.success ?? null,
          reason: reply?.reason ?? null,
          message: reply?.message ?? null,
        };
      },
      { crafterId, runId, actionId }
    ),
    60_000,
    `the ${actionId} attempt never answered`
  );
}

/**
 * Records, on `page`, what each of the crafter's `updateActor` diffs touches: the supply, the
 * runs, and the new `available` for `systemId`. Plain and V13 `-=`/`==` spellings read alike.
 */
export async function installSpendProbe(page, { crafterId, systemId, supplyPath, runsPath }) {
  await page.evaluate(
    ({ crafterId, systemId, supplyPath, runsPath }) => {
      const flatten = (value, prefix = '') =>
        Object.entries(value ?? {}).flatMap(([key, child]) =>
          child && Object.getPrototypeOf(child) === Object.prototype
            ? flatten(child, `${prefix}${key}.`)
            : [[prefix + key, child]]
        );
      const clean = (path) =>
        path
          .split('.')
          .map((segment) => segment.replace(/^(==|-=)/, ''))
          .join('.');
      const summarize = (diff) => {
        const entries = flatten(diff).map(([path, value]) => [clean(path), value]);
        const under = (root) =>
          entries.some(([path]) => path === root || path.startsWith(`${root}.`));
        const available = entries.find(
          ([path]) => path === `${supplyPath}.${systemId}.available`
        )?.[1];
        return {
          supply: under(supplyPath),
          runs: under(runsPath),
          available: Number.isFinite(available) ? available : null,
        };
      };
      const probe = { diffs: [] };
      probe.hookId = Hooks.on('updateActor', (actor, diff) => {
        if (actor?.id === crafterId) probe.diffs.push(summarize(diff));
      });
      Reflect.set(globalThis, '__fabricateSpendProbe', probe);
    },
    { crafterId, systemId, supplyPath, runsPath }
  );
}

/**
 * Waits up to `timeoutMs` for a supply diff, then a `quietMs` window so a late duplicate spend is
 * caught too; removes the probe and answers every diff.
 */
export async function readSpendProbe(page, { timeoutMs = 10_000, quietMs = 400 } = {}) {
  return await page.evaluate(
    async ({ timeoutMs, quietMs }) => {
      const probe = globalThis.__fabricateSpendProbe;
      if (!probe) return [];
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const spent = () => probe.diffs.some((diff) => diff.supply);
      const deadline = Date.now() + timeoutMs;
      while (!spent() && Date.now() < deadline) await sleep(100);
      if (spent()) await sleep(quietMs);
      Hooks.off('updateActor', probe.hookId);
      Reflect.deleteProperty(globalThis, '__fabricateSpendProbe');
      return probe.diffs;
    },
    { timeoutMs, quietMs }
  );
}

/** Exactly one diff spends, and it is the run write itself, leaving `before − 1`. */
export function judgeSessionSpend(diffs, before) {
  const spends = diffs.filter((diff) => diff.supply);
  const [spend] = spends;
  if (spends.length !== 1 || !spend.runs || spend.available !== before - 1) {
    throw new Error(`the spend from ${before} was written as ${JSON.stringify(diffs)}`);
  }
}

/** The run's revision and log length and the crafter's supply entry, as the GM reads them. */
async function readSpendState(page, { crafterId, runId, systemId }) {
  return await page.evaluate(
    ({ crafterId, runId, systemId }) => {
      const crafter = game.actors.get(crafterId);
      const manager = game.fabricate.getCraftingRunManager();
      manager.invalidateCache?.(crafterId);
      const run = manager.getActiveRun(crafter, runId);
      const flag = crafter.getFlag('fabricate', 'fabricate.sessionSupply');
      return JSON.stringify({
        runRevision: run?.runRevision ?? null,
        log: run?.steps?.[0]?.iterative?.log?.length ?? 0,
        entry: flag?.[systemId] ?? null,
      });
    },
    { crafterId, runId, systemId }
  );
}

async function messageIds(page) {
  return await page.evaluate(() => game.messages.contents.map((message) => message.id));
}

/** Messages posted since the `since` ids as the crafter, whose content names `recipeName` if given. */
export async function countCrafterMessages(page, { since, crafterId, recipeName = null }) {
  return await page.evaluate(
    ({ since, crafterId, recipeName }) => {
      const seen = new Set(since);
      return game.messages.contents.filter(
        (message) =>
          !seen.has(message.id) &&
          message.speaker?.actor === crafterId &&
          (recipeName === null || String(message.content ?? '').includes(recipeName))
      ).length;
    },
    { since, crafterId, recipeName }
  );
}

/** Brings the crafter to exactly one session, since reruns reuse the world. */
async function normaliseSupply(ctx, player, ids) {
  const { available } = await readSupply(ctx.page, ids);
  if (available !== 1) {
    const adjusted = await adjustSessions(ctx.page, ids, 1 - available);
    if (adjusted.available !== 1)
      throw new Error(`normalising answered ${JSON.stringify(adjusted)}`);
  }
  await awaitPlayerSupply(player.clientPage, ids, 1);
  return 1;
}

/** One session spent by a Crafting Session, in the same `updateActor` diff as the run write. */
async function proveSpend(player, ids, before) {
  await installSpendProbe(player.clientPage, { ...ids, ...FLAG_PATHS });
  let reply;
  let diffs;
  try {
    reply = await take(player.clientPage, ids, 'stoke');
  } finally {
    diffs = await readSpendProbe(player.clientPage);
  }
  if (reply.success !== true) throw new Error(`the spend was refused: ${reply.reason}`);
  judgeSessionSpend(diffs, before);
}

/** At zero, a Crafting Session is refused `session-supply-empty`, writing and posting nothing. */
async function proveEmptyRefused(ctx, player, ids) {
  const before = await readSpendState(ctx.page, ids);
  const since = await messageIds(ctx.page);
  const reply = await take(player.clientPage, ids, 'stoke');
  const after = await readSpendState(ctx.page, ids);
  const posted = await countCrafterMessages(ctx.page, { since, crafterId: ids.crafterId });
  if (reply.success !== false || reply.reason !== 'session-supply-empty' || posted !== 0) {
    throw new Error(`the empty take was answered ${JSON.stringify({ reply, posted })}`);
  }
  if (after !== before) throw new Error(`the empty take wrote ${before} -> ${after}`);
}

/** The free `steady` is taken at zero and leaves the count there. */
async function proveFreeAction(ctx, player, ids) {
  const reply = await take(player.clientPage, ids, 'steady');
  const { available } = await readSupply(ctx.page, ids);
  if (reply.success !== true || available !== 0) {
    throw new Error(`steady was answered ${JSON.stringify(reply)}, leaving ${available}`);
  }
}

/** The GM grants two, and the player's page reads them live. */
async function proveGranted(ctx, player, ids) {
  const granted = await adjustSessions(ctx.page, ids, 2);
  if (granted.success !== true || granted.available !== 2) {
    throw new Error(`the grant was answered ${JSON.stringify(granted)}`);
  }
  await awaitPlayerSupply(player.clientPage, ids, 2);
}

/**
 * Runs `body`, then `restore` whatever happened; a failing restore never hides the body's failure,
 * since both surface in one AggregateError.
 */
export async function withRestore(body, restore) {
  let failure = null;
  try {
    await body();
  } catch (error) {
    failure = error;
  }
  try {
    await restore();
  } catch (restoreError) {
    if (!failure) throw restoreError;
    throw new AggregateError(
      [failure, restoreError],
      `${failure.message}; and the restore failed`,
      {
        cause: restoreError,
      }
    );
  }
  if (failure) throw failure;
}

/**
 * The supply probe under a live `{ mode: 'gm', start: 1 }` policy, restored before it returns:
 * spend, refusal at zero, the free action, then a GM grant.
 */
export async function proveSessionSupply(ctx, player, staged, forge) {
  const started = Date.now();
  const ids = {
    ...staged,
    crafterId: ctx.shared.cleanup.crafterId,
    systemId: forge.systemId,
    start: SUPPLY_POLICY.start,
  };
  const prior = await swapSupplyPolicy(ctx.page, forge.systemId, SUPPLY_POLICY);
  await withRestore(
    async () => {
      const before = await normaliseSupply(ctx, player, ids);
      await proveSpend(player, ids, before);
      await proveEmptyRefused(ctx, player, ids);
      await proveFreeAction(ctx, player, ids);
      await proveGranted(ctx, player, ids);
    },
    () => restoreIterative(ctx.page, forge.systemId, prior)
  );
  const wallMs = Date.now() - started;
  process.stdout.write(`  Iterative supply probe: ${wallMs} ms\n`);
  return { wallMs };
}

/** The rest recipe, its own ingot and result component, and one ingot on the crafter. */
async function seedRest(page, { crafterId, systemId }) {
  return await page.evaluate(
    async ({ crafterId, systemId, rest, recipeBlock }) => {
      const csm = game.fabricate.getCraftingSystemManager();
      const types = [...(game.documentTypes?.Item ?? [])];
      const type = types.includes('loot') ? 'loot' : types[0] || 'loot';
      const img = 'icons/commodities/metal/ingot-iron.webp';
      const create = async (name) => (await Item.createDocuments([{ name, type, img }]))[0];
      const ingot = await create(rest.ingotName);
      const bar = await create(rest.barName);
      const ingotId = (await csm.addItemFromUuid(systemId, ingot.uuid)).item.id;
      const barComponentId = (await csm.addItemFromUuid(systemId, bar.uuid)).item.id;
      const recipe = await game.fabricate.getRecipeManager().createRecipe({
        name: rest.recipeName,
        description: 'One stoke, then an hour cooling.',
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
      return { recipeId: recipe.id, itemIds: [ingot.id, bar.id], barComponentId };
    },
    { crafterId, systemId, rest: REST, recipeBlock: REST_RECIPE_BLOCK }
  );
}

/** Once `page` reads the run, one `stoke` meets the goal; answers its rest and the world time. */
async function takeRestingGoal(page, { crafterId, runId }) {
  return await page.evaluate(
    async ({ crafterId, runId }) => {
      const manager = game.fabricate.getCraftingRunManager();
      const crafter = game.actors.get(crafterId);
      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline) {
        manager.invalidateCache?.(crafterId);
        if (manager.getActiveRun(crafter, runId)) break;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      const worldTime = game.time.worldTime;
      const reply = await game.fabricate.takeCraftingAction({
        actorId: crafterId,
        runId,
        actionId: 'stoke',
        interactive: false,
      });
      return {
        success: reply?.success ?? null,
        reason: reply?.reason ?? null,
        readyAt: reply?.iterative?.rest?.readyAt ?? null,
        worldTime,
      };
    },
    { crafterId, runId }
  );
}

/**
 * The rest run as `page` reads it: active or archived, its step's status, the crafter's result
 * Items by their `fabricate.roles` identity, and the crafter's cards naming the recipe since the
 * `since` ids. With `settleMs`, polls until the run is archived with a card, then rereads after
 * `rereadMs` so a late second card is counted.
 */
export async function readRestState(page, ids, { since = [], settleMs = 0, rereadMs = 1500 } = {}) {
  return await page.evaluate(
    async ({
      crafterId,
      runId,
      systemId,
      barComponentId,
      recipeName,
      since,
      settleMs,
      rereadMs,
    }) => {
      const crafter = game.actors.get(crafterId);
      const seen = new Set(since);
      const read = () => {
        const runs = crafter.getFlag('fabricate', 'fabricate.craftingRuns') ?? {};
        const active = runs.active?.[runId] ?? null;
        const archived = (runs.history ?? []).find((run) => run?.id === runId) ?? null;
        return {
          active: Boolean(active),
          stepStatus: active?.steps?.[0]?.status ?? null,
          archivedStatus: archived?.status ?? null,
          bars: crafter.items.filter(
            (item) =>
              item.getFlag?.('fabricate', 'fabricate.roles')?.[systemId]?.componentId ===
              barComponentId
          ).length,
          messages: game.messages.contents.filter(
            (message) =>
              !seen.has(message.id) &&
              message.speaker?.actor === crafterId &&
              String(message.content ?? '').includes(recipeName)
          ).length,
        };
      };
      const settled = (state) => state.archivedStatus !== null && state.messages > 0;
      const deadline = Date.now() + settleMs;
      let state = read();
      if (settleMs > 0) {
        while (!settled(state) && Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, 200));
          state = read();
        }
        if (settled(state)) {
          await new Promise((resolve) => setTimeout(resolve, rereadMs));
          state = read();
        }
      }
      return state;
    },
    { ...ids, since, settleMs, rereadMs }
  );
}

/** Resting: still active and in progress, with no result Item and no card since before the goal. */
export function judgeResting(state) {
  return (
    state.active && state.stepStatus === 'inProgress' && state.bars === 0 && state.messages === 0
  );
}

/** Settled: archived as succeeded, one result Item and exactly one card of its own. */
export function judgeRestSettled(state) {
  const ok =
    !state.active &&
    state.archivedStatus === 'succeeded' &&
    state.bars === 1 &&
    state.messages === 1;
  if (!ok) throw new Error(`the rest settled as ${JSON.stringify(state)}`);
}

/**
 * The rest probe: a goal met by one stoke rests an hour with nothing awarded or posted, and the
 * GM's advance past `readyAt` settles it with its one card, whatever else the same tick settles.
 */
export async function proveRest(ctx, player, forge) {
  const started = Date.now();
  const { cleanup } = ctx.shared;
  const { crafterId } = cleanup;
  const seeded = await seedRest(ctx.page, { crafterId, systemId: forge.systemId });
  cleanup.executionItemIds = [...(cleanup.executionItemIds || []), ...seeded.itemIds];
  cleanup.recipeIds = [...(cleanup.recipeIds || []), seeded.recipeId];
  const { runId } = await startIterativeCraft(ctx.page, { crafterId, recipeId: seeded.recipeId });
  const ids = {
    crafterId,
    runId,
    systemId: forge.systemId,
    barComponentId: seeded.barComponentId,
    recipeName: REST.recipeName,
  };
  const since = await messageIds(ctx.page);
  const taken = await withinTime(
    takeRestingGoal(player.clientPage, ids),
    60_000,
    'the resting goal never answered'
  );
  if (taken.success !== true || taken.readyAt !== taken.worldTime + REST.seconds) {
    throw new Error(`the resting goal was answered ${JSON.stringify(taken)}`);
  }
  const resting = await readRestState(ctx.page, ids, { since });
  if (!judgeResting(resting)) throw new Error(`the resting run reads ${JSON.stringify(resting)}`);
  await ctx.page.evaluate((seconds) => game.time.advance(seconds), REST.seconds);
  judgeRestSettled(
    await withinTime(
      readRestState(ctx.page, ids, { since, settleMs: 60_000 }),
      75_000,
      'the rest never settled'
    )
  );
  const wallMs = Date.now() - started;
  process.stdout.write(`  Iterative rest probe: ${wallMs} ms\n`);
  return { wallMs };
}
