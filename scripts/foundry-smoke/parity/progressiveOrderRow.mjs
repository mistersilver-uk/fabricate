/**
 * GA116: a player's award-step order on real Foundry, over Wildwood stored Progressive with Scrape
 * Ridge Moss spending a total of 20 down two steps of DC 20, so the step spent first is the only
 * one granted and "follows the order" and "authored order" award different items. Events are off,
 * so no event can fail an attempt. Each start runs on the dnd5e player's client and sends its
 * order with the start; the GM keeps what the task allows.
 *
 * - On the player's screen the task's award steps draw in authored order, their totals 20 and 40;
 *   one arrow moves the first step down, the totals are worked out again, and Gather pressed at
 *   once, inside the write's debounce, is granted the second step. After a reload of the player's
 *   client, their own stored setting holds that order.
 * - A ready start sending the second step first is granted the second step, and its run records
 *   the order in its award report.
 * - A timed start sending the second step first holds that order on its start snapshot, which a
 *   finished run no longer carries. The GM forbids re-ordering mid-run, and the matured run,
 *   finished in the player's Journal, still grants the second step, and that Journal lists its
 *   steps in the start's order, the second Reached and the first Not reached.
 * - Once the GM forbids re-ordering and the player's client holds that, a start sending the second
 *   step first is granted the first, and its run records no order.
 *
 * The later phases name the order in the start, as the screen does. The row captures every
 * system, the gathering config, the actor's items the attempts add to and the player's stored
 * orders, and puts them back with the manager closed.
 */

import { heldItems, restoreHeldItems } from './d100FailureAwardRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { journalFactsOf } from './journalFactsProbe.mjs';
import {
  closeApplication,
  MANAGER,
  openPlayerApp,
  PLAYER_APP,
  PLAYER_SIZE,
  selectWorkpiece,
} from './nav.mjs';
import { ROW } from './playerModeFactRows.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { newRunId, runIds } from './simpleCurrencySaveRow.mjs';
import { awaitRunSettled } from './upgradeProbes.mjs';
import { finishInJournal } from './upgradeRows.mjs';

const TASK = 'parity-gather-moss';
const TWO_HOURS = 2 * 60 * 60;
const ORDER_SETTING = 'progressiveResultOrder';
const CARD = (id) => `${PLAYER_APP} .gathering-env-card[data-environment-id="${id}"]`;
const STEPS = `${PLAYER_APP} [data-gathering-task-detail] [data-gathering-award-steps]`;
const ATTEMPT = `${PLAYER_APP} [data-gathering-task-detail] [data-gathering-attempt]`;
const PROMPT_SUBMIT = `${PLAYER_APP} [data-roll-prompt] button[type="submit"]`;

/**
 * In-page (GM): store `systemId` Progressive with events off, its check always totalling 20, and
 * `taskId` spending it down two steps, the system's first two components at DC 20 each; `hours`
 * makes the task timed. Answers the two step ids, in authored order.
 */
export async function storeProgressiveOrderWorld({ systemId, taskId, hours = 0 }) {
  const systems = foundry.utils.deepClone(game.settings.get('fabricate', 'craftingSystems'));
  const system = systems.find((entry) => entry.id === systemId);
  const components = system.components.slice(0, 2);
  for (const component of components) component.difficulty = 20;
  system.gatheringCraftingCheck = {
    ...system.gatheringCraftingCheck,
    enabled: true,
    progressive: { rollFormula: '1d1 + 19', awardMode: 'equal' },
  };
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.rules = { ...slice.rules, progressiveEvents: false };
  slice.resolutionMode = 'progressive';
  const steps = components.map((component, index) => ({
    id: `${taskId}-step-${index + 1}`,
    componentId: component.id,
    quantity: 1,
  }));
  slice.tasks = slice.tasks.map((task) => {
    if (task.id !== taskId) return task;
    const { allowPlayerResultReorder: _allowed, ...rest } = task;
    return {
      ...rest,
      enabled: true,
      resultGroups: [{ id: `${taskId}-steps`, name: '', results: steps }],
      timeRequirement: { minutes: 0, hours, days: 0, months: 0, years: 0 },
    };
  });
  await game.settings.set('fabricate', 'craftingSystems', systems);
  await game.settings.set('fabricate', 'gatheringConfig', config);
  return { steps: steps.map((step) => step.id) };
}

/** In-page: the item names of `systemId`'s first two components, which the steps award. */
export function stepNames({ systemId }) {
  const systems = game.settings.get('fabricate', 'craftingSystems');
  const system = systems.find((entry) => entry.id === systemId);
  return system.components.slice(0, 2).map((entry) => entry.name);
}

/** In-page (GM): forbid re-ordering in the stored `taskId`. */
export async function forbidOrder({ systemId, taskId }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const task = config.systems[systemId].tasks.find((entry) => entry.id === taskId);
  task.allowPlayerResultReorder = false;
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page (player): whether this client's copy of `taskId` forbids re-ordering. */
export function forbidsReorder({ systemId, taskId }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  const task = (slice?.tasks ?? []).find((entry) => entry?.id === taskId);
  return task?.allowPlayerResultReorder === false;
}

/** In-page (player): start `taskId` sending `resultOrder`; answers whether it was accepted and
 * the id of the run it made. */
export async function startWithOrder({ actorId, environmentId, taskId, resultOrder }) {
  const actor = game.actors.get(actorId);
  const runs = game.fabricate.getGatheringRunManager();
  const known = () => [...runs.getActiveRuns(actor), ...runs.getRunHistory(actor)];
  const seen = new Set(known().map((run) => run.id));
  const started = await game.fabricate.startGatheringAttempt({
    rememberedActorId: actorId,
    environmentId,
    taskId,
    resultOrder,
  });
  const made = known().find((run) => !seen.has(run.id)) ?? null;
  return { accepted: started?.accepted === true, runId: started?.runId ?? made?.id ?? null };
}

/** In-page (GM): the order a waiting `runId` holds on its start snapshot. */
export function snapshotOrder({ actorId, runId }) {
  const run = game.fabricate.getGatheringRunManager().getRun(game.actors.get(actorId), runId);
  return run?.economyEvidence?.runtimeSnapshot?.resultOrder ?? null;
}

/** In-page (GM): what `runId` granted and the order its award recorded. */
export function runOrderFacts({ actorId, runId }) {
  const run = game.fabricate.getGatheringRunManager().getRun(game.actors.get(actorId), runId);
  const meta = run?.checkResult?.resolutionMeta ?? {};
  return {
    status: run?.status ?? null,
    granted: meta.awardedResultIds ?? null,
    awardOrder: meta.resultOrder ?? null,
  };
}

/** In-page (player): this user's stored orders, whole, which the row puts back. */
export function storedOrders({ setting }) {
  return foundry.utils.deepClone(game.settings.get('fabricate', setting) ?? {});
}

/** In-page (player): store `orders` as this user's orders, whole. */
export async function putOrders({ setting, orders }) {
  await game.settings.set('fabricate', setting, orders);
}

/** In-page (player): the award steps the inspector draws, each as its id and its total. */
export function drawnSteps({ root }) {
  return [...document.querySelectorAll(`${root} [data-progressive-stage]`)].map((row) => [
    row.dataset.progressiveStage,
    row.querySelector('[data-progressive-stage-threshold]')?.dataset.progressiveStageThreshold ??
      null,
  ]);
}

/** In-page (player): whether the steps draw `ids` in that order. */
export function drawsOrder({ root, ids }) {
  const drawn = [...document.querySelectorAll(`${root} [data-progressive-stage]`)];
  return JSON.stringify(drawn.map((row) => row.dataset.progressiveStage)) === JSON.stringify(ids);
}

/**
 * Phase (a), on the player's screen: open the task, read its steps, move the first down with its
 * arrow and press Gather at once; answers what was drawn, the run's facts and the stored order.
 */
async function screenOrder(c, where, { first, second, read }) {
  const { actorId } = c.ids;
  const key = `gathering:${where.systemId}:${where.taskId}`;
  const orders = await c.player.evaluate(storedOrders, { setting: ORDER_SETTING });
  delete orders[key];
  await c.player.evaluate(putOrders, { setting: ORDER_SETTING, orders });
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, actorId, 'gathering');
  await expectState(c.player, CARD(where.environmentId), 'the place');
  await c.player.locator(CARD(where.environmentId)).first().click();
  await c.player
    .locator(`${ROW(where.taskId)} .gathering-task-summary`)
    .first()
    .click();
  await expectState(c.player, STEPS, "the task's award steps");
  const authored = await c.player.evaluate(drawnSteps, { root: STEPS });
  await c.player
    .locator(`${STEPS} [data-progressive-stage="${first}"] [data-sortable-move="down"]`)
    .first()
    .click();
  await c.player.waitForFunction(
    drawsOrder,
    { root: STEPS, ids: [second, first] },
    {
      timeout: 10_000,
    }
  );
  const moved = await c.player.evaluate(drawnSteps, { root: STEPS });
  const seen = await c.gm.evaluate(runIds, { actorId });
  await c.player.locator(ATTEMPT).first().click();
  const prompt = c.player.locator(PROMPT_SUBMIT).first();
  // This task's check always prompts, and the prompt opens only once the order's write lands.
  await prompt.waitFor({ state: 'visible', timeout: 10_000 });
  await prompt.click();
  const handle = await c.gm.waitForFunction(
    newRunId,
    { actorId, taskId: where.taskId, seen },
    { timeout: 30_000 }
  );
  const run = await read(await handle.jsonValue());
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await c.reloadPlayer();
  const kept = (await c.player.evaluate(storedOrders, { setting: ORDER_SETTING }))[key] ?? null;
  return { authored, moved, run, kept };
}

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

/** GA116's three phases; answers their facts and the timed run's id, which the frame shows. */
async function playerOrders(c, where) {
  const { actorId } = c.ids;
  const store = (hours) => c.gm.evaluate(storeProgressiveOrderWorld, { ...where, hours });
  const start = async (resultOrder) => {
    const started = await c.player.evaluate(startWithOrder, { actorId, ...where, resultOrder });
    if (!started.accepted || !started.runId)
      throw new Error(`GA116 start: ${JSON.stringify(started)}`);
    return started.runId;
  };
  const read = async (runId) => {
    await c.gm.evaluate(awaitRunSettled, { actorId, runId });
    return c.gm.evaluate(runOrderFacts, { actorId, runId });
  };

  const { steps } = await store(0);
  const [first, second] = steps;
  const screen = await screenOrder(c, where, { first, second, read });
  const ready = await read(await start([second, first]));

  await store(2);
  const timedRun = await start([second, first]);
  const waiting = await c.gm.evaluate(snapshotOrder, { actorId, runId: timedRun });
  await c.gm.evaluate(forbidOrder, where);
  await c.gm.evaluate((seconds) => game.time.advance(seconds), TWO_HOURS);
  // A Progressive run asks its player for the roll, so the clock alone never finishes it.
  await finishInJournal(c, timedRun);
  const timed = await read(timedRun);

  await store(0);
  await c.gm.evaluate(forbidOrder, where);
  await c.player.waitForFunction(forbidsReorder, where, { timeout: 10_000 });
  const forbidden = await read(await start([second, first]));
  return { first, second, screen, ready, waiting, timed, forbidden, timedRun };
}

const orderRow = {
  id: 'GA116',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, environmentId: SPEC.environmentId, taskId: TASK };
    await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
    const stored = await c.gm.evaluate(captureStored);
    const names = await c.gm.evaluate(stepNames, where);
    const actorId = c.ids.actorId;
    const held = await Promise.all(
      names.map((name) => c.gm.evaluate(heldItems, { actorId, name }))
    );
    const orders = await c.player.evaluate(storedOrders, { setting: ORDER_SETTING });
    const after = async () => {
      try {
        await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
        await c.player.evaluate(putOrders, { setting: ORDER_SETTING, orders });
        for (const [index, name] of names.entries()) {
          await c.gm.evaluate(restoreHeldItems, { actorId, name, held: held[index] });
        }
      } finally {
        await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
        await c.gm.evaluate(restoreStored, { stored });
        await c.reloadGm();
      }
    };
    return restoring(c, after, async () => {
      const facts = await playerOrders(c, where);
      const { first, second, screen, ready, waiting, timed, forbidden } = facts;
      const journal = await c.player.evaluate(journalFactsOf, { actorId, runId: facts.timedRun });
      const note = expectFacts(
        { ...facts, journal },
        {
          "the player's screen drew the steps in authored order, reached at 20 and 40": same(
            screen.authored,
            [
              [first, '20'],
              [second, '40'],
            ]
          ),
          'one arrow moved the first step down and the totals followed': same(screen.moved, [
            [second, '20'],
            [first, '40'],
          ]),
          'Gather pressed at once was granted the step the player moved first':
            screen.run.status === 'succeeded' && same(screen.run.granted, [second]),
          'and that run recorded the screen’s order': same(screen.run.awardOrder, [second, first]),
          "after a reload the player's own setting holds that order": same(screen.kept, [
            second,
            first,
          ]),
          'a ready start sending the second step first was granted it':
            ready.status === 'succeeded' && same(ready.granted, [second]),
          'and recorded that order on its award': same(ready.awardOrder, [second, first]),
          'a waiting run holds its start order on its snapshot': same(waiting, [second, first]),
          'it was granted the second step though re-ordering was forbidden mid-run':
            timed.status === 'succeeded' && same(timed.granted, [second]),
          'with re-ordering forbidden the authored first step was granted':
            forbidden.status === 'succeeded' && same(forbidden.granted, [first]),
          'and the run recorded no order': forbidden.awardOrder === null,
          "the player's Journal lists the timed run's steps in its start order, Reached then Not reached":
            same(journal.facts?.stepIds, [second, first]) &&
            same(journal.facts?.steps, ['reached', 'notReached']),
        },
        "a player's award-step order"
      );
      // Every fact is read; the frame is the player's Journal on the timed run.
      await openPlayerApp(c.player, actorId, 'journal');
      await expectState(c.player, `${PLAYER_APP} [data-journal-state]`, 'the Journal');
      await selectWorkpiece(c.player, facts.timedRun);
      return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
    });
  },
};

export const PROGRESSIVE_ORDER_ROWS = Object.freeze([orderRow]);
