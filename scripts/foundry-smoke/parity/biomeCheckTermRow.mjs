/**
 * GA125: a gathering task's biome check term on real Foundry, over Wildwood stored Simple with
 * Scrape Ridge Moss in Mossback Glade. The check always totals 10 against DC 12, and the task's
 * marsh row rolls `1d1 + 2`, so the term is worth exactly 3. The task lists marsh and glade, so
 * the place lists it either way; the GM starts it for the dnd5e character twice, the place first
 * carrying glade alone and then marsh too.
 *
 * - Without marsh the check rolls its own formula alone and fails, and no biome roll is made.
 * - With marsh the term is rolled once, its total is appended to the check's formula as one
 *   `Biome` term, the check totals 13 and passes, and the attempt posts no more chat messages
 *   than the attempt without it.
 * - The check made roll-under against 9 fails without marsh, and with it passes: the term raises
 *   the target to 12 and leaves the formula alone.
 *
 * The row captures every system, the gathering config, the places, the actor's items the attempts
 * add to and the chat log, and puts them back with the manager closed.
 */

import { heldItems, restoreHeldItems } from './d100FailureAwardRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import {
  closeApplication,
  MANAGER,
  openPlayerApp,
  PLAYER_APP,
  PLAYER_SIZE,
  selectWorkpiece,
} from './nav.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { unwatchRolls, watchRolls } from './routedTryRollRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const MARSH = 'parity-biome-marsh';
const GLADE = 'parity-biome-glade';
const TERM = '1d1 + 2';
const UNDER = Object.freeze({ product: 'sum', direction: 'under', target: { source: 'fixed' } });

/**
 * In-page (GM): store `systemId` Simple, its check `1d1 + 9` against `dc` with `evaluation`, and
 * `taskId` listing marsh and glade with a marsh term of `term`, its one set awarding the system's
 * first component. Answers that component's name.
 */
export async function storeBiomeTermWorld({ systemId, taskId, dc, evaluation = null, term }) {
  const systems = foundry.utils.deepClone(game.settings.get('fabricate', 'craftingSystems'));
  const system = systems.find((entry) => entry.id === systemId);
  const [component] = system.components;
  system.gatheringCraftingCheck = {
    ...system.gatheringCraftingCheck,
    enabled: true,
    simple: {
      rollFormula: '1d1 + 9',
      dc,
      thresholdMode: 'meet',
      dcScope: 'task',
      ...(evaluation && { evaluation }),
    },
  };
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.resolutionMode = 'simple';
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? {
          ...task,
          enabled: true,
          biomes: ['parity-biome-marsh', 'parity-biome-glade'],
          biomeCheckTerms: [{ biomeId: 'parity-biome-marsh', formula: term, dcShift: null }],
          resultGroups: [
            {
              id: `${taskId}-found`,
              name: '',
              results: [{ id: `${taskId}-moss`, componentId: component.id, quantity: 1 }],
            },
          ],
          timeRequirement: { minutes: 0, hours: 0, days: 0, months: 0, years: 0 },
        }
      : task
  );
  await game.settings.set('fabricate', 'craftingSystems', systems);
  await game.settings.set('fabricate', 'gatheringConfig', config);
  return component.name;
}

/** In-page (GM): the stored places, whole, which the row puts back. */
export function storedPlaces() {
  return foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringEnvironments'));
}

/** In-page (GM): store `places` whole. */
export async function putPlaces({ places }) {
  await game.settings.set('fabricate', 'gatheringEnvironments', places);
}

/** In-page (GM): store `biomes` as the biomes `environmentId` carries. */
export async function storePlaceBiomes({ environmentId, biomes }) {
  const places = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringEnvironments'));
  const list = Array.isArray(places) ? places : Object.values(places ?? {});
  const place = list.find((entry) => entry?.id === environmentId);
  place.biomes = biomes;
  place.biome = biomes[0] ?? '';
  await game.settings.set('fabricate', 'gatheringEnvironments', places);
}

/** In-page (GM): start `taskId` once for `actorId`; answers the new run's id and status and the
 * chat messages it posted. */
export async function gatherOnce({ actorId, environmentId, taskId }) {
  const actor = game.actors.get(actorId);
  const runs = game.fabricate.getGatheringRunManager();
  const seen = new Set(runs.getRunHistory(actor).map((record) => record.id));
  const messages = game.messages.contents.length;
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const started = await game.fabricate.startGatheringAttempt({
    rememberedActorId: actorId,
    environmentId,
    taskId,
  });
  const record = runs.getRunHistory(actor).find((entry) => !seen.has(entry.id)) ?? null;
  return {
    accepted: started?.accepted === true,
    code: started?.blockedReasons?.[0]?.code ?? started?.code ?? null,
    runId: record?.id ?? null,
    status: record?.status ?? null,
    posted: game.messages.contents.length - messages,
  };
}

/** One attempt with the place carrying `biomes`: the run and the rolls Foundry evaluated. */
async function attempt(c, where, biomes) {
  await c.gm.evaluate(storePlaceBiomes, { environmentId: where.environmentId, biomes });
  await c.gm.evaluate(watchRolls);
  try {
    const run = await c.gm.evaluate(gatherOnce, { actorId: c.ids.actorId, ...where });
    return { ...run, rolls: await c.gm.evaluate(unwatchRolls) };
  } catch (error) {
    await c.gm.evaluate(unwatchRolls);
    throw error;
  }
}

/** GA125's two worlds, each gathered without and with marsh. */
async function biomeAttempts(c, where) {
  const store = (dc, evaluation) =>
    c.gm.evaluate(storeBiomeTermWorld, { ...where, dc, evaluation, term: TERM });
  await store(12, null);
  const without = await attempt(c, where, [GLADE]);
  const withTerm = await attempt(c, where, [GLADE, MARSH]);
  await store(9, UNDER);
  const underWithout = await attempt(c, where, [GLADE]);
  const underWith = await attempt(c, where, [GLADE, MARSH]);
  return { without, withTerm, underWithout, underWith };
}

const termRolls = (run) => run.rolls.filter((roll) => roll.formula === TERM);
const checkRoll = (run) => run.rolls.find((roll) => roll.formula.startsWith('1d1 + 9'));

const biomeRow = {
  id: 'GA125',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, environmentId: SPEC.environmentId, taskId: TASK };
    await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
    const stored = await c.gm.evaluate(captureStored);
    const places = await c.gm.evaluate(storedPlaces);
    const actorId = c.ids.actorId;
    const name = await c.gm.evaluate(storeBiomeTermWorld, {
      ...where,
      dc: 12,
      evaluation: null,
      term: TERM,
    });
    const held = await c.gm.evaluate(heldItems, { actorId, name });
    const after = async () => {
      try {
        await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
        await c.gm.evaluate(restoreHeldItems, { actorId, name, held });
        await c.gm.evaluate(putPlaces, { places });
      } finally {
        await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
        await c.gm.evaluate(restoreStored, { stored });
        await c.reloadGm();
      }
    };
    return restoring(c, after, async () => {
      const facts = await biomeAttempts(c, where);
      const { without, withTerm, underWithout, underWith } = facts;
      const note = expectFacts(
        facts,
        {
          'every attempt was accepted': [without, withTerm, underWithout, underWith].every(
            (run) => run.accepted && run.runId
          ),
          'without marsh the check rolled its own formula alone and failed':
            termRolls(without).length === 0 &&
            checkRoll(without)?.formula === '1d1 + 9' &&
            without.status !== 'succeeded',
          'with marsh the term was rolled once': termRolls(withTerm).length === 1,
          'and its total joined the check as one Biome term, which then passed':
            checkRoll(withTerm)?.formula === '1d1 + 9 + 3[Biome]' &&
            checkRoll(withTerm)?.total === 13 &&
            withTerm.status === 'succeeded',
          'the term posted no chat message of its own': withTerm.posted === without.posted,
          'roll-under against 9, without marsh, failed': underWithout.status !== 'succeeded',
          'with marsh the raised target passed and the formula stayed the check’s own':
            underWith.status === 'succeeded' &&
            termRolls(underWith).length === 1 &&
            checkRoll(underWith)?.formula === '1d1 + 9',
        },
        "a task's biome check term"
      );
      // Every fact is read; the frame is the player's Journal on the run with marsh.
      await openPlayerApp(c.player, actorId, 'journal');
      await expectState(c.player, `${PLAYER_APP} [data-journal-state]`, 'the Journal');
      await selectWorkpiece(c.player, withTerm.runId);
      return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
    });
  },
};

export const BIOME_CHECK_TERM_ROWS = Object.freeze([biomeRow]);
