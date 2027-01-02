/**
 * GA150 and GA151: a timed attempt whose required Tool is deleted from the library while it waits
 * (#3887). Scrape Ridge Moss costs 4 stamina, takes an hour and needs the row's Pick, which the
 * actor holds. The player starts it; the GM deletes the Pick, passes the hour and sends the command
 * the Journal's Finish sends; the run is finished by hand, so world time leaves it to that. After a
 * reload the player's Journal lists it once, closed by Fabricate, with the stamina its start spent,
 * and the pool is still 4 lower. GA151 does the same in a hidden place over the one task, where the
 * player's own start is stored blind, which a GM's would not be: both Journals list the generic
 * entry, with no Spent row. The frame is the player's Journal on the closed run. Each row puts back
 * the settings, the system's Tools, the actor and the chat it changed, after it is recorded.
 */

import { captureFailureCosts, restoreFailureCosts, storeFailureCosts } from './failureCostRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { journalFactsOf } from './journalFactsProbe.mjs';
import {
  closeApplication,
  openPlayerApp,
  PLAYER_APP,
  PLAYER_SIZE,
  selectWorkpiece,
} from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';

const TASK = 'parity-gather-moss';
const COST = 4;
const POOL = 10;
const NODES = 3;
const PICK = Object.freeze({ id: 'parity-refused-pick', label: 'Refused row pick' });
const HIDDEN = Object.freeze({ id: 'parity-refused-hollow', name: 'Refused Hollow' });

/**
 * In-page: register the Pick as a Tool of `systemId` over a new Item, give the actor a copy, and
 * make the task need it and take an hour; in a hidden place over the one task when `hidden`.
 * Answers the Item's id, for `removePick`.
 */
export async function storePick({ systemId, actorId, taskId, pick, hidden }) {
  const types = [...(game.documentTypes?.Item ?? [])];
  const type = types.includes('loot') ? 'loot' : types.find((entry) => entry !== 'base');
  const [source] = await Item.createDocuments([
    { name: pick.label, type, img: 'icons/tools/hand/pickaxe-steel-white.webp' },
  ]);
  await game.fabricate
    .getCraftingSystemManager()
    .upsertTool(
      systemId,
      { id: pick.id, label: pick.label, breakage: { mode: 'limitedUses', maxUses: null } },
      { itemUuid: source.uuid }
    );
  const held = foundry.utils.deepClone(game.items.get(source.id).toObject());
  foundry.utils.setProperty(held, 'flags.fabricate.parityRefusedPick', true);
  await game.actors.get(actorId).createEmbeddedDocuments('Item', [held]);
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const time = { minutes: 0, hours: 1, days: 0, months: 0, years: 0 };
  config.systems[systemId].tasks = config.systems[systemId].tasks.map((task) =>
    task.id === taskId ? { ...task, toolIds: [pick.id], timeRequirement: time } : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
  if (hidden) {
    await game.fabricate.getGatheringEnvironmentStore().create({
      id: hidden.id,
      craftingSystemId: systemId,
      name: hidden.name,
      description: `${hidden.name}, for the refused run row.`,
      img: 'icons/magic/nature/tree-spirit-green.webp',
      enabled: true,
      selectionMode: 'blind',
      compositionMode: 'manual',
      enabledTaskIds: [taskId],
    });
  }
  return source.id;
}

/** In-page: undo `storePick`, each step tried whatever an earlier one did; answers the steps
 * that threw. The settings themselves are `restoreFailureCosts`'s. */
export async function removePick({ systemId, actorId, pick, itemId }) {
  const failed = [];
  const step = async (name, run) => {
    try {
      await run();
    } catch (error) {
      failed.push(`${name}: ${error?.message ?? error}`);
    }
  };
  await step('tool', () => game.fabricate.getCraftingSystemManager().deleteTool(systemId, pick.id));
  const actor = game.actors.get(actorId);
  const copies = actor.items.filter((item) => item.getFlag('fabricate', 'parityRefusedPick'));
  await step('copy', () =>
    actor.deleteEmbeddedDocuments(
      'Item',
      copies.map((item) => item.id)
    )
  );
  if (itemId) await step('item', () => game.items.get(itemId)?.delete());
  return failed;
}

/** In-page (player): the timed start; a hidden place's names no task. Answers what it replied. */
export async function startAsPlayer({ actorId, environmentId, taskId }) {
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const reply = await game.fabricate.startGatheringAttempt({
    rememberedActorId: actorId,
    environmentId,
    taskId,
  });
  return {
    started: reply?.accepted === true || reply?.success === true,
    runId: reply?.runId ?? null,
    reason: reply?.reason ?? reply?.blockedReasons?.[0]?.code ?? null,
  };
}

/** In-page (GM): the gatherer's stamina in `systemId`; an untouched pool stores none and is `full`. */
export function storedPool({ systemId, actorId, full }) {
  const state = game.actors.get(actorId).getFlag('fabricate', 'gatheringState');
  return state?.stamina?.[systemId]?.current ?? full;
}

/**
 * In-page (GM): with the run `runId` waiting, the Pick deleted from the library, the clock past the
 * run's hour, then the command the Journal's Finish sends while the run still waits. Answers
 * whether it waited, whether the Finish was sent and its code, the task the run stores, and the
 * pool before and after the close.
 */
export async function deleteThenFinish({ systemId, actorId, runId, pickId }) {
  const actor = game.actors.get(actorId);
  const runs = game.fabricate.getGatheringRunManager();
  const active = () => runs.getActiveRuns(actor).find((entry) => entry.id === runId);
  const pool = () => actor.getFlag('fabricate', 'gatheringState')?.stamina?.[systemId]?.current;
  // The run reaches this page with the actor's update, which may trail the player's reply.
  for (let turn = 0; turn < 50 && !active(); turn += 1) {
    await new Promise((done) => setTimeout(done, 200));
  }
  const waiting = active();
  if (!waiting) return { waiting: false, storedTask: null };
  const spent = pool() ?? null;
  await game.fabricate.getCraftingSystemManager().deleteTool(systemId, pickId);
  await game.time.advance(2 * 3600);
  const current = active();
  let code = null;
  if (current) {
    const answer = await game.fabricate.executeJournalRunCommand(
      {
        actorUuid: actor.uuid,
        runType: 'gathering',
        runId,
        expectedRevision: current.runRevision,
        action: 'execute',
        payload: { trigger: 'manual' },
      },
      { interactive: false }
    );
    code = answer?.code ?? answer?.reason ?? 'answered';
  }
  const finished = Boolean(current) && !active();
  const storedTask = waiting.taskId;
  return { waiting: true, finished, code, storedTask, spent, after: pool() ?? null };
}

/** In-page: whether the viewer's Journal entry for `runId` holds the task's id anywhere. */
export async function entryNamesTask({ actorId, runId, taskId }) {
  const listing = await game.fabricate.listJournalForActor({ rememberedActorId: actorId });
  const entry = (listing?.history ?? []).find((run) => run?.id === runId);
  return JSON.stringify(entry ?? {}).includes(taskId);
}

/** The row: `hidden` runs it in the hidden place. */
function refusedRunRow(id, { hidden = null } = {}) {
  return {
    id,
    app: 'gm',
    setup: seeded,
    async drive(c) {
      const { systemId } = await seeded(c);
      const where = { systemId, actorId: c.ids.actorId, taskId: TASK };
      const prior = await c.gm.evaluate(captureFailureCosts, where);
      let itemId = null;
      const after = async () => {
        const failed = [
          ...(await c.gm.evaluate(removePick, { ...where, pick: PICK, itemId })),
          ...(await c.gm.evaluate(restoreFailureCosts, { ...where, prior })),
        ];
        if (failed.length > 0) throw new Error(`${id} could not restore ${failed.join('; ')}`);
      };
      return restoring(c, after, async () => {
        await c.gm.evaluate(storeFailureCosts, { ...where, cost: COST, pool: POOL, nodes: NODES });
        itemId = await c.gm.evaluate(storePick, { ...where, pick: PICK, hidden });
        const before = await c.gm.evaluate(storedPool, { ...where, full: POOL });
        const start = await c.player.evaluate(startAsPlayer, {
          actorId: c.ids.actorId,
          environmentId: hidden?.id ?? SPEC.environmentId,
          taskId: hidden ? null : TASK,
        });
        const ended = await c.gm.evaluate(deleteThenFinish, {
          ...where,
          runId: start.runId,
          pickId: PICK.id,
        });
        const run = { ...start, ...ended, before };
        // What fresh clients read from the stored actor, not the pages' memory.
        await c.reloadGm();
        await c.reloadPlayer();
        const facts = { actorId: c.ids.actorId, runId: run.runId };
        const player = await c.player.evaluate(journalFactsOf, facts);
        const gm = await c.gm.evaluate(journalFactsOf, facts);
        const names = { ...facts, taskId: TASK };
        const named = [
          await c.player.evaluate(entryNamesTask, names),
          await c.gm.evaluate(entryNamesTask, names),
        ];
        const closed = (journal) =>
          journal.entries === 1 && journal.status === 'cancelled' && journal.cleared === true;
        const spentRow = hidden
          ? {
              'neither Journal shows a Spent row':
                (player.facts?.stamina ?? null) === null && (gm.facts?.stamina ?? null) === null,
            }
          : {
              'with the stamina its start spent': player.facts?.stamina === COST,
            };
        const note = expectFacts(
          { run, player, gm, named },
          {
            'a timed start that needs the Pick is accepted, spends its stamina and waits':
              run.started && run.waiting && run.spent === run.before - COST,
            [hidden ? 'stored blind, its task unnamed' : 'stored with its task']:
              run.storedTask === (hidden ? `blind:${hidden.id}` : TASK),
            'the Finish reached it while it still waited, and closed it': run.finished === true,
            [hidden ? 'neither entry names the task' : 'both entries name the task']: named.every(
              (names) => names === !hidden
            ),
            "after a reload the player's Journal lists it once, closed by Fabricate":
              closed(player),
            "and the GM's the same": closed(gm),
            ...spentRow,
            'and the stamina is not returned': run.after === run.spent,
          },
          hidden
            ? 'a hidden timed attempt whose Tool is deleted while it waits'
            : 'a timed attempt whose Tool is deleted while it waits'
        );
        // The player's Journal on the closed run, which is the frame.
        await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
        await openPlayerApp(c.player, c.ids.actorId, 'journal');
        await expectState(c.player, `${PLAYER_APP} [data-journal-state]`, 'the Journal');
        await selectWorkpiece(c.player, run.runId);
        return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
      });
    },
  };
}

export const REFUSED_RUN_ROWS = Object.freeze([
  refusedRunRow('GA150'),
  refusedRunRow('GA151', { hidden: HIDDEN }),
]);
