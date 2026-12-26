/**
 * GA92: Player picks on a real gathering attempt, on the player page. Wildwood stores Simple, a
 * check no roll can pass and three library modifiers under Player picks, at most two. A blind
 * place's attempt opens a roll prompt with no choice, which the player dismisses. Scrape Ridge
 * Moss's prompt offers all three with the best two ticked; the player swaps one, rolls, and the
 * posted formula holds the two picked. The frame is a second Moss prompt, left open.
 * The row puts back everything it changed, and deletes the cards it posted, after it is recorded.
 */

import { createBlindPlace, removeBlindPlace } from './blindGatheringRow.mjs';
import { restoreSelection, storedSelection } from './checksTriggerRows.mjs';
import { captureFailureCosts, restoreFailureCosts } from './failureCostRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { closeApplication, openPlayerApp, PLAYER_APP, PLAYER_SIZE } from './nav.mjs';
import { ROW } from './playerModeFactRows.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const PICKS = Object.freeze([
  { id: 'parity-pick-forage', label: 'Foraging', icon: 'fa-solid fa-leaf', expression: '3' },
  { id: 'parity-pick-track', label: 'Tracking', icon: 'fa-solid fa-paw', expression: '1' },
  { id: 'parity-pick-lore', label: 'Plant lore', icon: 'fa-solid fa-book', expression: '2' },
]);
const BLIND = Object.freeze({
  id: 'parity-blind-picks',
  name: 'Fogbound Dell',
  taskIds: ['parity-gather-frond'],
  events: [],
});
const PROMPT = `${PLAYER_APP} [data-roll-prompt]`;
const BOX = `${PROMPT} input[name="craftingModifier"]`;
const CARD = (id) => `${PLAYER_APP} .gathering-env-card[data-environment-id="${id}"]`;

/** In-page: the library holds `modifiers`; the system's check is Simple under Player picks. */
export async function storePlayerPicks({ systemId, modifiers }) {
  const libraries = game.settings.get('fabricate', 'characterLibraries') ?? {};
  const kept = (libraries.modifiers ?? []).filter((entry) =>
    modifiers.every(({ id }) => id !== entry.id)
  );
  await game.settings.set('fabricate', 'characterLibraries', {
    ...libraries,
    modifiers: [...kept, ...modifiers],
  });
  const csm = game.fabricate.getCraftingSystemManager();
  const system = csm.getSystem(systemId);
  await csm.updateSystem(systemId, {
    features: { ...system.features, chatOutput: true },
    gatheringCraftingCheck: {
      ...foundry.utils.deepClone(system.gatheringCraftingCheck),
      enabled: true,
      simple: { rollFormula: '1d20', dc: 99, thresholdMode: 'meet' },
      defaultModifierPolicy: 'playerPicks',
      defaultModifierIds: modifiers.map(({ id }) => id),
      maxModifierPicks: 2,
    },
  });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  config.systems[systemId].resolutionMode = 'simple';
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/** In-page: the open roll prompt's choice, as `{ prompt, boxes: [[type, value, checked]] }`. */
export function promptChoice({ prompt, box }) {
  return {
    prompt: document.querySelector(prompt) !== null,
    boxes: [...document.querySelectorAll(box)].map((input) => [
      input.type,
      input.value,
      input.checked,
    ]),
  };
}

/** In-page: the ids of every chat card posted so far. */
export function messageIds() {
  return game.messages.contents.map((message) => message.id);
}

/** In-page (GM): the formula and flavor of the newest roll card posted since `seen`, or null. */
export function newestRoll({ seen }) {
  const known = new Set(seen);
  const card = game.messages.contents.findLast(
    (message) => !known.has(message.id) && message.rolls?.length > 0
  );
  return card ? { formula: card.rolls[0].formula, flavor: card.flavor ?? '' } : null;
}

/** Open the player app on `environmentId`, start an attempt with `press`, and wait for the prompt. */
async function attempt(c, environmentId, press) {
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, c.ids.actorId, 'gathering');
  await expectState(c.player, CARD(environmentId), 'the place');
  await c.player.locator(CARD(environmentId)).first().click();
  await press();
  await expectState(c.player, PROMPT, 'the roll prompt');
  return c.player.evaluate(promptChoice, { prompt: PROMPT, box: BOX });
}

/** Attempt `TASK` from its inspector. */
const mossAttempt = (c) =>
  attempt(c, SPEC.environmentId, async () => {
    await c.player
      .locator(`${ROW(TASK)} .gathering-task-summary`)
      .first()
      .click();
    await c.player.locator(`${PLAYER_APP} [data-gathering-attempt]`).first().click();
  });

const dismiss = (c) => c.player.locator(`${PROMPT} [data-manager-modal-close]`).first().click();

const playerPicksRow = {
  id: 'GA92',
  app: 'player',
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, actorId: c.ids.actorId };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const previous = await c.gm.evaluate(storedSelection, { systemId });
    let made = null;
    const after = async () => {
      const failed = [];
      const step = async (name, run) => {
        try {
          await run();
        } catch (error) {
          failed.push(`${name}: ${error?.message ?? error}`);
        }
      };
      await step('prompt', () => c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) }));
      if (made) await step('blind place', () => c.gm.evaluate(removeBlindPlace, made));
      await step('library', () => c.gm.evaluate(restoreSelection, { systemId, previous }));
      failed.push(...(await c.gm.evaluate(restoreFailureCosts, { ...where, prior })));
      if (failed.length > 0) throw new Error(`GA92 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      await c.gm.evaluate(storePlayerPicks, { systemId, modifiers: PICKS });
      made = await c.gm.evaluate(createBlindPlace, { systemId, place: BLIND });
      const blind = await attempt(c, BLIND.id, () =>
        c.player.locator(`${PLAYER_APP} [data-gathering-blind-attempt]`).first().click()
      );
      await dismiss(c);
      const offered = await mossAttempt(c);
      // Untick Plant lore (+2), one of the best two, and tick Tracking (+1) in its place.
      await c.player.locator(`${BOX}[value="${PICKS[2].id}"]`).first().click();
      await c.player.locator(`${BOX}[value="${PICKS[1].id}"]`).first().click();
      const seen = await c.gm.evaluate(messageIds);
      await c.player.locator(`${PROMPT} button[type="submit"]`).first().click();
      const handle = await c.gm.waitForFunction(newestRoll, { seen }, { timeout: 30_000 });
      const rolled = await handle.jsonValue();
      const frame = await mossAttempt(c);
      const ids = PICKS.map(({ id }) => id);
      const best = [
        ['checkbox', ids[0], true],
        ['checkbox', ids[1], false],
        ['checkbox', ids[2], true],
      ];
      const note = expectFacts(
        { blind, offered, rolled, frame },
        {
          "the blind place's prompt offers no choice": blind.prompt && blind.boxes.length === 0,
          'the prompt offers all three, the best two ticked':
            JSON.stringify(offered.boxes) === JSON.stringify(best),
          'the posted roll adds only the two picked, Foraging +3 and Tracking +1':
            rolled?.formula.replaceAll(/\s+/g, '') === '1d20+4[Modifiers]',
          'the card names the two picked': /Foraging, Tracking/.test(rolled?.flavor ?? ''),
          'a second attempt offers the same choice':
            JSON.stringify(frame.boxes) === JSON.stringify(best),
        },
        'Player picks on a gathering attempt'
      );
      return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
    });
  },
};

export const PLAYER_PICKS_ROWS = Object.freeze([playerPicksRow]);
