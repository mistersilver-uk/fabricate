/**
 * GA105: Scrape Ridge Moss consumes one Wild Herb on each attempt, as in GA96. The gatherer holds
 * none, and a companion the GM made for the row holds two and is named as a Component Source.
 * The GM gathers once: read after a reload, the companion holds one herb, the gatherer's items are
 * as before, and the run names the companion among its sources and its herb as the one consumed.
 * The row puts back the setting, the actor and the stamina it changed, and deletes the companion.
 */

import { storeConsumed } from './consumedRow.mjs';
import { captureFailureCosts, restoreFailureCosts, storeFailureCosts } from './failureCostRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { expectFacts } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const HERB_TASK = 'parity-gather-herbs';
const COMPANION = 'Parity Companion';

/** In-page: a companion of the gatherer's type holding `held` herbs; answers its id and uuid. */
export async function makeCompanion({ actorId, herbId, held, name }) {
  const gatherer = game.actors.get(actorId);
  const [companion] = await Actor.createDocuments([{ name, type: gatherer.type }]);
  const data = { ...game.items.get(herbId).toObject(), system: { quantity: held } };
  foundry.utils.setProperty(data, 'flags.fabricate.parityHerb', true);
  await companion.createEmbeddedDocuments('Item', [data]);
  return { id: companion.id, uuid: companion.uuid };
}

/** In-page: deletes every actor the row made, found by name, so a failed row leaves none. */
export async function dropCompanions({ name }) {
  const ids = game.actors.filter((actor) => actor.name === name).map((actor) => actor.id);
  if (ids.length > 0) await Actor.deleteDocuments(ids);
}

/** In-page: each item the actor holds, as `id:quantity`, sorted. */
export function stockOf({ actorId }) {
  return game.actors
    .get(actorId)
    .items.map((item) => `${item.id}:${Number(item.system?.quantity ?? 0)}`)
    .toSorted((a, b) => a.localeCompare(b));
}

/** In-page: a start naming the gatherer and the companion as Component Sources. */
export async function gatherWithCompanion({ actorId, companionId, environmentId, taskId }) {
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const started = await game.fabricate.startGatheringAttempt({
    rememberedActorId: actorId,
    environmentId,
    taskId,
    componentSourceActorIds: [actorId, companionId],
  });
  return { accepted: started?.accepted === true, code: started?.code ?? null };
}

/** In-page: the companion's herbs, and the sources and consumed items of the run that
 * names it: the companion is new, so only one can. */
export function companionFacts({ actorId, companionId }) {
  const companion = game.actors.get(companionId);
  const herbs = companion.items
    .filter((item) => item.getFlag('fabricate', 'parityHerb'))
    .reduce((sum, item) => sum + Number(item.system?.quantity ?? 0), 0);
  const history = game.fabricate.getGatheringRunManager().getRunHistory(game.actors.get(actorId));
  const run = history.find((entry) => entry.componentSourceActorUuids?.includes(companion.uuid));
  const consumed = run?.economyEvidence?.consumed?.items ?? [];
  return {
    herbs,
    sources: run?.componentSourceActorUuids ?? [],
    consumedFrom: consumed.map((entry) => String(entry.itemUuid ?? '')),
    consumed: consumed.reduce((sum, entry) => sum + Number(entry.quantity), 0),
  };
}

const companionPaysRow = {
  id: 'GA105',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const where = { systemId, actorId: c.ids.actorId, taskId: TASK };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const stock = (held) =>
      c.gm.evaluate(storeConsumed, {
        ...where,
        herbTaskId: HERB_TASK,
        herbId: SPEC.items.herb,
        held,
        hours: 0,
      });
    const after = async () => {
      await c.gm.evaluate(dropCompanions, { name: COMPANION }).catch(() => {});
      await stock(0).catch(() => {});
      const failed = await c.gm.evaluate(restoreFailureCosts, { ...where, prior });
      if (failed.length > 0) throw new Error(`GA105 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      await c.gm.evaluate(storeFailureCosts, { ...where, cost: 4, pool: 10, nodes: 3 });
      await stock(0);
      const companion = await c.gm.evaluate(makeCompanion, {
        actorId: c.ids.actorId,
        herbId: SPEC.items.herb,
        held: 2,
        name: COMPANION,
      });
      const before = await c.gm.evaluate(stockOf, where);
      const gathered = await c.gm.evaluate(gatherWithCompanion, {
        ...where,
        companionId: companion.id,
        environmentId: SPEC.environmentId,
      });
      // What a fresh client reads from the stored actors, not the page's memory.
      await c.reloadGm();
      const afterGather = await c.gm.evaluate(stockOf, where);
      const facts = await c.gm.evaluate(companionFacts, { ...where, companionId: companion.id });
      const note = expectFacts(
        { gathered, before, afterGather, facts },
        {
          'the start naming the companion is accepted': gathered.accepted,
          'after a reload the companion holds one herb of its two': facts.herbs === 1,
          "the gatherer's items are as before": before.join(',') === afterGather.join(','),
          'the run names the companion among its sources': facts.sources.includes(companion.uuid),
          "and the one herb it consumed is the companion's":
            facts.consumed === 1 &&
            facts.consumedFrom.every((uuid) => uuid.startsWith(`${companion.uuid}.`)),
        },
        "a companion's herb pays for a task the gatherer cannot"
      );
      return { page: c.gm, root: '#sidebar', size: null, note };
    });
  },
};

export const COMPANION_ROWS = Object.freeze([companionPaysRow]);
