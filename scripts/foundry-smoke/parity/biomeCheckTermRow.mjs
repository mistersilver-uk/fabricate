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
 * - Stored Routed relative against DC 12, the marsh row a DC shift of -2 alone: without marsh the
 *   Yield tier is missed and the run fails, and with it the DC is 10 and the run succeeds, with no
 *   biome roll made.
 * - The player then starts the opaque blind place Marsh Hollow, which draws the task: the secret
 *   check rolls the term once and carries its total unlabelled, and no chat card, roll, Journal
 *   text or flag the player reads holds the biome or its expression.
 *
 * The row captures every system, the gathering config, the places, the actor's items the attempts
 * add to and the chat log, and puts them back with the manager closed.
 */

import { createBlindPlace } from './blindGatheringRow.mjs';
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
const BLIND = Object.freeze({
  id: 'parity-blind-marsh',
  name: 'Marsh Hollow',
  taskIds: [TASK],
  events: [],
});
const PROMPT = `${PLAYER_APP} [data-roll-prompt]`;
const CARD = (id) => `${PLAYER_APP} .gathering-env-card[data-environment-id="${id}"]`;
/** What no surface a player reads may hold: the biome's id and the expression. */
const SECRETS = Object.freeze([MARSH, TERM]);
/** A blind place's secrets also hold the biome's displayed name, which a clear place shows. */
const BLIND_SECRETS = Object.freeze([...SECRETS, 'Parity Biome Marsh']);
const TIERS = Object.freeze([
  { id: 'parity-tier-yield', name: 'Yield', success: true, dc: 0 },
  { id: 'parity-tier-ruin', name: 'Ruined', success: false, dc: -10 },
]);

/** The stored check of `mode`: `1d1 + 9` against `dc`, Routed with relative tiers. */
function checkSlot(mode, dc, evaluation) {
  const own = { rollFormula: '1d1 + 9', dc, thresholdMode: 'meet', dcScope: 'task' };
  const slot = { ...own, ...(evaluation && { evaluation }) };
  return mode === 'routed'
    ? { routed: { ...slot, type: 'relative', relativeOutcomes: TIERS } }
    : { simple: slot };
}

/**
 * In-page (GM): store `systemId` in `mode` with its check `slots` (see `checkSlot`), and
 * `taskId` listing marsh and glade with a marsh row of `term` and `shift`, its set awarding the
 * system's first component, named Yield under Routed. Answers that component's name.
 */
export async function storeBiomeTermWorld({
  systemId,
  taskId,
  term = null,
  shift = null,
  mode = 'simple',
  slots,
}) {
  const systems = foundry.utils.deepClone(game.settings.get('fabricate', 'craftingSystems'));
  const system = systems.find((entry) => entry.id === systemId);
  const [component] = system.components;
  system.gatheringCraftingCheck = { ...system.gatheringCraftingCheck, enabled: true, ...slots };
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  slice.resolutionMode = mode;
  const found = {
    id: `${taskId}-found`,
    name: mode === 'routed' ? 'Yield' : '',
    ...(mode === 'routed' && { checkOutcomeIds: ['parity-tier-yield'] }),
    results: [{ id: `${taskId}-moss`, componentId: component.id, quantity: 1 }],
  };
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? {
          ...task,
          enabled: true,
          biomes: ['parity-biome-marsh', 'parity-biome-glade'],
          biomeCheckTerms: [{ biomeId: 'parity-biome-marsh', formula: term, dcShift: shift }],
          resultGroups: [found],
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

/** In-page (GM): the newest run in `actorId`'s history not in `seen`, as `{ id, status }`. */
export function newestRun({ actorId, seen }) {
  const known = new Set(seen);
  const runs = game.fabricate.getGatheringRunManager().getRunHistory(game.actors.get(actorId));
  const run = runs.find((entry) => !known.has(entry.id));
  return run ? { id: run.id, status: run.status } : null;
}

/** In-page (GM): the ids of `actorId`'s runs so far. */
export function runIds({ actorId }) {
  const runs = game.fabricate.getGatheringRunManager().getRunHistory(game.actors.get(actorId));
  return runs.map((entry) => entry.id);
}

/**
 * In-page (player): which of `secrets` the player's realm holds in the open app's text, the chat
 * cards it can read (content, flavor and roll formulas) and the actor's flags.
 */
export function playerHolds({ actorId, secrets, root }) {
  const chat = game.messages.contents
    .flatMap((message) =>
      message.visible === false
        ? []
        : [message.content, message.flavor, ...(message.rolls ?? []).map((roll) => roll.formula)]
    )
    .join('\n');
  const text = document.querySelector(root)?.textContent ?? '';
  const flags = JSON.stringify(game.actors.get(actorId)?.flags ?? {});
  const held = (source) => secrets.filter((secret) => source.includes(secret));
  return { app: held(text), chat: held(chat), flags: held(flags) };
}

const store = (c, where, values) =>
  c.gm.evaluate(storeBiomeTermWorld, {
    ...where,
    ...values,
    slots: checkSlot(values.mode ?? 'simple', values.dc, values.evaluation ?? null),
  });

/** GA125's three worlds, each gathered without and with marsh. */
async function biomeAttempts(c, where) {
  await store(c, where, { dc: 12, term: TERM });
  const without = await attempt(c, where, [GLADE]);
  const withTerm = await attempt(c, where, [GLADE, MARSH]);
  await store(c, where, { dc: 9, evaluation: UNDER, term: TERM });
  const underWithout = await attempt(c, where, [GLADE]);
  const underWith = await attempt(c, where, [GLADE, MARSH]);
  await store(c, where, { dc: 12, shift: -2, mode: 'routed' });
  const routedWithout = await attempt(c, where, [GLADE]);
  const routedWith = await attempt(c, where, [GLADE, MARSH]);
  return { without, withTerm, underWithout, underWith, routedWithout, routedWith };
}

/** The player starts the blind place, which draws the task, and rolls its secret prompt. */
async function blindAttempt(c, where) {
  await store(c, where, { dc: 12, term: TERM });
  await c.gm.evaluate(createBlindPlace, { systemId: where.systemId, place: BLIND });
  await c.gm.evaluate(storePlaceBiomes, { environmentId: BLIND.id, biomes: [MARSH] });
  const actorId = c.ids.actorId;
  const seen = await c.gm.evaluate(runIds, { actorId });
  await c.gm.evaluate(watchRolls);
  try {
    await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
    await openPlayerApp(c.player, actorId, 'gathering');
    await expectState(c.player, CARD(BLIND.id), 'the blind place');
    await c.player.locator(CARD(BLIND.id)).first().click();
    await c.player.locator(`${PLAYER_APP} [data-gathering-blind-attempt]`).first().click();
    await expectState(c.player, PROMPT, 'the roll prompt');
    const prompt = await c.player.evaluate(
      (root) => document.querySelector(root)?.textContent ?? '',
      PROMPT
    );
    await c.player.locator(`${PROMPT} button[type="submit"]`).first().click();
    await c.gm.waitForFunction(newestRun, { actorId, seen }, { timeout: 30_000 });
    const run = await c.gm.evaluate(newestRun, { actorId, seen });
    const rolls = await c.gm.evaluate(unwatchRolls);
    return { ...run, rolls, prompt: BLIND_SECRETS.filter((secret) => prompt.includes(secret)) };
  } catch (error) {
    await c.gm.evaluate(unwatchRolls);
    throw error;
  }
}

const termRolls = (run) => run.rolls.filter((roll) => roll.formula === TERM);
const checkRoll = (run) => run.rolls.find((roll) => roll.formula.startsWith('1d1 + 9'));
const holdsNone = (held) => Object.values(held ?? {}).every((list) => list.length === 0);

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
    const name = await store(c, where, { dc: 12, term: TERM });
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
      const attempts = await biomeAttempts(c, where);
      const blind = await blindAttempt(c, where);
      // The player's Journal on the run with marsh, which is the frame.
      const { withTerm } = attempts;
      await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
      await openPlayerApp(c.player, actorId, 'journal');
      await expectState(c.player, `${PLAYER_APP} [data-journal-state]`, 'the Journal');
      await selectWorkpiece(c.player, withTerm.runId);
      const read = { actorId, secrets: SECRETS, root: PLAYER_APP };
      const journal = await c.player.evaluate(playerHolds, read);
      await selectWorkpiece(c.player, blind.id);
      const blindRead = { ...read, secrets: BLIND_SECRETS };
      const blindJournal = await c.player.evaluate(playerHolds, blindRead);
      await selectWorkpiece(c.player, withTerm.runId);
      const facts = { ...attempts, blind, journal, blindJournal };
      const note = expectFacts(facts, biomeFacts(facts), "a task's biome check term");
      return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
    });
  },
};

/** Every fact GA125 asserts, by its sentence. */
function biomeFacts({
  without,
  withTerm,
  underWithout,
  underWith,
  routedWithout,
  routedWith,
  ...rest
}) {
  const { blind, journal, blindJournal } = rest;
  const runs = [without, withTerm, underWithout, underWith, routedWithout, routedWith];
  return {
    'every attempt was accepted': runs.every((run) => run.accepted && run.runId),
    'without marsh the check rolled its own formula alone and failed':
      termRolls(without).length === 0 &&
      checkRoll(without)?.formula === '1d1 + 9' &&
      without.status === 'failed',
    'with marsh the term was rolled once': termRolls(withTerm).length === 1,
    'and its total joined the check as one Biome term, which then passed':
      checkRoll(withTerm)?.formula === '1d1 + 9 + 3[Biome]' &&
      checkRoll(withTerm)?.total === 13 &&
      withTerm.status === 'succeeded',
    'the term posted no chat message of its own': withTerm.posted === without.posted,
    'roll-under against 9, without marsh, failed': underWithout.status === 'failed',
    'with marsh the raised target passed and the formula stayed the check’s own':
      underWith.status === 'succeeded' &&
      termRolls(underWith).length === 1 &&
      checkRoll(underWith)?.formula === '1d1 + 9',
    'Routed relative without marsh missed Yield at DC 12 and failed':
      routedWithout.status === 'failed' && checkRoll(routedWithout)?.total === 10,
    'with marsh the DC shift of -2 reached Yield, with no biome roll':
      routedWith.status === 'succeeded' &&
      termRolls(routedWith).length === 0 &&
      checkRoll(routedWith)?.formula === '1d1 + 9',
    'the player’s Journal and chat hold neither the biome’s id nor its expression':
      holdsNone(journal),
    'the blind place drew the task and its secret check rolled the term once, unlabelled':
      Boolean(blind.id) &&
      termRolls(blind).length === 1 &&
      checkRoll(blind)?.formula === '1d1 + 9 + 3',
    'the blind prompt named no biome and no expression': blind.prompt.length === 0,
    'no chat card, Journal text or flag the player reads names the blind place’s biome':
      holdsNone(blindJournal),
  };
}

export const BIOME_CHECK_TERM_ROWS = Object.freeze([biomeRow]);
