/**
 * GA129: the gathering result card's run facts on real Foundry, each attempt made on the dnd5e
 * player's client with the GM connected.
 *
 * - Wildwood stored Progressive with Scrape Ridge Moss spending a total of 20 down two steps of
 *   DC 20 (GA116's world) and chat output on: the player gathers, the first step is awarded and
 *   the card says 1 of 2 steps were awarded, with no reason, outcome or nothing-brought-back line.
 * - Wildwood then stored Simple with GA65's check no roll can pass, and the opaque blind place
 *   Bramble Hollow over the moss: the player starts the place, rolls its prompt and the run fails.
 *   Its card keeps the verdict and draws none of the run's own facts, where a clear place's failed
 *   card names its reason and says nothing was brought back (GA65).
 *
 * The frame is the GM's chat log on the blind card. The row captures every system, the gathering
 * config, the places (the blind one included), the actor's run and state flags, the selected
 * actor, the Items the attempts award and the chat log. It puts each back in its own step with
 * the manager closed, collects what failed, and throws it once the stored settings and a fresh GM
 * client are back.
 */

import { newestRun, runIds } from './biomeCheckTermRow.mjs';
import { createBlindPlace, removeBlindPlace } from './blindGatheringRow.mjs';
import { chatFactsOf, drawsNoRunFacts } from './chatFactsProbe.mjs';
import { heldItems, restoreHeldItems } from './d100FailureAwardRow.mjs';
import {
  captureFailureCosts,
  chatLog,
  restoreFailureCosts,
  storeFailureCosts,
} from './failureCostRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { closeApplication, MANAGER, openPlayerApp, PLAYER_APP } from './nav.mjs';
import { startWithOrder, stepNames, storeProgressiveOrderWorld } from './progressiveOrderRow.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { awaitRunSettled } from './upgradeProbes.mjs';

const TASK = 'parity-gather-moss';
const BLIND = Object.freeze({
  id: 'parity-blind-ga129',
  name: 'Bramble Hollow',
  taskIds: [TASK],
  events: [],
});
const PROMPT = `${PLAYER_APP} [data-roll-prompt]`;
const CARD = `${PLAYER_APP} .gathering-env-card[data-environment-id="${BLIND.id}"]`;

/** In-page (GM): turn `systemId`'s chat output on. */
export async function enableChatOutput({ systemId }) {
  const manager = game.fabricate.getCraftingSystemManager();
  const system = manager.getSystem(systemId);
  await manager.updateSystem(systemId, { features: { ...system.features, chatOutput: true } });
}

/** In-page (GM): whether a gathering card not in `messageIds` has reached this client. */
export function cardArrived({ messageIds }) {
  const known = new Set(messageIds);
  return game.messages.contents.some(
    (message) =>
      !known.has(message.id) && String(message.content ?? '').includes('fabricate-gather-chat')
  );
}

/** The player gathers the Progressive moss once; answers the run and the card it posted. */
async function progressiveCard(c, where, messageIds) {
  await c.gm.evaluate(storeProgressiveOrderWorld, { ...where, hours: 0 });
  await c.gm.evaluate(enableChatOutput, where);
  const actorId = c.ids.actorId;
  const started = await c.player.evaluate(startWithOrder, { actorId, ...where, resultOrder: null });
  if (!started.accepted || !started.runId) {
    throw new Error(`GA129 progressive start: ${JSON.stringify(started)}`);
  }
  const run = await c.gm.evaluate(awaitRunSettled, { actorId, runId: started.runId });
  await c.gm.waitForFunction(cardArrived, { messageIds }, { timeout: 15_000 });
  const card = await c.gm.evaluate(chatFactsOf, { messageIds });
  return { status: run?.status ?? null, card };
}

/** The player starts the blind place over the moss under a check no roll passes, and rolls. */
async function blindCard(c, where, messageIds, placed) {
  const actorId = c.ids.actorId;
  await c.gm.evaluate(storeFailureCosts, { ...where, cost: 1, pool: 10, nodes: 3 });
  placed.made = await c.gm.evaluate(createBlindPlace, { systemId: where.systemId, place: BLIND });
  const seen = await c.gm.evaluate(runIds, { actorId });
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, actorId, 'gathering');
  await expectState(c.player, CARD, 'the blind place');
  await c.player.locator(CARD).first().click();
  await c.player.locator(`${PLAYER_APP} [data-gathering-blind-attempt]`).first().click();
  await expectState(c.player, PROMPT, 'the roll prompt');
  await c.player.locator(`${PROMPT} button[type="submit"]`).first().click();
  await c.gm.waitForFunction(newestRun, { actorId, seen }, { timeout: 30_000 });
  const run = await c.gm.evaluate(newestRun, { actorId, seen });
  await c.gm.waitForFunction(cardArrived, { messageIds }, { timeout: 15_000 });
  const card = await c.gm.evaluate(chatFactsOf, { messageIds });
  return { status: run?.status ?? null, card };
}

const chatFactsRow = {
  id: 'GA129',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, environmentId: SPEC.environmentId, taskId: TASK };
    const actorId = c.ids.actorId;
    await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
    const stored = await c.gm.evaluate(captureStored);
    const prior = await c.gm.evaluate(captureFailureCosts, { systemId, actorId });
    const names = await c.gm.evaluate(stepNames, where);
    const held = await Promise.all(
      names.map((name) => c.gm.evaluate(heldItems, { actorId, name }))
    );
    // The blind place, once made, so the cleanup takes it away by what its making answered.
    const placed = { made: null };
    const after = async () => {
      const failed = [];
      const step = async (name, run) => {
        try {
          await run();
        } catch (error) {
          failed.push(`${name}: ${error?.message ?? error}`);
        }
      };
      // An open manager keeps the system it read, and would save it over the one put back.
      await step('manager', () => c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) }));
      await step('player app', () =>
        c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) })
      );
      for (const [index, name] of names.entries()) {
        await step(name, () =>
          c.gm.evaluate(restoreHeldItems, { actorId, name, held: held[index] })
        );
      }
      if (placed.made) {
        await step('blind place', () => c.gm.evaluate(removeBlindPlace, placed.made));
      }
      // The places, the run and state flags, the selected actor and the cards, each its own step.
      await step('costs', async () => {
        const unrestored = await c.gm.evaluate(restoreFailureCosts, { systemId, actorId, prior });
        failed.push(...unrestored);
      });
      await step('stored', () => c.gm.evaluate(restoreStored, { stored }));
      // A fresh client reads what was put back, not the page's memory of the row's writes.
      await step('reload', () => c.reloadGm());
      if (failed.length > 0) throw new Error(`GA129 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      const progressive = await progressiveCard(c, where, stored.messageIds);
      const shown = await c.gm.evaluate(() => game.messages.contents.map((message) => message.id));
      const blind = await blindCard(c, where, shown, placed);
      const note = expectFacts(
        { progressive, blind },
        {
          'the Progressive attempt succeeded and posted its card':
            progressive.status === 'succeeded' && progressive.card.found,
          'its card says 1 of its 2 steps were awarded':
            JSON.stringify(progressive.card.steps) === JSON.stringify([1, 2]),
          'with no reason, outcome or nothing-brought-back line':
            progressive.card.reason === null &&
            progressive.card.outcome === null &&
            progressive.card.nothingBack === false,
          'and neither card holds "undefined" or an unfilled slot':
            progressive.card.unfilled === false && blind.card.unfilled === false,
          'the blind attempt failed and posted a failed card':
            blind.status === 'failed' && blind.card.found && blind.card.failed,
          'which draws none of the run’s own facts': drawsNoRunFacts(blind.card),
        },
        "the gathering card's run facts, clear and blind"
      );
      // The frame is the GM's chat log on the blind attempt's card.
      return chatLog(c, `Chat log: ${note}`);
    });
  },
};

export const CHAT_FACTS_ROWS = Object.freeze([chatFactsRow]);
