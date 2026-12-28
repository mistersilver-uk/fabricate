/**
 * GA101: a failed d100 attempt forces the event its task ties to failure, on real Foundry.
 * Wildwood stores d100 with a natural 1 failing the attempt, Scrape Ridge Moss keeps GA100's
 * Failure set, and it ties a 0% event to its failure as `forced`. The GM gathers twice: pinned to
 * a natural 1 the run fails, the event happens and the stored run marks it `forcedBy: 'failure'`,
 * the Failure set still awarded; pinned to a 100 the run passes and no event happens. Neither
 * public hook says the event was forced, and after a reload the player's listing carries no tie.
 * The player's Journal names the event and the natural 1 with no forced mark; the GM's keeps it.
 * The frame is the chat log. The row puts back all it changed, the actor's items included, and
 * deletes the cards it posted.
 */

import { storeD100FailureSet } from './d100FailureAwardRow.mjs';
import { captureFailureCosts, chatLog, restoreFailureCosts } from './failureCostRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { causeNamesNoTrigger, journalFactsOf } from './journalFactsProbe.mjs';
import { expectFacts } from './rowState.mjs';
import { awaitRunSettled } from './upgradeProbes.mjs';

const TASK = 'parity-gather-moss';
const SOURCE = 'parity-gather-frond';
const FAILURE_SET = 'parity-moss-failure';
const AMBUSH = Object.freeze({ id: 'parity-event-ambush', name: 'Ambush' });
const MARKS = ['forcedBy', 'failureChance', 'failureEvents'];

/**
 * In-page (GM): add `event` at 0% to `systemId`'s events, compose it into `environmentId`, and
 * tie it to `taskId`'s failure as `forced`.
 */
export async function tieEventToFailure({ systemId, environmentId, taskId, event }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  const entry = { ...event, description: `${event.name}.`, enabled: true, dropRate: 0 };
  slice.events = [...(slice.events ?? []), { ...entry, craftingSystemId: systemId }];
  const tie = { id: `failure-${event.id}`, eventId: event.id, mode: 'forced' };
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId ? { ...task, failureEvents: [tie] } : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
  const places = game.fabricate.getGatheringEnvironmentStore();
  // Mossback Glade composes by hand, so its enabled list is what holds the event.
  const enabledEventIds = [...(places.get(environmentId)?.enabledEventIds ?? []), event.id];
  await places.update(environmentId, { enabledEventIds });
}

/**
 * In-page (GM): gather `taskId` once for `actorId` with every Foundry die read from `uniform`, and
 * record each public gathering hook's JSON; answers acceptance, the new run's id and the hooks.
 * Each event throws its own d100 from `Math.random`, which 0.495 pins to a 50.
 */
export async function gatherPinned({ actorId, environmentId, taskId, uniform }) {
  const actor = game.actors.get(actorId);
  const runs = game.fabricate.getGatheringRunManager();
  const seen = new Set(runs.getRunHistory(actor).map((record) => record.id));
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const hooks = [];
  const names = ['fabricate.gathering.attemptCompleted', 'fabricate.gathering.eventTriggered'];
  const heard = (payload) => {
    hooks.push(JSON.stringify(payload));
  };
  const ids = names.map((name) => [name, Hooks.on(name, heard)]);
  CONFIG.Dice.parityOriginal ??= CONFIG.Dice.randomUniform;
  CONFIG.Dice.randomUniform = () => uniform;
  const eventRandom = Math.random;
  Math.random = () => 0.495;
  let started;
  try {
    started = await game.fabricate.startGatheringAttempt({
      rememberedActorId: actorId,
      environmentId,
      taskId,
    });
  } finally {
    CONFIG.Dice.randomUniform = CONFIG.Dice.parityOriginal;
    Math.random = eventRandom;
    for (const [name, id] of ids) Hooks.off(name, id);
  }
  const record = runs.getRunHistory(actor).find((entry) => !seen.has(entry.id)) ?? null;
  return { accepted: started?.accepted === true, runId: record?.id ?? null, hooks };
}

/** In-page: each stored run's events of `runIds`, as `{ id, forced, forcedBy }`. */
export function storedRunEvents({ actorId, runIds }) {
  const runs = game.fabricate.getGatheringRunManager();
  const actor = game.actors.get(actorId);
  return runIds.map((runId) =>
    (runs.getRun(actor, runId)?.checkResult?.events ?? []).map((event) => ({
      id: event?.id ?? null,
      forced: event?.forced === true,
      forcedBy: event?.forcedBy ?? null,
    }))
  );
}

/** In-page: every item `actorId` holds, as `[id, quantity]`. */
export function actorItemCounts({ actorId }) {
  return game.actors.get(actorId).items.map((item) => [item.id, item.system?.quantity ?? null]);
}

/** In-page: delete the items `held` does not list and set the rest back to their quantity. */
export async function restoreActorItems({ actorId, held }) {
  const actor = game.actors.get(actorId);
  const kept = new Map(held);
  const made = actor.items.filter((item) => !kept.has(item.id)).map((item) => item.id);
  if (made.length > 0) await actor.deleteEmbeddedDocuments('Item', made);
  const changed = actor.items
    .filter((item) => (item.system?.quantity ?? null) !== kept.get(item.id))
    .map((item) => ({ _id: item.id, 'system.quantity': kept.get(item.id) }));
  if (changed.length > 0) await actor.updateEmbeddedDocuments('Item', changed);
}

/** In-page: which of `marks` this page's own gathering listing for `actorId` holds. */
export async function listingMarks({ actorId, taskId, marks }) {
  const listing = await game.fabricate.listGatheringForActor({ rememberedActorId: actorId });
  const json = JSON.stringify(listing ?? {});
  return { listed: json.includes(taskId), marks: marks.filter((mark) => json.includes(mark)) };
}

const d100FailureEventsRow = {
  id: 'GA101',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    const where = { systemId, actorId, taskId: TASK };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const held = await c.gm.evaluate(actorItemCounts, { actorId });
    const after = async () => {
      const failed = [];
      try {
        await c.gm.evaluate(restoreActorItems, { actorId, held });
      } catch (error) {
        failed.push(`items: ${error?.message ?? error}`);
      }
      failed.push(...(await c.gm.evaluate(restoreFailureCosts, { ...where, prior })));
      if (failed.length > 0) throw new Error(`GA101 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      const environmentId = SPEC.environmentId;
      await c.gm.evaluate(storeD100FailureSet, {
        ...where,
        sourceId: SOURCE,
        setId: FAILURE_SET,
        policy: 'perRecord',
      });
      await c.gm.evaluate(tieEventToFailure, {
        systemId,
        environmentId,
        taskId: TASK,
        event: AMBUSH,
      });
      const gather = (uniform) =>
        c.gm.evaluate(gatherPinned, { actorId, environmentId, taskId: TASK, uniform });
      // Foundry rolls `ceil((1 - u) * faces)`: 0.999 is a natural 1, 0.001 a 100.
      const failed = await gather(0.999);
      const passed = await gather(0.001);
      const runIds = [failed.runId, passed.runId];
      const settled = [];
      for (const runId of runIds) {
        settled.push(await c.gm.evaluate(awaitRunSettled, { actorId, runId, turns: 120 }));
      }
      const events = await c.gm.evaluate(storedRunEvents, { actorId, runIds });
      await c.reloadPlayer();
      const playerMarks = await c.player.evaluate(listingMarks, {
        actorId,
        taskId: TASK,
        marks: MARKS,
      });
      const journalOf = { actorId, runId: failed.runId };
      const gmJournal = await c.gm.evaluate(journalFactsOf, journalOf);
      const playerJournal = await c.player.evaluate(journalFactsOf, journalOf);
      const hookMarks = ['"forced"', ...MARKS].filter((mark) =>
        [...failed.hooks, ...passed.hooks].some((json) => json.includes(mark))
      );
      const [onFailure, onPass] = events;
      const note = expectFacts(
        { failed, passed, settled, events, playerMarks, hookMarks, gmJournal, playerJournal },
        {
          'both attempts are accepted': failed.accepted && passed.accepted,
          'the natural 1 fails and the 100 passes':
            settled[0]?.status === 'failed' && settled[1]?.status === 'succeeded',
          'the failed run forces the tied event, marked as the failure’s':
            JSON.stringify(onFailure) ===
            JSON.stringify([{ id: AMBUSH.id, forced: true, forcedBy: 'failure' }]),
          'the passing run fires no event': onPass?.length === 0,
          'the failed run still awards the Failure set': (settled[0]?.awarded ?? []).length === 1,
          'the hooks fired and say nothing of the tie':
            failed.hooks.length > 0 && hookMarks.length === 0,
          "the player's listing carries no tie after a reload":
            playerMarks.listed && playerMarks.marks.length === 0,
          "the Journal names the forced event and the natural 1, and the GM's keeps the mark":
            JSON.stringify(gmJournal.facts?.events) === JSON.stringify([AMBUSH.name]) &&
            gmJournal.facts?.cause === 'd100Natural1' &&
            gmJournal.facts?.forcedMarks === true,
          "the player's Journal names the event with no forced mark and no trigger":
            JSON.stringify(playerJournal.facts?.events) === JSON.stringify([AMBUSH.name]) &&
            playerJournal.facts?.forcedMarks === false &&
            causeNamesNoTrigger(playerJournal.facts),
        },
        'a failed d100 attempt forcing its tied event'
      );
      return chatLog(c, `Chat log: ${note}`);
    });
  },
};

export const D100_FAILURE_EVENTS_ROWS = Object.freeze([d100FailureEventsRow]);
