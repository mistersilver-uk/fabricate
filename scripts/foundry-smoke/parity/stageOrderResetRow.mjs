/**
 * GA127: "Use GM's order" and a pending order write, on real Foundry, on the dnd5e player's client.
 *
 * - Gathering: Wildwood stores Progressive with Scrape Ridge Moss spending a total of 20 down two
 *   steps of DC 20, so the step spent first is the only one granted. The player moves the first
 *   step down, presses "Use GM's order", and the steps draw in the GM's order again while the
 *   player's stored setting holds no preference (`[]`). The GM then reverses the steps; on the
 *   player's reopened screen the steps follow the GM's new order, and Gather is granted the step
 *   the GM now puts first.
 * - Crafting: a forge of its own stores Progressive with one recipe spending a total of 20 down two
 *   stages of difficulty 20. The player moves the first stage down and presses Craft at once,
 *   inside the write's debounce, before the order is stored; the craft waits for that write, so it
 *   is the stage the player moved first that the actor receives, its run holds that order, and
 *   the player's setting holds it too.
 *
 * Every in-page function is self-contained: Playwright sends it by its source alone, so it reads
 * nothing from this module. The row captures the systems, the gathering config, the items the
 * attempts add and the player's stored orders, deletes the forge, which it records as soon as it
 * is seeded, and puts the rest back.
 */

import { heldItems, restoreHeldItems } from './d100FailureAwardRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import {
  closeApplication,
  MANAGER,
  openCraftingLibrary,
  openPlayerApp,
  PLAYER_APP,
  PLAYER_SIZE,
} from './nav.mjs';
import { ROW } from './playerModeFactRows.mjs';
import {
  drawnSteps,
  drawsOrder,
  putOrders,
  runOrderFacts,
  stepNames,
  storedOrders,
  storeProgressiveOrderWorld,
} from './progressiveOrderRow.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { newRunId, runIds } from './simpleCurrencySaveRow.mjs';
import { awaitRunSettled } from './upgradeProbes.mjs';

const TASK = 'parity-gather-moss';
const ORDER_SETTING = 'progressiveResultOrder';
const FORGE_RECIPE = 'GA127 Forge a Pair';
const CARD = (id) => `${PLAYER_APP} .gathering-env-card[data-environment-id="${id}"]`;
const STEPS = `${PLAYER_APP} [data-gathering-task-detail] [data-gathering-award-steps]`;
const ATTEMPT = `${PLAYER_APP} [data-gathering-task-detail] [data-gathering-attempt]`;
const PROMPT_SUBMIT = `${PLAYER_APP} [data-roll-prompt] button[type="submit"]`;
const STAGES = `${PLAYER_APP} [data-recipe-mode="progressive"] [data-recipe-section="progressive-stages"]`;

/** In-page (GM): reverse the stored steps of `taskId`'s one result set. */
export async function reverseSteps({ systemId, taskId }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const task = config.systems[systemId].tasks.find((entry) => entry.id === taskId);
  task.resultGroups[0].results = task.resultGroups[0].results.toReversed();
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page (player): whether this client's copy of `taskId` stores its steps as `ids`. */
export function clientStepsAre({ systemId, taskId, ids }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  const task = (slice?.tasks ?? []).find((entry) => entry?.id === taskId);
  const stored = (task?.resultGroups?.[0]?.results ?? []).map((result) => result.id);
  return JSON.stringify(stored) === JSON.stringify(ids);
}

/** In-page (player): whether this user's stored order under `key` is `ids` (`null` for none). */
export function storedOrderIs({ setting, key, ids }) {
  const stored = game.settings.get('fabricate', setting)?.[key] ?? null;
  return JSON.stringify(stored) === JSON.stringify(ids);
}

/**
 * In-page (GM): a Progressive forge of its own whose one recipe spends a total of 20 down two
 * stages of difficulty 20, from one Ore, with three Ore on `actorId`. Answers its ids and the
 * stage ids in authored order.
 */
export async function seedOrderForge({ actorId, recipeName }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const rm = game.fabricate.getRecipeManager();
  const types = [...(game.documentTypes?.Item ?? [])];
  const type = types.includes('loot')
    ? 'loot'
    : types.find((entry) => entry !== 'base') || types[0];
  const names = ['GA127 Ore', 'GA127 Ingot', 'GA127 Blade'];
  // Documents made in one call can come back in any order, so they are put back in this one.
  const made = await Item.createDocuments(
    names.map((name) => ({ name, type, img: 'icons/svg/anvil.svg' }))
  );
  const items = names.map((name) => made.find((item) => item.name === name));
  const system = await csm.createSystem({
    name: 'GA127 Order Forge',
    description: 'A forge whose stages a player may arrange.',
  });
  const ids = [];
  for (const item of items) ids.push((await csm.addItemFromUuid(system.id, item.uuid)).item.id);
  const [oreId, ingotId, bladeId] = ids;
  await csm.updateItem(system.id, ingotId, { difficulty: 20 });
  await csm.updateItem(system.id, bladeId, { difficulty: 20 });
  const now = csm.getSystem(system.id);
  await csm.updateSystem(system.id, {
    resolutionMode: 'progressive',
    visibilityMode: 'global',
    features: { ...now.features, craftingChecks: true },
    craftingCheck: {
      ...now.craftingCheck,
      enabled: true,
      progressive: { rollFormula: '1d1 + 19', awardMode: 'equal' },
    },
  });
  const stages = ['ga127-ingot', 'ga127-blade'];
  const recipe = await rm.createRecipe({
    name: recipeName,
    description: 'Two stages; a total of 20 reaches only the first.',
    craftingSystemId: system.id,
    img: 'icons/svg/anvil.svg',
    ingredientSets: [
      {
        ingredientGroups: [
          {
            name: 'Ore',
            options: [{ quantity: 1, match: { type: 'component', componentId: oreId } }],
          },
        ],
      },
    ],
    resultGroups: [
      {
        name: 'Stages',
        results: [
          { id: stages[0], componentId: ingotId, quantity: 1 },
          { id: stages[1], componentId: bladeId, quantity: 1 },
        ],
      },
    ],
  });
  if (rm.getRecipe(recipe.id)?.enabled !== true) {
    await rm.updateRecipe(recipe.id, { enabled: true }, { notify: false });
  }
  const ore = items[0].toObject();
  delete ore._id;
  delete ore.folder;
  await game.actors.get(actorId).createEmbeddedDocuments('Item', [
    {
      ...ore,
      system: { ...ore.system, quantity: 3 },
      flags: { core: { sourceId: items[0].uuid } },
      _stats: { compendiumSource: items[0].uuid },
    },
  ]);
  return {
    systemId: system.id,
    recipeId: recipe.id,
    itemIds: items.map((item) => item.id),
    names,
    stages,
  };
}

/** In-page (GM): the stage order the actor's newest run of `recipeId` holds, `null` for none. */
export function craftRunOrder({ actorId, recipeId }) {
  const runs = game.fabricate.getCraftingRunManager();
  const actor = game.actors.get(actorId);
  runs.invalidateCache?.(actor.id);
  const all = [...runs.getActiveRuns(actor), ...runs.getRunHistory(actor)];
  const run = all
    .filter((entry) => entry.recipeId === recipeId)
    .toSorted((a, b) => Number(b.startedAt ?? 0) - Number(a.startedAt ?? 0))[0];
  return run?.resultOrder ?? null;
}

/** In-page (GM): how many of each of `names` the actor holds. */
export function heldCounts({ actorId, names }) {
  const actor = game.actors.get(actorId);
  return Object.fromEntries(
    names.map((name) => [
      name,
      actor.items
        .filter((item) => item.name === name)
        .reduce((sum, item) => sum + (Number(item.system?.quantity) || 0), 0),
    ])
  );
}

/** In-page (GM): whether the actor holds any of `names`. */
export function holdsAny({ actorId, names }) {
  return game.actors.get(actorId).items.some((item) => names.includes(item.name));
}

/** In-page (GM): delete the forge, its recipe, its items and every copy the actor holds. */
export async function deleteOrderForge({ actorId, forge }) {
  const actor = game.actors.get(actorId);
  const held = actor.items.filter((item) => forge.names.includes(item.name)).map((item) => item.id);
  if (held.length > 0) await actor.deleteEmbeddedDocuments('Item', held);
  await game.fabricate.getRecipeManager().deleteRecipe(forge.recipeId, { notify: false });
  await game.fabricate.getCraftingSystemManager().deleteSystem(forge.systemId);
  const items = forge.itemIds.filter((id) => game.items.get(id));
  if (items.length > 0) await Item.deleteDocuments(items);
}

/** Open the player's Gathering tab on Scrape Ridge Moss and wait for its steps. */
async function openSteps(c, where) {
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, c.ids.actorId, 'gathering');
  await expectState(c.player, CARD(where.environmentId), 'the place');
  await c.player.locator(CARD(where.environmentId)).first().click();
  await c.player
    .locator(`${ROW(where.taskId)} .gathering-task-summary`)
    .first()
    .click();
  await expectState(c.player, STEPS, "the task's award steps");
}

/** Press Gather and its prompt, and answer the run's facts once it has settled. */
async function gatherOnScreen(c, where) {
  const { actorId } = c.ids;
  const seen = await c.gm.evaluate(runIds, { actorId });
  await c.player.locator(ATTEMPT).first().click();
  const prompt = c.player.locator(PROMPT_SUBMIT).first();
  await prompt.waitFor({ state: 'visible', timeout: 10_000 });
  await prompt.click();
  const handle = await c.gm.waitForFunction(
    newRunId,
    { actorId, taskId: where.taskId, seen },
    { timeout: 30_000 }
  );
  const runId = await handle.jsonValue();
  await c.gm.evaluate(awaitRunSettled, { actorId, runId });
  return c.gm.evaluate(runOrderFacts, { actorId, runId });
}

/** The gathering half: move, reset, the GM re-orders, the player follows and is granted it. */
async function gatheringReset(c, where) {
  const key = `gathering:${where.systemId}:${where.taskId}`;
  const { steps } = await c.gm.evaluate(storeProgressiveOrderWorld, { ...where, hours: 0 });
  const [first, second] = steps;
  const orders = await c.player.evaluate(storedOrders, { setting: ORDER_SETTING });
  delete orders[key];
  await c.player.evaluate(putOrders, { setting: ORDER_SETTING, orders });
  await openSteps(c, where);
  await c.player
    .locator(`${STEPS} [data-progressive-stage="${first}"] [data-sortable-move="down"]`)
    .first()
    .click();
  await c.player.waitForFunction(
    drawsOrder,
    { root: STEPS, ids: [second, first] },
    { timeout: 10_000 }
  );
  const reset = c.player.locator(`${STEPS} [data-progressive-order-reset]`).first();
  const offered = await reset.getAttribute('aria-disabled');
  await reset.focus();
  await reset.click();
  await c.player.waitForFunction(
    drawsOrder,
    { root: STEPS, ids: [first, second] },
    { timeout: 10_000 }
  );
  await c.player.waitForFunction(
    storedOrderIs,
    { setting: ORDER_SETTING, key, ids: [] },
    { timeout: 10_000 }
  );
  const afterReset = {
    unavailable: await reset.getAttribute('aria-disabled'),
    focused: await reset.evaluate((node) => document.activeElement === node),
    storedNone: await c.player.evaluate(storedOrderIs, { setting: ORDER_SETTING, key, ids: [] }),
  };
  await c.gm.evaluate(reverseSteps, where);
  await c.player.waitForFunction(
    clientStepsAre,
    { ...where, ids: [second, first] },
    { timeout: 10_000 }
  );
  await openSteps(c, where);
  const followed = await c.player.evaluate(drawnSteps, { root: STEPS });
  const run = await gatherOnScreen(c, where);
  const kept = await c.player.evaluate(storedOrderIs, { setting: ORDER_SETTING, key, ids: [] });
  return { first, second, offered, afterReset, followed, run, kept };
}

/** The crafting half: move the first stage down and press Craft at once. `seeded(forge)` records
 * the forge before anything else can fail, so the row deletes it whatever happens next. */
async function craftAtOnce(c, seeded) {
  const { actorId } = c.ids;
  const forge = await c.gm.evaluate(seedOrderForge, { actorId, recipeName: FORGE_RECIPE });
  seeded(forge);
  const [first, second] = forge.stages;
  const key = `recipe:${forge.recipeId}`;
  const orders = await c.player.evaluate(storedOrders, { setting: ORDER_SETTING });
  delete orders[key];
  await c.player.evaluate(putOrders, { setting: ORDER_SETTING, orders });
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, actorId, 'crafting');
  await openCraftingLibrary(c.player.locator(PLAYER_APP));
  await c.player.locator(`${PLAYER_APP} .crafting-browser-search input`).first().fill(FORGE_RECIPE);
  await c.player
    .locator(
      `${PLAYER_APP} .crafting-recipe-row[data-recipe-id="${forge.recipeId}"] .crafting-recipe-row-main`
    )
    .first()
    .click({ timeout: 10_000 });
  await expectState(c.player, STAGES, "the recipe's stages");
  await c.player
    .locator(`${STAGES} [data-progressive-stage="${first}"] [data-sortable-move="down"]`)
    .first()
    .click();
  await c.player.waitForFunction(
    drawsOrder,
    { root: STAGES, ids: [second, first] },
    { timeout: 10_000 }
  );
  // At once, inside the write's 400 ms debounce: the craft must wait for the write.
  const craft = c.player
    .locator(`${PLAYER_APP} [data-crafting-craft][data-crafting-craft-disabled="false"]`)
    .first();
  const unstoredAtPress = await c.player.evaluate(storedOrderIs, {
    setting: ORDER_SETTING,
    key,
    ids: null,
  });
  await craft.click();
  const prompt = c.player.locator(PROMPT_SUBMIT).first();
  await prompt.waitFor({ state: 'visible', timeout: 5000 }).then(
    () => prompt.click(),
    () => {}
  );
  const awards = forge.names.slice(1);
  await c.gm.waitForFunction(holdsAny, { actorId, names: awards }, { timeout: 30_000 });
  const counts = await c.gm.evaluate(heldCounts, { actorId, names: awards });
  const runOrder = await c.gm.evaluate(craftRunOrder, { actorId, recipeId: forge.recipeId });
  const kept = await c.player.evaluate(storedOrderIs, {
    setting: ORDER_SETTING,
    key,
    ids: [second, first],
  });
  return { forge, unstoredAtPress, counts, runOrder, kept };
}

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

const stageOrderResetRow = {
  id: 'GA127',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const { actorId } = c.ids;
    const where = { systemId, environmentId: SPEC.environmentId, taskId: TASK };
    await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
    const stored = await c.gm.evaluate(captureStored);
    const names = await c.gm.evaluate(stepNames, where);
    const held = await Promise.all(
      names.map((name) => c.gm.evaluate(heldItems, { actorId, name }))
    );
    const orders = await c.player.evaluate(storedOrders, { setting: ORDER_SETTING });
    let forge = null;
    const after = async () => {
      try {
        await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
        await c.player.evaluate(putOrders, { setting: ORDER_SETTING, orders });
        for (const [index, name] of names.entries()) {
          await c.gm.evaluate(restoreHeldItems, { actorId, name, held: held[index] });
        }
        if (forge) await c.gm.evaluate(deleteOrderForge, { actorId, forge });
      } finally {
        await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
        await c.gm.evaluate(restoreStored, { stored });
        await c.reloadGm();
      }
    };
    return restoring(c, after, async () => {
      const gathering = await gatheringReset(c, where);
      const crafting = await craftAtOnce(c, (seededForge) => {
        forge = seededForge;
      });
      const { first, second, offered, afterReset, followed, run, kept } = gathering;
      const [ingot, blade] = forge.names.slice(1);
      const note = expectFacts(
        { gathering, crafting },
        {
          "after a move the player was offered Use GM's order": offered === null,
          "pressing it drew the GM's order and stored no preference": afterReset.storedNone,
          'and the button then read as unavailable, keeping focus':
            afterReset.unavailable === 'true' && afterReset.focused,
          "after the GM reversed the steps the player's screen followed": same(
            followed.map(([id]) => id),
            [second, first]
          ),
          'and Gather was granted the step the GM now puts first':
            run.status === 'succeeded' && same(run.granted, [second]),
          "after the Gather the player's setting still stored no preference": kept,
          'Craft was pressed before the moved order was stored': crafting.unstoredAtPress,
          'Craft pressed at once after a move used the new order: the second stage came first':
            crafting.counts[blade] === 1 && crafting.counts[ingot] === 0,
          'and the craft run holds that order': same(crafting.runOrder, [
            forge.stages[1],
            forge.stages[0],
          ]),
          "and the player's setting holds that order": crafting.kept,
        },
        "Use GM's order and a craft pressed inside the order's debounce"
      );
      // Every fact is read; the frame is the player's steps under the GM's new order.
      await openSteps(c, where);
      return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
    });
  },
};

export const STAGE_ORDER_RESET_ROWS = Object.freeze([stageOrderResetRow]);
