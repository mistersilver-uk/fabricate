/**
 * GA96: Scrape Ridge Moss consumes one Wild Herb on each attempt, under GA65's check no roll can
 * pass. The GM gathers once holding two: the run fails and, read after a reload, one herb is left
 * and the history entry names the one consumed. With none left the start is refused as Missing
 * materials (`CONSUMED_BLOCKED`) and the stamina pool and node count are as before. Made timed, a start takes the last
 * herb and a cancel gives nothing back. The failed run's chat card lists the one herb under
 * Consumed and names the check as its reason. The Journal lists the one herb each run used up, and the
 * stamina the cancelled run's start spent. A last timed start loses its place before it ends: the
 * place leaves the stored places, as an import without it leaves them, because the module's own
 * delete removes the place's runs with it and a deleted task alone leaves the run its start
 * snapshot. Advanced, the run is closed by Fabricate, and after a reload the player's Journal
 * lists it once as closed by Fabricate, with the stamina, node and herb its start spent. The row
 * puts back the settings, whole, the actor and the chat it changed, after it is recorded.
 */

import { chatFactsOf } from './chatFactsProbe.mjs';
import {
  captureFailureCosts,
  failOnce,
  restoreFailureCosts,
  storeFailureCosts,
} from './failureCostRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { journalFactsOf } from './journalFactsProbe.mjs';
import { expectFacts } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const HERB_TASK = 'parity-gather-herbs';
const COST = 4;
const POOL = 10;
const NODES = 3;

/** In-page: the task consumes one herb, timed when `hours`; the actor holds `held` herbs. */
export async function storeConsumed({
  systemId,
  taskId,
  herbTaskId,
  actorId,
  herbId,
  held,
  hours,
}) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const tasks = config.systems[systemId].tasks;
  const componentId = tasks.find((task) => task.id === herbTaskId).dropRows[0].componentId;
  const match = { type: 'component', componentId };
  const time = { minutes: 0, hours, days: 0, months: 0, years: 0 };
  config.systems[systemId].tasks = tasks.map((task) =>
    task.id === taskId
      ? {
          ...task,
          consumedRequirements: [{ options: [{ quantity: 1, match }] }],
          ...(hours > 0 && { timeRequirement: time }),
        }
      : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
  const actor = game.actors.get(actorId);
  const herbs = actor.items.filter((item) => item.getFlag('fabricate', 'parityHerb'));
  if (herbs.length > 0)
    await actor.deleteEmbeddedDocuments(
      'Item',
      herbs.map((item) => item.id)
    );
  if (held === 0) return;
  const data = { ...game.items.get(herbId).toObject(), system: { quantity: held } };
  foundry.utils.setProperty(data, 'flags.fabricate.parityHerb', true);
  await actor.createEmbeddedDocuments('Item', [data]);
}

/** In-page: the herbs the actor holds, and the named run's stored status and consumed count. The
 * run is read by id, as a reload orders runs that ended at one world time by their ids. */
export function herbFacts({ actorId, runId }) {
  const actor = game.actors.get(actorId);
  const herbs = actor.items
    .filter((item) => item.getFlag('fabricate', 'parityHerb'))
    .reduce((sum, item) => sum + Number(item.system?.quantity ?? 0), 0);
  const history = game.fabricate.getGatheringRunManager().getRunHistory(actor);
  const run = history.find((entry) => entry.id === runId);
  const consumed = run?.economyEvidence?.consumed?.items ?? [];
  return {
    herbs,
    status: run?.status ?? null,
    consumed: consumed.reduce((sum, entry) => sum + Number(entry.quantity), 0),
  };
}

/** In-page: a timed start, then its cancel through the Journal command; answers whether the
 * start was accepted and found waiting, and what the cancel answered, which only a failure
 * message reads: the cancel is judged by what it stored. */
export async function startThenCancel({ actorId, environmentId, taskId }) {
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const started = await game.fabricate.startGatheringAttempt({
    rememberedActorId: actorId,
    environmentId,
    taskId,
  });
  const actor = game.actors.get(actorId);
  const runs = game.fabricate.getGatheringRunManager().getActiveRuns(actor);
  const run = runs.find((entry) => entry.taskId === taskId) ?? null;
  let answer = null;
  if (run) {
    answer = await game.fabricate.executeJournalRunCommand(
      {
        actorUuid: actor.uuid,
        runType: 'gathering',
        runId: run.id,
        expectedRevision: run.runRevision,
        action: 'cancel',
        payload: {},
      },
      { interactive: false }
    );
  }
  return {
    started: started?.accepted === true,
    waiting: run !== null,
    runId: run?.id ?? null,
    answer,
  };
}

/** In-page: the stored places, whole, to put back. */
export function storedPlaces() {
  return foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringEnvironments'));
}

/** In-page: put the stored places back as they were. */
export async function putPlaces(places) {
  await game.settings.set('fabricate', 'gatheringEnvironments', places);
}

/** In-page: a timed start; its place then leaves the stored places, the clock passes the run's
 * time, and the Journal command advances it. Answers the run's id and what the command answered. */
export async function startThenLosePlace({ actorId, environmentId, taskId, seconds }) {
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const started = await game.fabricate.startGatheringAttempt({
    rememberedActorId: actorId,
    environmentId,
    taskId,
  });
  const actor = game.actors.get(actorId);
  const runs = game.fabricate.getGatheringRunManager();
  const run = runs.getActiveRuns(actor).find((entry) => entry.taskId === taskId) ?? null;
  if (!run) return { started: started?.accepted === true, waiting: false, runId: null };
  const places = game.settings.get('fabricate', 'gatheringEnvironments');
  await game.settings.set(
    'fabricate',
    'gatheringEnvironments',
    places.filter((place) => place.id !== environmentId)
  );
  await game.time.advance(seconds);
  const current = runs.getActiveRuns(actor).find((entry) => entry.id === run.id) ?? run;
  const answer = await game.fabricate.executeJournalRunCommand(
    {
      actorUuid: actor.uuid,
      runType: 'gathering',
      runId: run.id,
      expectedRevision: current.runRevision,
      action: 'execute',
      payload: {},
    },
    { interactive: false }
  );
  return { started: started?.accepted === true, waiting: true, runId: run.id, answer };
}

const consumedAttemptRow = {
  id: 'GA96',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, actorId: c.ids.actorId, taskId: TASK };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const places = await c.gm.evaluate(storedPlaces);
    const stock = (held, hours = 0) =>
      c.gm.evaluate(storeConsumed, {
        ...where,
        herbTaskId: HERB_TASK,
        herbId: SPEC.items.herb,
        held,
        hours,
      });
    const after = async () => {
      await stock(0).catch(() => {});
      await c.gm.evaluate(putPlaces, places);
      const failed = await c.gm.evaluate(restoreFailureCosts, { ...where, prior });
      if (failed.length > 0) throw new Error(`GA96 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      await c.gm.evaluate(storeFailureCosts, { ...where, cost: COST, pool: POOL, nodes: NODES });
      await stock(2);
      const attempt = { ...where, environmentId: SPEC.environmentId, nodes: NODES };
      const failed = await c.gm.evaluate(failOnce, attempt);
      const failedCard = await c.gm.evaluate(chatFactsOf, { messageIds: prior.messageIds });
      // What a fresh client reads from the stored actor, not the page's memory.
      await c.reloadGm();
      const afterFailure = await c.gm.evaluate(herbFacts, { ...where, runId: failed.runId });
      const failedJournal = await c.gm.evaluate(journalFactsOf, {
        actorId: c.ids.actorId,
        runId: failed.runId,
      });
      await stock(0);
      const refused = await c.gm.evaluate(failOnce, attempt);
      await stock(1, 1);
      const cancel = await c.gm.evaluate(startThenCancel, attempt);
      await c.reloadGm();
      const afterCancel = await c.gm.evaluate(herbFacts, { ...where, runId: cancel.runId });
      const cancelJournal = await c.gm.evaluate(journalFactsOf, {
        actorId: c.ids.actorId,
        runId: cancel.runId,
      });
      await stock(1, 1);
      const closed = await c.gm.evaluate(startThenLosePlace, { ...attempt, seconds: 2 * 3600 });
      await c.gm.evaluate(putPlaces, places);
      await c.reloadGm();
      await c.reloadPlayer();
      const closedJournal = await c.player.evaluate(journalFactsOf, {
        actorId: c.ids.actorId,
        runId: closed.runId,
      });
      const note = expectFacts(
        {
          failed,
          failedCard,
          afterFailure,
          failedJournal,
          refused,
          cancel,
          afterCancel,
          cancelJournal,
          closed,
          closedJournal,
        },
        {
          'holding two herbs, the attempt is accepted and fails':
            failed.accepted && failed.status === 'failed',
          'after a reload one herb is left and the failed run names the one consumed':
            afterFailure.herbs === 1 &&
            afterFailure.status === 'failed' &&
            afterFailure.consumed === 1,
          'holding none, the start is refused as Missing materials':
            refused.accepted === false && refused.code === 'CONSUMED_BLOCKED',
          'and the stamina pool and node count are as before':
            refused.after.pool === refused.before.pool &&
            refused.after.node === refused.before.node,
          'a timed start is accepted and waits': cancel.started && cancel.waiting,
          'after a reload the cancel gave nothing back and names the herb consumed':
            afterCancel.herbs === 0 &&
            afterCancel.status === 'cancelled' &&
            afterCancel.consumed === 1,
          "the failed run's chat card lists the herb under Consumed, once, beside its reason":
            failedCard.found && failedCard.consumed.length === 1 && failedCard.reason === 'check',
          'and its text holds no "undefined" or unfilled slot': failedCard.unfilled === false,
          'the Journal lists the herb the failed run used up, once':
            failedJournal.facts?.usedUp === 1,
          'and the herb the cancelled run used up, once, with the stamina its start spent':
            cancelJournal.facts?.usedUp === 1 && cancelJournal.facts?.stamina === COST,
          'a timed start whose place is lost is accepted and waits':
            closed.started && closed.waiting,
          "after a reload the player's Journal lists it once, closed by Fabricate":
            closedJournal.entries === 1 &&
            closedJournal.status === 'cancelled' &&
            closedJournal.cleared === true,
          'with the stamina, node and herb its start spent':
            closedJournal.facts?.stamina === COST &&
            closedJournal.facts?.node === 1 &&
            closedJournal.facts?.usedUp === 1,
        },
        'a task that consumes a herb on each attempt'
      );
      return { page: c.gm, root: '#sidebar', size: null, note };
    });
  },
};

export const CONSUMED_ROWS = Object.freeze([consumedAttemptRow]);
