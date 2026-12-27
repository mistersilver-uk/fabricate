/**
 * GA112: a d100 task's Failure tab, saved through the editor and read by a real attempt, on real
 * Foundry. Wildwood stores d100 under a natural 1 with GA100's Failure set on Scrape Ridge Moss, a
 * 0% Ambush tied to failing as `forced`, and an untied 55% Storm, every event's own throw a 50. The
 * Failure tab sits after Drops counting the set's result and the tie. The GM adds a tie, makes it
 * Chance at -15 and saves; the stored config holds it, the editor reads the save back and the tab
 * counts the second tie. A further edit, then "Open the check", opens the unsaved-changes prompt
 * (Save, Discard Changes, Keep Editing): Keep Editing keeps the editor and the edit, Discard
 * Changes lands on Checks › Gathering and stores nothing. Under a face-60 bar the GM gathers
 * on a 50, which fails, forces Ambush by the failure and keeps Storm away at 55 - 15, and on a 100,
 * which passes, reads no tie and fires Storm at its unshifted 55; the player's listing carries no
 * mark. Under no failure rule the editor draws no Failure tab and Drops holds the set and ties in
 * one notice, which is the frame.
 * The row closes the manager, then puts back all it changed, the actor's items included.
 */

import { storeD100FailureSet } from './d100FailureAwardRow.mjs';
import {
  actorItemCounts,
  gatherPinned,
  listingMarks,
  restoreActorItems,
} from './d100FailureEventsRow.mjs';
import { captureFailureCosts, restoreFailureCosts } from './failureCostRow.mjs';
import { M, restoring, seeded, shown, SPEC, TASK_EDITOR, taskEditor } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { closeApplication, MANAGER } from './nav.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { awaitRunSettled } from './upgradeProbes.mjs';

const TASK = 'parity-gather-moss';
const SOURCE = 'parity-gather-frond';
const FAILURE_SET = 'parity-moss-failure';
const AMBUSH = Object.freeze({ id: 'parity-event-ambush', name: 'Ambush', dropRate: 0 });
const STORM = Object.freeze({ id: 'parity-event-storm', name: 'Storm', dropRate: 55 });
const SHIFT = -15;
const MARKS = ['forcedBy', 'failureChance', 'failureEvents'];
const PANEL = (tab) => `${M} [data-gathering-task-panel="${tab}"]`;
const TAB = (tab) => `${TASK_EDITOR} [data-gathering-task-tab="${tab}"]`;
const EVENTS = `${PANEL('failure')} [data-gathering-task-failure-events]`;
const VALUE = `${EVENTS} [data-gathering-failure-event-value]`;
const OPEN_CHECK = `${PANEL('failure')} [data-gathering-failure-open-check]`;
const SAVE_TASK = `${M} [data-gathering-task-back] ~ button:has(.fa-save)`;
const DIALOG = '.application.dialog';
// The prompt's actions, as `_confirmDiscardDirtyDraft` passes them to `choiceDialog`.
const KEEP_EDITING = `${DIALOG} button[data-action="cancel"]`;
const DISCARD = `${DIALOG} button[data-action="discard"]`;
const HELD = `${PANEL('results')} [data-gathering-held-failure="cannotFail"]`;

/** In-page (GM): offer `events` in `environmentId`, and tie the first to `taskId`'s failure. */
export async function offerEvents({ systemId, environmentId, taskId, events }) {
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  const entries = events.map((event) => ({
    ...event,
    description: `${event.name}.`,
    enabled: true,
    craftingSystemId: systemId,
  }));
  slice.events = [...(slice.events ?? []), ...entries];
  const tie = { id: `failure-${events[0].id}`, eventId: events[0].id, mode: 'forced' };
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId ? { ...task, failureEvents: [tie] } : task
  );
  await game.settings.set('fabricate', 'gatheringConfig', config);
  const places = game.fabricate.getGatheringEnvironmentStore();
  const offered = places.get(environmentId)?.enabledEventIds ?? [];
  await places.update(environmentId, {
    enabledEventIds: [...offered, ...events.map((event) => event.id)],
  });
}

/** In-page (GM): store Wildwood's d100 failure rule as `d100`, its other settings kept. */
export async function storeFailureRule({ systemId, d100 }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const check = foundry.utils.deepClone(csm.getSystem(systemId).gatheringCraftingCheck);
  await csm.updateSystem(systemId, {
    gatheringCraftingCheck: { ...check, d100: { ...check.d100, ...d100 } },
  });
}

/** In-page: `taskId`'s stored ties, as `[eventId, mode, value]`. */
export function storedTies({ systemId, taskId }) {
  const config = game.settings.get('fabricate', 'gatheringConfig');
  const task = config.systems[systemId]?.tasks?.find((entry) => entry.id === taskId);
  return (task?.failureEvents ?? []).map((tie) => [tie.eventId, tie.mode, tie.value ?? null]);
}

/** In-page: the drawn task tabs in order, each `[id, its own record count or null]`; a
 * Validation tab's issue marks are not its count. */
export function drawnTabs(selector) {
  return [...document.querySelectorAll(`${selector} [data-gathering-task-tab]`)].map((tab) => {
    const count = tab.querySelector(':scope > .manager-editor-tab-count')?.textContent ?? '';
    return [tab.dataset.gatheringTaskTab, /^\d+$/.test(count.trim()) ? Number(count) : null];
  });
}

/** In-page: each stored run's events, as `{ id, forcedBy, failureChance }`. */
export function runTieMarks({ actorId, runIds }) {
  const runs = game.fabricate.getGatheringRunManager();
  const actor = game.actors.get(actorId);
  return runIds.map((runId) =>
    (runs.getRun(actor, runId)?.checkResult?.events ?? []).map((event) => ({
      id: event?.id ?? null,
      forcedBy: event?.forcedBy ?? null,
      failureChance: event?.failureChance ?? null,
    }))
  );
}

/** On the open Failure tab: add a tie, make it Chance at `SHIFT` and save; the stored ties. */
async function tieStormAndSave(c, where) {
  await c.gm.locator(`${EVENTS} [data-gathering-add-failure-event]`).first().click();
  await c.gm.locator(`${EVENTS} [data-gathering-failure-event-mode="chance"]`).last().click();
  await expectState(c.gm, VALUE, "the chance tie's value");
  await c.gm.locator(VALUE).first().fill(String(SHIFT));
  await c.gm.locator(VALUE).first().press('Tab');
  await c.gm.locator(SAVE_TASK).first().click();
  await c.gm
    .waitForFunction(
      (args) =>
        (
          game.settings.get('fabricate', 'gatheringConfig').systems[args.systemId]?.tasks ?? []
        ).some((task) => task.id === args.taskId && (task.failureEvents ?? []).length === 2),
      where,
      { timeout: 10_000 }
    )
    .catch(() => {});
  // The editor reads the save back before any further edit: Save is off and the field reads it.
  await c.gm
    .waitForFunction(
      ({ save, value, shift }) =>
        document.querySelector(save)?.disabled === true &&
        document.querySelector(value)?.value === String(shift),
      { save: SAVE_TASK, value: VALUE, shift: SHIFT },
      { timeout: 10_000 }
    )
    .catch(() => {});
  return c.gm.evaluate(storedTies, where);
}

/** An unsaved edit, then "Open the check": Keep Editing, then Discard Changes; what each left. */
async function promptOnOpenCheck(c) {
  const view = () => c.gm.evaluate((m) => document.querySelector(m)?.dataset.managerView, M);
  const answer = async (button, what) => {
    await expectState(c.gm, button, what);
    await c.gm.locator(button).first().click();
    // The prompt resolves as it closes, and the manager acts on the answer after.
    await c.gm.locator(DIALOG).first().waitFor({ state: 'detached', timeout: 10_000 });
  };
  await c.gm.locator(VALUE).first().fill('-20');
  await c.gm.locator(VALUE).first().press('Tab');
  await c.gm.locator(OPEN_CHECK).first().click();
  await answer(KEEP_EDITING, 'the unsaved-changes prompt');
  await expectState(c.gm, TASK_EDITOR, 'the task editor kept');
  const kept = { view: await view(), value: await c.gm.locator(VALUE).first().inputValue() };
  await c.gm.locator(OPEN_CHECK).first().click();
  await answer(DISCARD, 'the prompt again');
  await expectState(c.gm, `${M}[data-manager-view="checks-gathering"]`, 'Checks › Gathering');
  return { kept, left: await view() };
}

/** Gather on a 50 under a face-60 bar, then on a 100; each run as settled, and their events. */
async function gatherBoth(c, { systemId, actorId }) {
  await c.gm.evaluate(storeFailureRule, {
    systemId,
    d100: { failureRule: 'threshold', failureBelow: 60 },
  });
  const gather = (uniform) =>
    c.gm.evaluate(gatherPinned, {
      actorId,
      environmentId: SPEC.environmentId,
      taskId: TASK,
      uniform,
    });
  // Foundry rolls `ceil((1 - u) * faces)`: 0.505 is a 50, 0.001 a 100.
  const failed = await gather(0.505);
  const passed = await gather(0.001);
  const runIds = [failed.runId, passed.runId];
  const settled = [];
  for (const runId of runIds) {
    settled.push(await c.gm.evaluate(awaitRunSettled, { actorId, runId, turns: 120 }));
  }
  const events = await c.gm.evaluate(runTieMarks, { actorId, runIds });
  return { failed, passed, settled, events };
}

const d100FailureTabRow = {
  id: 'GA112',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    const actorId = c.ids.actorId;
    const where = { systemId, actorId, taskId: TASK };
    const system = { id: systemId, name: GATHERING_SYSTEM };
    const prior = await c.gm.evaluate(captureFailureCosts, where);
    const held = await c.gm.evaluate(actorItemCounts, { actorId });
    const after = async () => {
      const failed = [];
      // An open manager keeps the task and check it read, and would save them over those put back.
      try {
        await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
        await c.gm.evaluate(restoreActorItems, { actorId, held });
      } catch (error) {
        failed.push(`manager or items: ${error?.message ?? error}`);
      }
      failed.push(...(await c.gm.evaluate(restoreFailureCosts, { ...where, prior })));
      if (failed.length > 0) throw new Error(`GA112 could not restore ${failed.join('; ')}`);
    };
    return restoring(c, after, async () => {
      await c.gm.evaluate(storeD100FailureSet, {
        ...where,
        sourceId: SOURCE,
        setId: FAILURE_SET,
        policy: 'perRecord',
      });
      await c.gm.evaluate(offerEvents, {
        systemId,
        environmentId: SPEC.environmentId,
        taskId: TASK,
        events: [AMBUSH, STORM],
      });
      await c.reloadGm();
      await taskEditor(c, system, TASK);
      await expectState(c.gm, TAB('failure'), 'the Failure tab');
      const tabs = await c.gm.evaluate(drawnTabs, TASK_EDITOR);
      await c.gm.locator(TAB('failure')).first().click();
      await expectState(c.gm, EVENTS, 'the events on failure');
      const saved = await tieStormAndSave(c, where);
      const tabsSaved = await c.gm.evaluate(drawnTabs, TASK_EDITOR);
      const prompt = await promptOnOpenCheck(c);
      const afterPrompt = await c.gm.evaluate(storedTies, where);
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      const runs = await gatherBoth(c, where);
      await c.reloadPlayer();
      const playerMarks = await c.player.evaluate(listingMarks, {
        actorId,
        taskId: TASK,
        marks: MARKS,
      });
      await c.gm.evaluate(storeFailureRule, { systemId, d100: { failureRule: 'none' } });
      await c.reloadGm();
      await taskEditor(c, system, TASK);
      await c.gm.locator(TAB('results')).first().click();
      await expectState(c.gm, HELD, 'the held failure notice');
      const tabsWithoutRule = await c.gm.evaluate(drawnTabs, TASK_EDITOR);
      const [onFailure, onPass] = runs.events;
      const failure = (id) => onFailure?.find((event) => event.id === id) ?? null;
      const note = expectFacts(
        { tabs, saved, tabsSaved, prompt, afterPrompt, runs, playerMarks, tabsWithoutRule },
        {
          'the Failure tab follows Drops, counting the set and the tie':
            JSON.stringify(tabs.slice(-3)) ===
            JSON.stringify([
              ['results', tabs.at(-3)?.[1] ?? null],
              ['failure', 2],
              ['validation', tabs.at(-1)?.[1] ?? null],
            ]),
          'Save stores the chance tie at -15 beside the forced one':
            JSON.stringify(saved) ===
            JSON.stringify([
              [AMBUSH.id, 'forced', null],
              [STORM.id, 'chance', SHIFT],
            ]),
          'after the save the Failure tab counts the result and both ties':
            JSON.stringify(tabsSaved.find(([id]) => id === 'failure')) ===
            JSON.stringify(['failure', 3]),
          'Keep Editing keeps the editor and the unsaved edit':
            prompt.kept.view === 'gathering-task-edit' && prompt.kept.value === '-20',
          'Discard Changes lands on Checks › Gathering and stores nothing':
            prompt.left === 'checks-gathering' &&
            JSON.stringify(afterPrompt) === JSON.stringify(saved),
          'the 50 fails and the 100 passes':
            runs.settled[0]?.status === 'failed' && runs.settled[1]?.status === 'succeeded',
          'the failure forces Ambush, marked as the failure’s':
            failure(AMBUSH.id)?.forcedBy === 'failure',
          'the -15 keeps Storm away from the failed run': failure(STORM.id) === null,
          'the passing run fires Storm at its unshifted 55%': (onPass ?? []).some(
            (event) => event.id === STORM.id
          ),
          'the passing run reads no tie': (onPass ?? []).every(
            (event) => event.forcedBy === null && event.failureChance === null
          ),
          "the player's listing carries no tie":
            playerMarks.listed && playerMarks.marks.length === 0,
          'with no failure rule there is no Failure tab': tabsWithoutRule.every(
            ([id]) => id !== 'failure'
          ),
        },
        'a d100 task’s Failure tab saved and read by an attempt'
      );
      return shown(c, `Drops tab: ${note}`);
    });
  },
};

export const D100_FAILURE_TAB_ROWS = Object.freeze([d100FailureTabRow]);
