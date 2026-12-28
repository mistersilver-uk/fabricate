/**
 * GA126: a biome check term written in the task editor on real Foundry, over Wildwood stored
 * Simple with Scrape Ridge Moss in Mossback Glade, which carries glade and marsh. The task lists
 * both with no term. The GM opens its editor, types `1d1 + 2` as marsh's Roll in the Biomes card
 * and saves; the stored task holds that one row, and the player's inspector for the task then
 * names marsh as a bonus, with no expression anywhere in the app.
 *
 * The row captures every system, the gathering config and the places, and puts them back with the
 * manager closed.
 */

import {
  storeBiomeTermWorld,
  storedPlaces,
  putPlaces,
  storePlaceBiomes,
} from './biomeCheckTermRow.mjs';
import { M, restoring, seeded, SPEC, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { closeApplication, MANAGER, openPlayerApp, PLAYER_APP, PLAYER_SIZE } from './nav.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const MARSH = 'parity-biome-marsh';
/** The name the app gives a biome outside its vocabulary. */
const MARSH_NAME = 'Parity Biome Marsh';
const GLADE = 'parity-biome-glade';
const TERM = '1d1 + 2';
const ROLL = `${TASK_EDITOR} [data-gathering-task-biome-roll="${MARSH}"]`;
const SAVE_TASK = `${M} [data-gathering-task-back] ~ button:has(.fa-save)`;
const CARD = `${PLAYER_APP} .gathering-env-card[data-environment-id="${SPEC.environmentId}"]`;
const DETAIL = `${PLAYER_APP} [data-gathering-task-detail][data-detail-task-id="${TASK}"]`;
const LINE = `${DETAIL} [data-gathering-biome-terms] [data-gathering-biome-term="${MARSH}"]`;
const SIMPLE = Object.freeze({
  simple: { rollFormula: '1d1 + 9', dc: 12, thresholdMode: 'meet', dcScope: 'task' },
});

/** In-page (GM): the task's stored biome check terms. */
export function storedTerms({ systemId, taskId }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  const task = (slice?.tasks ?? []).find((entry) => entry.id === taskId);
  return task?.biomeCheckTerms ?? null;
}

/** In-page (player): the inspector's biome line for `line`, and whether the app shows `term`. */
export function biomeLine({ line, root, term }) {
  const fact = document.querySelector(line);
  return {
    effect: fact?.dataset.gatheringBiomeEffect ?? null,
    text: fact?.textContent.trim() ?? '',
    expression: (document.querySelector(root)?.textContent ?? '').includes(term),
  };
}

/** The GM writes marsh's Roll in the Biomes card and saves. */
async function writeTerm(c, systemId) {
  await taskEditor(c, { id: systemId, name: GATHERING_SYSTEM }, TASK);
  await expectState(c.gm, ROLL, "marsh's Roll");
  await c.gm.locator(ROLL).first().scrollIntoViewIfNeeded();
  await c.gm.locator(ROLL).first().fill(TERM);
  await expectState(c.gm, `${SAVE_TASK}:not(:disabled)`, 'Save, with the Roll typed');
  await c.gm.locator(SAVE_TASK).first().click();
  await expectState(c.gm, `${SAVE_TASK}:disabled`, 'Save, once saved');
}

const biomeEditorRow = {
  id: 'GA126',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, taskId: TASK };
    await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
    const stored = await c.gm.evaluate(captureStored);
    const places = await c.gm.evaluate(storedPlaces);
    const after = async () => {
      try {
        await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
        await c.gm.evaluate(putPlaces, { places });
      } finally {
        await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
        await c.gm.evaluate(restoreStored, { stored });
        await c.reloadGm();
      }
    };
    return restoring(c, after, async () => {
      await c.gm.evaluate(storeBiomeTermWorld, { ...where, slots: SIMPLE });
      const environmentId = SPEC.environmentId;
      await c.gm.evaluate(storePlaceBiomes, { environmentId, biomes: [GLADE, MARSH] });
      await writeTerm(c, systemId);
      const terms = await c.gm.evaluate(storedTerms, where);
      await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
      await openPlayerApp(c.player, c.ids.actorId, 'gathering');
      await expectState(c.player, CARD, 'the seeded place');
      await c.player.locator(CARD).first().click();
      const row = `${PLAYER_APP} .gathering-task-row[data-task-id="${TASK}"] .gathering-task-summary`;
      await expectState(c.player, row, 'the task row');
      await c.player.locator(row).first().click();
      await expectState(c.player, LINE, "the task's marsh line");
      const line = await c.player.evaluate(biomeLine, { line: LINE, root: PLAYER_APP, term: TERM });
      const facts = { terms, line };
      const note = expectFacts(
        facts,
        {
          'the saved task holds marsh’s Roll as typed, and no DC shift':
            JSON.stringify(terms) ===
            JSON.stringify([{ biomeId: MARSH, formula: TERM, dcShift: null }]),
          'the player’s inspector names marsh as a bonus':
            line.effect === 'helps' && line.text === `${MARSH_NAME} · bonus`,
          'the player’s app shows no expression': line.expression === false,
        },
        'a biome term written in the editor'
      );
      return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
    });
  },
};

export const BIOME_TERM_EDITOR_ROWS = Object.freeze([biomeEditorRow]);
