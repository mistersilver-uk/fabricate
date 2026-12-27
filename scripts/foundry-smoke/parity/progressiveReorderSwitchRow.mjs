/**
 * GA120: the Award steps tab's "Allow player result re-ordering" switch, on real Foundry, over the
 * world GA116 stores: Wildwood Progressive with Scrape Ridge Moss spending a total of 20 down two
 * steps of DC 20, so the step spent first is the only one granted. Its check is `1d1 + 19`, a total
 * no die face can move, so no dice are pinned.
 *
 * - The switch reads on for a task that stores no key. Turned off on the GM's Award steps tab and
 *   saved with the task's Save, the task stores `allowPlayerResultReorder: false`.
 * - A start on the player's client sending the second step first is then granted the authored
 *   first step, and its run records no order.
 * - Turned on again and saved, the task stores no key, the default; the same start is granted the
 *   second step and its run records the order it sent.
 *
 * The row captures every system, the gathering config and the actor's items the attempts add to,
 * and puts them back with the manager closed. The frame is the GM's Award steps tab, switched on.
 */

import { heldItems, restoreHeldItems } from './d100FailureAwardRow.mjs';
import { M, restoring, seeded, shown, SPEC, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { closeApplication, MANAGER, PLAYER_APP } from './nav.mjs';
import {
  forbidsReorder,
  runOrderFacts,
  startWithOrder,
  stepNames,
  storeProgressiveOrderWorld,
} from './progressiveOrderRow.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { awaitRunSettled } from './upgradeProbes.mjs';

const TASK = 'parity-gather-moss';
const STEPS = `${M} [data-gathering-task-panel="results"] [data-gathering-task-award-steps]`;
const SWITCH = `${STEPS} [data-recipe-section="allow-player-result-reorder"] [data-recipe-field="allowPlayerResultReorder"]`;
const SAVE_TASK = `${M} [data-gathering-task-back] ~ button:has(.fa-save)`;

/** In-page (GM): whether the stored `taskId` holds the key, and its value. */
export function storedReorder({ systemId, taskId }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  const task = (slice?.tasks ?? []).find((entry) => entry?.id === taskId);
  return {
    held: Boolean(task) && Object.hasOwn(task, 'allowPlayerResultReorder'),
    value: task?.allowPlayerResultReorder ?? null,
  };
}

/** In-page (GM): whether the stored `taskId` reads `want` as its reorder key, `null` for none. It
 * reads the setting itself, because the page has none of this module's functions. */
function storesReorder({ systemId, taskId, want }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  const task = (slice?.tasks ?? []).find((entry) => entry?.id === taskId);
  const held = Boolean(task) && Object.hasOwn(task, 'allowPlayerResultReorder');
  return want === null ? Boolean(task) && !held : held && task.allowPlayerResultReorder === want;
}

/** In-page (player): whether this client's copy of `taskId` allows re-ordering again. */
function allowsReorder({ systemId, taskId }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  const task = (slice?.tasks ?? []).find((entry) => entry?.id === taskId);
  return Boolean(task) && task.allowPlayerResultReorder !== false;
}

/** In-page (GM): the switch's pressed state, as the button announces it. */
function switchOn(selector) {
  const button = document.querySelector(selector);
  return button ? button.getAttribute('aria-pressed') === 'true' : null;
}

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

/** Press the switch, save the task, and wait for the stored key to read `want`. */
async function switchAndSave(c, where, want) {
  await c.gm.locator(SWITCH).first().click();
  const drawn = await c.gm.evaluate(switchOn, SWITCH);
  await c.gm.locator(SAVE_TASK).first().click();
  // A save that never lands fails the row on the stored facts below.
  await c.gm
    .waitForFunction(storesReorder, { ...where, want }, { timeout: 10_000 })
    .catch(() => {});
  return { drawn, stored: await c.gm.evaluate(storedReorder, where) };
}

/** A start on the player's client sending `order`; what its settled run granted and recorded. */
async function startAndRead(c, where, order) {
  const { actorId } = c.ids;
  const started = await c.player.evaluate(startWithOrder, {
    actorId,
    ...where,
    resultOrder: order,
  });
  if (!started.accepted || !started.runId)
    throw new Error(`GA120 start: ${JSON.stringify(started)}`);
  await c.gm.evaluate(awaitRunSettled, { actorId, runId: started.runId });
  return c.gm.evaluate(runOrderFacts, { actorId, runId: started.runId });
}

/** GA120's two switches and the start after each; answers their facts. */
async function switchOrders(c, where) {
  const { steps } = await c.gm.evaluate(storeProgressiveOrderWorld, { ...where, hours: 0 });
  const [first, second] = steps;
  await taskEditor(c, { id: where.systemId, name: GATHERING_SYSTEM }, TASK);
  await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="results"]`).first().click();
  await expectState(c.gm, SWITCH, 'the re-ordering switch');
  const initially = await c.gm.evaluate(switchOn, SWITCH);

  const off = await switchAndSave(c, where, false);
  await c.player.waitForFunction(forbidsReorder, where, { timeout: 10_000 }).catch(() => {});
  const forbidden = await startAndRead(c, where, [second, first]);

  const on = await switchAndSave(c, where, null);
  await c.player.waitForFunction(allowsReorder, where, { timeout: 10_000 }).catch(() => {});
  const allowed = await startAndRead(c, where, [second, first]);
  return { first, second, initially, off, forbidden, on, allowed };
}

const reorderSwitchRow = {
  id: 'GA120',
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
    const after = async () => {
      try {
        await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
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
      const facts = await switchOrders(c, where);
      const { first, second, initially, off, forbidden, on, allowed } = facts;
      const note = expectFacts(
        facts,
        {
          'the switch reads on for a task that stores no key': initially === true,
          'turned off and saved, the task stores false':
            off.drawn === false && off.stored.held && off.stored.value === false,
          "a player's order is then ignored, the authored first step granted":
            forbidden.status === 'succeeded' && same(forbidden.granted, [first]),
          'and that run records no order': forbidden.awardOrder === null,
          'turned on again and saved, the task stores no key, the default':
            on.drawn === true && !on.stored.held,
          "the player's order is kept again, the second step granted":
            allowed.status === 'succeeded' && same(allowed.granted, [second]),
          'and that run records the order it sent': same(allowed.awardOrder, [second, first]),
        },
        "the Award steps tab's re-ordering switch"
      );
      // The frame: the GM's Award steps tab, the switch on again.
      await expectState(c.gm, STEPS, 'the Award steps tab');
      return shown(c, note);
    });
  },
};

export const PROGRESSIVE_REORDER_SWITCH_ROWS = Object.freeze([reorderSwitchRow]);
