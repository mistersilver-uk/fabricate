/**
 * GA128: a player's stage order for a crafting recipe on real Foundry, with the GM connected.
 * Wildwood is stored Progressive for crafting with every recipe visible, its check always totalling
 * 20, and a recipe of its own, from one of the system's third component, spends it down two stages
 * of DC 20, so the stage spent first is the only one awarded and "follows the order" and "authored
 * order" award different items. Every craft runs on the dnd5e
 * player's client, whose stored order puts the second stage first; each stage resolves on the
 * GM's client, whose own stored order for the recipe is the authored one.
 *
 * - A ready craft pressed on the player's client awards the second stage, and its run holds the
 *   player's order.
 * - A craft waiting two hours holds the player's order. The player then resets their own setting
 *   to "Use GM's order", the clock passes and the GM finishes the matured stage: it still awards the
 *   second stage, because a GM's continue never replaces the order of a run a player started.
 *
 * The row captures every system, the actor's items the crafts add to and both users' stored
 * orders, and puts them back, deleting the recipe and its runs, with the manager closed.
 */

import { heldItems, restoreHeldItems } from './d100FailureAwardRow.mjs';
import { restoring, seeded } from './gatheringNav.mjs';
import {
  closeApplication,
  MANAGER,
  openPlayerApp,
  PLAYER_APP,
  PLAYER_SIZE,
  selectWorkpiece,
} from './nav.mjs';
import { putOrders, stepNames, storedOrders } from './progressiveOrderRow.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const ORDER_SETTING = 'progressiveResultOrder';
const TWO_HOURS = 2 * 60 * 60;

/**
 * In-page (GM): store `systemId` Progressive for crafting, its recipes visible, its check always totalling 20 and its
 * first two components at DC 20, and make an enabled recipe that spends it down a stage for each,
 * waiting `hours`. Answers the recipe id and the two stage ids, in authored order.
 */
export async function storeCraftingOrderWorld({ systemId, hours = 0, recipeId = null }) {
  const systems = foundry.utils.deepClone(game.settings.get('fabricate', 'craftingSystems'));
  const system = systems.find((entry) => entry.id === systemId);
  const components = system.components.slice(0, 2);
  for (const component of components) component.difficulty = 20;
  system.resolutionMode = 'progressive';
  system.visibilityMode = 'global';
  system.features = { ...system.features, craftingChecks: true };
  system.craftingCheck = {
    ...system.craftingCheck,
    enabled: true,
    progressive: { rollFormula: '1d1 + 19', awardMode: 'equal' },
  };
  await game.settings.set('fabricate', 'craftingSystems', systems);
  const recipes = game.fabricate.getRecipeManager();
  const stages = components.map((component, index) => ({
    id: `parity-order-stage-${index + 1}`,
    componentId: component.id,
    quantity: 1,
  }));
  const data = {
    name: 'Parity Ordered Brew',
    craftingSystemId: systemId,
    allowPlayerResultReorder: true,
    ingredientSets: [
      {
        id: 'parity-order-set',
        name: 'One',
        ingredientGroups: [
          {
            name: 'Spent',
            options: [
              { quantity: 1, match: { type: 'component', componentId: system.components[2].id } },
            ],
          },
        ],
      },
    ],
    resultGroups: [{ id: 'parity-order-stages', name: '', results: stages }],
    timeRequirement: { minutes: 0, hours, days: 0, months: 0, years: 0 },
  };
  const recipe = recipeId
    ? await recipes.updateRecipe(recipeId, data, { notify: false })
    : await recipes.createRecipe(data);
  const id = recipeId ?? recipe.id;
  if (recipes.getRecipe(id)?.enabled !== true) {
    await recipes.updateRecipe(id, { enabled: true }, { notify: false });
  }
  return { recipeId: id, stages: stages.map((stage) => stage.id) };
}

/** In-page: the name of the component the row's recipe spends. */
export function spentName({ systemId }) {
  const systems = game.settings.get('fabricate', 'craftingSystems');
  return systems.find((entry) => entry.id === systemId).components[2].name;
}

/** In-page (GM): put two of the component the row's recipe spends on `actorId`, one a craft. */
export async function grantSpent({ systemId, actorId }) {
  const systems = game.settings.get('fabricate', 'craftingSystems');
  const component = systems.find((entry) => entry.id === systemId).components[2];
  const source = await fromUuid(component.originItemUuid || component.registeredItemUuid);
  const { _id, folder, ...data } = source.toObject();
  await game.actors.get(actorId).createEmbeddedDocuments('Item', [
    {
      ...data,
      system: { ...data.system, quantity: 2 },
      _stats: { ...data._stats, compendiumSource: source.uuid },
    },
  ]);
}

/** In-page (GM): delete the row's recipe, which removes its runs. */
export async function deleteCraftingOrderRecipe({ recipeId }) {
  if (game.fabricate.getRecipeManager().getRecipe(recipeId)) {
    await game.fabricate.deleteRecipe(recipeId);
  }
}

/** In-page (player): craft `recipeId` as the Craft button does, and answer its run id. */
export async function craftForOrder({ actorId, recipeId }) {
  const result = await game.fabricate.craftRecipe({ actorId, recipeId });
  return {
    success: result?.success === true,
    runId: result?.runId ?? null,
    message: result?.message ?? null,
  };
}

/** In-page (GM): `runId`'s status, revision and held order. */
export function craftingOrderFacts({ actorId, runId }) {
  const runs = game.fabricate.getCraftingRunManager();
  const actor = game.actors.get(actorId);
  runs.invalidateCache?.(actor.id);
  const run = runs.getRun(actor, runId);
  return {
    status: run?.status ?? null,
    runRevision: run?.runRevision ?? null,
    resultOrder: run?.resultOrder ?? null,
  };
}

/** In-page (GM): whether `runId` has finished. */
export function craftFinished({ actorId, runId }) {
  const runs = game.fabricate.getCraftingRunManager();
  const actor = game.actors.get(actorId);
  runs.invalidateCache?.(actor.id);
  return ['succeeded', 'failed'].includes(runs.getRun(actor, runId)?.status);
}

/** In-page (GM): finish the matured `runId` as the GM, at its current revision. */
export async function gmFinishCraft({ actorId, runId, expectedRevision }) {
  const result = await game.fabricate.advanceCraftingRun({ actorId, runId, expectedRevision });
  return { success: result?.success === true, outcome: result?.outcome ?? null };
}

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const count = (held) => held.reduce((sum, entry) => sum + Number(entry.quantity ?? 1), 0);

/** GA128's two crafts; answers their facts and the timed run's id, which the frame shows. */
async function craftingOrders(c, { systemId, names, seededRecipe }) {
  const { actorId } = c.ids;
  const counts = async () =>
    Promise.all(
      names.map(async (name) => count(await c.gm.evaluate(heldItems, { actorId, name })))
    );
  const craft = async (recipeId) => {
    const crafted = await c.player.evaluate(craftForOrder, { actorId, recipeId });
    if (!crafted.success || !crafted.runId)
      throw new Error(`GA128 craft: ${JSON.stringify(crafted)}`);
    return crafted.runId;
  };
  const settled = (runId) =>
    c.gm.waitForFunction(craftFinished, { actorId, runId }, { timeout: 30_000 });
  const order = async (recipeId, ids) => {
    const orders = await c.player.evaluate(storedOrders, { setting: ORDER_SETTING });
    orders[`recipe:${recipeId}`] = ids;
    await c.player.evaluate(putOrders, { setting: ORDER_SETTING, orders });
  };

  const { recipeId, stages } = await c.gm.evaluate(storeCraftingOrderWorld, { systemId });
  seededRecipe(recipeId);
  await c.gm.evaluate(grantSpent, { systemId, actorId });
  const [first, second] = stages;
  await order(recipeId, [second, first]);
  const before = await counts();
  const readyRun = await craft(recipeId);
  await settled(readyRun);
  const ready = {
    ...(await c.gm.evaluate(craftingOrderFacts, { actorId, runId: readyRun })),
    counts: await counts(),
  };

  await c.gm.evaluate(storeCraftingOrderWorld, { systemId, hours: 2, recipeId });
  const timedRun = await craft(recipeId);
  const waiting = await c.gm.evaluate(craftingOrderFacts, { actorId, runId: timedRun });
  await order(recipeId, []);
  await c.gm.evaluate((seconds) => game.time.advance(seconds), TWO_HOURS);
  const finished = await c.gm.evaluate(gmFinishCraft, {
    actorId,
    runId: timedRun,
    expectedRevision: waiting.runRevision,
  });
  await settled(timedRun);
  const timed = {
    ...(await c.gm.evaluate(craftingOrderFacts, { actorId, runId: timedRun })),
    counts: await counts(),
  };
  return { recipeId, first, second, before, ready, waiting, finished, timed, timedRun };
}

const orderRow = {
  id: 'GA128',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
    const stored = await c.gm.evaluate(captureStored);
    const names = await c.gm.evaluate(stepNames, { systemId });
    const touched = [...names, await c.gm.evaluate(spentName, { systemId })];
    const held = await Promise.all(
      touched.map((name) => c.gm.evaluate(heldItems, { actorId, name }))
    );
    const playerOrders = await c.player.evaluate(storedOrders, { setting: ORDER_SETTING });
    const gmOrders = await c.gm.evaluate(storedOrders, { setting: ORDER_SETTING });
    let recipeId = null;
    const after = async () => {
      try {
        await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
        await c.player.evaluate(putOrders, { setting: ORDER_SETTING, orders: playerOrders });
        await c.gm.evaluate(putOrders, { setting: ORDER_SETTING, orders: gmOrders });
        if (recipeId) await c.gm.evaluate(deleteCraftingOrderRecipe, { recipeId });
        for (const [index, name] of touched.entries()) {
          await c.gm.evaluate(restoreHeldItems, { actorId, name, held: held[index] });
        }
      } finally {
        await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
        await c.gm.evaluate(restoreStored, { stored });
        await c.reloadGm();
      }
    };
    return restoring(c, after, async () => {
      const seededRecipe = (id) => {
        recipeId = id;
      };
      const facts = await craftingOrders(c, { systemId, names, seededRecipe });
      const { first, second, before, ready, waiting, finished, timed } = facts;
      const gained = (now, from) => now.map((value, index) => value - from[index]);
      const note = expectFacts(
        facts,
        {
          'a ready craft on the player’s client was awarded the stage the player put first':
            ready.status === 'succeeded' && same(gained(ready.counts, before), [0, 1]),
          'and its run holds the player’s order': same(ready.resultOrder, [second, first]),
          'a waiting craft holds the player’s order': same(waiting.resultOrder, [second, first]),
          'the GM finished the matured stage': finished.success === true,
          'after the player reset their setting, it was still awarded the stage put first':
            timed.status === 'succeeded' && same(gained(timed.counts, ready.counts), [0, 1]),
          'and the run still holds the player’s order': same(timed.resultOrder, [second, first]),
        },
        "a player's crafting stage order"
      );
      // Every fact is read; the frame is the player's Journal on the timed run.
      await openPlayerApp(c.player, actorId, 'journal');
      await expectState(c.player, `${PLAYER_APP} [data-journal-state]`, 'the Journal');
      await selectWorkpiece(c.player, facts.timedRun);
      return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
    });
  },
};

export const CRAFTING_ORDER_ROWS = Object.freeze([orderRow]);
