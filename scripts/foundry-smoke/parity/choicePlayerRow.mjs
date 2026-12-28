/**
 * GA146: a gathering choice picked by the player on real Foundry. Scrape Ridge Moss in Mossback
 * Glade is stored Simple, untimed, with a check that always passes and one Success set holding a
 * group of the system's first two components, one and two of them, the player choosing, with chat
 * output on. The player attempts the task from its inspector: its chat card says a reward is still
 * to be chosen, and the inspector shows the pending-reward notice. The notice's action opens the
 * Journal on that run, where the player picks the second component and confirms. The run settles
 * that pick once, the player holds two more of it and none more of the first, and the task's
 * notice is gone. The frame is the Journal's detail of the settled run. Before any write
 * the row captures the systems, the gathering config, the version, the chat log, the actor's
 * gathering state and runs and the Items of both components, and puts them back however it ends.
 */

import { chatFactsOf } from './chatFactsProbe.mjs';
import { cardArrived, enableChatOutput } from './chatFactsRow.mjs';
import { choiceFacts, heldByName, storeChoiceWorld } from './choiceAwardRows.mjs';
import { heldItems, restoreHeldItems } from './d100FailureAwardRow.mjs';
import { captureFailureCosts, restoreFailureCosts } from './failureCostRow.mjs';
import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { closeApplication, MANAGER, openPlayerApp, PLAYER_APP } from './nav.mjs';
import { ROW } from './playerModeFactRows.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { newRunId, runIds } from './simpleCurrencySaveRow.mjs';

const TASK = 'parity-gather-moss';
const GROUP = 'parity-player-choice';
const MEMBERS = Object.freeze(['parity-player-first', 'parity-player-second']);
const CARD = `${PLAYER_APP} .gathering-env-card[data-environment-id="${SPEC.environmentId}"]`;
const NOTICE = `${PLAYER_APP} [data-gathering-award-pending]`;
const PROMPT_SUBMIT = `${PLAYER_APP} [data-roll-prompt] button[type="submit"]`;
const FACE = `${PLAYER_APP} [data-journal-detail] [data-award-face]`;
const TILE = (id) => `${FACE} [data-award-alternative="${id}"] button`;
const DETAIL = `${PLAYER_APP} [data-journal-detail]`;

/** A total of the Items named `name` in a `heldByName` answer. */
const total = (held, name) =>
  held.filter(([entry]) => entry === name).reduce((sum, [, count]) => sum + count, 0);

/** The player attempts the task from its inspector, answering to a roll prompt if one opens;
 *  answers the new run's id. */
async function attemptAsPlayer(c, actorId, seen) {
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, actorId, 'gathering');
  await expectState(c.player, CARD, 'the place');
  await c.player.locator(CARD).first().click();
  await c.player
    .locator(`${ROW(TASK)} .gathering-task-summary`)
    .first()
    .click();
  await c.player.locator(`${PLAYER_APP} [data-gathering-attempt]`).first().click();
  const prompted = await c.player
    .locator(PROMPT_SUBMIT)
    .first()
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (prompted) await c.player.locator(PROMPT_SUBMIT).first().click();
  const where = { actorId, taskId: TASK, seen };
  const handle = await c.gm.waitForFunction(newRunId, where, { timeout: 30_000 });
  return handle.jsonValue();
}

/** In-page: the names of the system's first two components, the members `storeChoiceWorld`
 *  groups, read before it writes. */
function memberNames({ systemId }) {
  const systems = game.settings.get('fabricate', 'craftingSystems') ?? [];
  const system = systems.find((entry) => entry.id === systemId);
  return (system?.components ?? []).slice(0, 2).map((component) => component.name);
}

/** In-page: whether `runId` has settled every choice it owed. */
function settled({ actorId, runId }) {
  const runs = game.fabricate.getGatheringRunManager();
  const actor = game.actors.get(actorId);
  runs.invalidateCache?.(actor);
  const owed = runs.getRun(actor, runId)?.pendingAwardChoices ?? [];
  return owed.length > 0 && owed.every((choice) => choice.settledAt != null);
}

/** From the notice to the settled pick: the Journal opened on the run, the second member picked. */
async function pickInJournal(c, where) {
  await expectState(c.player, `${NOTICE} button`, 'the pending-reward notice');
  await c.player.locator(`${NOTICE} button`).first().click();
  await expectState(c.player, TILE(MEMBERS[1]), "the run's award face");
  await c.player.locator(TILE(MEMBERS[1])).first().click();
  await c.player.locator(`${FACE} [data-award-confirm]`).first().click();
  await c.gm.waitForFunction(settled, where, { timeout: 30_000 });
}

/** Back on the task: whether its notice still shows. */
async function noticeAfter(c, actorId) {
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, actorId, 'gathering');
  await c.player.locator(CARD).first().click();
  await c.player
    .locator(`${ROW(TASK)} .gathering-task-summary`)
    .first()
    .click();
  await expectState(c.player, `${PLAYER_APP} [data-gathering-attempt]`, 'the task again');
  return c.player.locator(NOTICE).count();
}

const choicePlayerRow = {
  id: 'GA146',
  app: 'player',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    const where = { systemId, actorId, environmentId: SPEC.environmentId, taskId: TASK };
    await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
    // Everything the row changes is captured before its first write, the members' Items too.
    const stored = await c.gm.evaluate(captureStored);
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const items = [];
    for (const name of await c.gm.evaluate(memberNames, where)) {
      items.push({ name, held: await c.gm.evaluate(heldItems, { actorId, name }) });
    }
    const after = async () => {
      const failed = [];
      const step = async (name, run) => {
        try {
          await run();
        } catch (error) {
          failed.push(`${name}: ${error?.message ?? error}`);
        }
      };
      await step('player app', () =>
        c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) })
      );
      await step('manager', () => c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) }));
      for (const { name, held } of items) {
        await step(name, () => c.gm.evaluate(restoreHeldItems, { actorId, name, held }));
      }
      await step('failure costs', async () => {
        failed.push(...(await c.gm.evaluate(restoreFailureCosts, { ...where, prior })));
      });
      await step('stored', () => c.gm.evaluate(restoreStored, { stored }));
      // A fresh client reads what was put back, not the page's memory of the row's writes.
      await step('reload', () => c.reloadGm());
      if (failed.length > 0) throw new Error(`GA146 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      const names = await c.gm.evaluate(storeChoiceWorld, {
        ...where,
        mode: 'simple',
        groupId: GROUP,
        memberIds: MEMBERS,
        hours: 0,
      });
      await c.gm.evaluate(enableChatOutput, where);
      const [first, second] = names;
      const before = await c.gm.evaluate(heldByName, { actorId, names });
      const seen = await c.gm.evaluate(runIds, { actorId });
      const runId = await attemptAsPlayer(c, actorId, seen);
      const owed = await c.gm.evaluate(choiceFacts, { actorId, runId });
      const { messageIds } = stored;
      await c.gm.waitForFunction(cardArrived, { messageIds }, { timeout: 15_000 });
      const card = await c.gm.evaluate(chatFactsOf, { messageIds });
      const gathered = await c.gm.evaluate(heldByName, { actorId, names });
      await pickInJournal(c, { actorId, runId });
      const run = await c.gm.evaluate(choiceFacts, { actorId, runId });
      const held = await c.gm.evaluate(heldByName, { actorId, names });
      const notices = await noticeAfter(c, actorId);
      const note = expectFacts(
        { runId, owed, card, gathered, run, before, held, notices },
        {
          "the player's attempt succeeds and owes the pick":
            owed.status === 'succeeded' && JSON.stringify(owed.owed) === JSON.stringify([MEMBERS]),
          'its chat card says a reward is still to be chosen': card.awardPending === true,
          'nothing of the choice is awarded before the pick':
            total(gathered, first) === total(before, first) &&
            total(gathered, second) === total(before, second),
          'the pick made in the Journal settles the choice': run.settled[0] === 'awarded',
          'the player holds two more of the picked component':
            total(held, second) === total(before, second) + 2,
          'and none more of the other': total(held, first) === total(before, first),
          "the task's notice is gone once the pick is made": notices === 0,
        },
        'a player picks a gathering reward in the Journal'
      );
      // The frame is the settled run's detail in the Journal.
      await openPlayerApp(c.player, actorId, 'journal');
      await c.player.locator(`${PLAYER_APP} [data-history-run-id="${runId}"]`).first().click();
      await expectState(c.player, DETAIL, 'the settled run');
      return { page: c.player, root: DETAIL, size: null, note };
    });
  },
};

export const CHOICE_PLAYER_ROWS = Object.freeze([choicePlayerRow]);
