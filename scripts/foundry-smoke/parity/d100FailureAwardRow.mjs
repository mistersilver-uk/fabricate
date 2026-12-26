/**
 * GA100: a failed d100 attempt awards its task's Failure set, on real Foundry. Wildwood stores
 * d100 with a natural 1 failing the attempt, and Scrape Ridge Moss holds a Failure set of one
 * Icecap Frond, as a task kept from Simple. The GM gathers twice for the actor, each roll pinned to
 * a natural 1: under `perRecord` the run fails, it awards the frond once and the actor holds
 * one more; under `never` the next fails and creates nothing. Both are read again on the player's
 * client after it reloads, from the stored runs and the actor's items. Neither run fires an event,
 * so no event can add an award. The frame is the chat log.
 * The row puts back all it changed, the frond count included, and deletes the cards it posted.
 */

import { captureFailureCosts, chatLog, restoreFailureCosts } from './failureCostRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { expectFacts } from './rowState.mjs';
import { awaitRunSettled, heldCount } from './upgradeProbes.mjs';

const TASK = 'parity-gather-moss';
const SOURCE = 'parity-gather-frond';
const FAILURE_SET = 'parity-moss-failure';

/**
 * In-page (GM): Wildwood stores d100 under a natural-1 failure rule and `policy`, and `taskId`
 * holds a Failure set of one of the component that `sourceId`'s first Success result names.
 */
export async function storeD100FailureSet({ systemId, taskId, sourceId, setId, policy }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const system = csm.getSystem(systemId);
  const check = foundry.utils.deepClone(system.gatheringCraftingCheck);
  await csm.updateSystem(systemId, {
    features: { ...system.features, chatOutput: true },
    gatheringCraftingCheck: {
      ...check,
      enabled: true,
      d100: { ...check.d100, failureRule: 'natural1' },
      failureResultPolicy: policy,
    },
  });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  const source = slice.tasks.find((task) => task.id === sourceId);
  const [result] = source.resultGroups[0].results;
  const failure = {
    id: setId,
    name: 'Failure',
    role: 'failure',
    results: [{ id: `${setId}-result`, componentId: result.componentId, quantity: 1 }],
  };
  slice.resolutionMode = 'd100';
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? {
          ...task,
          resultGroups: [...(task.resultGroups ?? []).filter((g) => g.id !== setId), failure],
        }
      : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
}

/**
 * In-page (GM): gather `taskId` once for `actorId` with every die pinned to its lowest face, a
 * natural 1 on the d100; answers whether it was accepted, and the new run's id.
 */
export async function gatherOnNatural1({ actorId, environmentId, taskId }) {
  const actor = game.actors.get(actorId);
  const runs = game.fabricate.getGatheringRunManager();
  const seen = new Set(runs.getRunHistory(actor).map((record) => record.id));
  await game.fabricate.setSelectedGatheringActorId(actorId);
  // Foundry rolls `ceil((1 - u) * faces)`, so 0.999 is every die's lowest face.
  CONFIG.Dice.parityOriginal ??= CONFIG.Dice.randomUniform;
  CONFIG.Dice.randomUniform = () => 0.999;
  let started;
  try {
    started = await game.fabricate.startGatheringAttempt({
      rememberedActorId: actorId,
      environmentId,
      taskId,
    });
  } finally {
    CONFIG.Dice.randomUniform = CONFIG.Dice.parityOriginal;
  }
  const record = runs.getRunHistory(actor).find((entry) => !seen.has(entry.id)) ?? null;
  return { accepted: started?.accepted === true, runId: record?.id ?? null };
}

/** In-page (GM): set each of the actor's items named `name` back to its quantity in `held`, and
 * delete those `held` does not list. */
export async function restoreHeldItems({ actorId, name, held }) {
  const actor = game.actors.get(actorId);
  const kept = new Map(held.map((entry) => [entry.id, entry.quantity]));
  const items = actor.items.filter((item) => item.name === name);
  const made = items.filter((item) => !kept.has(item.id)).map((item) => item.id);
  if (made.length > 0) await actor.deleteEmbeddedDocuments('Item', made);
  const changed = items
    .filter((item) => kept.has(item.id) && item.system?.quantity !== kept.get(item.id))
    .map((item) => ({ _id: item.id, 'system.quantity': kept.get(item.id) }));
  if (changed.length > 0) await actor.updateEmbeddedDocuments('Item', changed);
}

/** In-page: the actor's items named `name`, each `{ id, quantity }`. */
export function heldItems({ actorId, name }) {
  return game.actors
    .get(actorId)
    .items.filter((item) => item.name === name)
    .map((item) => ({ id: item.id, quantity: item.system?.quantity ?? null }));
}

/** In-page: the ids of the events each run of `runIds` recorded, so no event's award can count. */
export function runEventIds({ actorId, runIds }) {
  const runs = game.fabricate.getGatheringRunManager();
  const actor = game.actors.get(actorId);
  return runIds.map((runId) =>
    (runs.getRun(actor, runId)?.checkResult?.events ?? []).map((event) => event?.id ?? null)
  );
}

/** Each run of `runIds` as `awaitRunSettled` reads it on `page`, then the frond count held. */
async function readAward(page, { actorId, runIds, name }) {
  const runs = [];
  for (const [index, runId] of runIds.entries()) {
    // The withheld run creates nothing, so it stores no applied receipt to wait for.
    runs.push(
      await page.evaluate(awaitRunSettled, { actorId, runId, turns: index === 0 ? 120 : 8 })
    );
  }
  return { runs, held: await page.evaluate(heldCount, { actorId, name }) };
}

const d100FailureAwardRow = {
  id: 'GA100',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    const where = { systemId, actorId, taskId: TASK };
    const name = await c.gm.evaluate((id) => game.items.get(id)?.name ?? null, SPEC.items.frond);
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const held = await c.gm.evaluate(heldItems, { actorId, name });
    const after = async () => {
      const failed = [];
      try {
        await c.gm.evaluate(restoreHeldItems, { actorId, name, held });
      } catch (error) {
        failed.push(`items: ${error?.message ?? error}`);
      }
      failed.push(...(await c.gm.evaluate(restoreFailureCosts, { ...where, prior })));
      if (failed.length > 0) throw new Error(`GA100 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      const store = (policy) =>
        c.gm.evaluate(storeD100FailureSet, {
          systemId,
          taskId: TASK,
          sourceId: SOURCE,
          setId: FAILURE_SET,
          policy,
        });
      const where100 = { actorId, environmentId: SPEC.environmentId, taskId: TASK };
      const before = await c.gm.evaluate(heldCount, { actorId, name });
      await store('perRecord');
      const awarded = await c.gm.evaluate(gatherOnNatural1, where100);
      await store('never');
      const withheld = await c.gm.evaluate(gatherOnNatural1, where100);
      const read = { actorId, name, runIds: [awarded.runId, withheld.runId] };
      const gm = await readAward(c.gm, read);
      const events = await c.gm.evaluate(runEventIds, read);
      await c.reloadPlayer();
      const player = await readAward(c.player, read);
      const [perRecord, never] = gm.runs;
      const note = expectFacts(
        { name, before, awarded, withheld, gm, player, events },
        {
          'both attempts are accepted': awarded.accepted && withheld.accepted,
          'neither run fired an event': events.every((ids) => ids.length === 0),
          'both fail on the natural 1': gm.runs.every((run) => run?.status === 'failed'),
          'under perRecord the run awards the Failure set once':
            JSON.stringify(perRecord?.awarded) === JSON.stringify([`${name} x1`]),
          'under never the run plans and awards nothing':
            never?.planned.length === 0 && (never?.awarded ?? []).length === 0,
          'the actor holds one more frond': gm.held === before + 1,
          'the player reads the same runs and count after a reload':
            JSON.stringify(player) === JSON.stringify(gm),
        },
        'a failed d100 attempt awarding its Failure set'
      );
      return chatLog(c, `Chat log: ${note}`);
    });
  },
};

export const D100_FAILURE_AWARD_ROWS = Object.freeze([d100FailureAwardRow]);
