/**
 * GA114 and GA115: Progressive gathering's ordinary events on real Foundry, over Wildwood stored
 * Progressive with Scrape Ridge Moss awarding one step it always covers, and a 100% event composed
 * into Mossback Glade.
 *
 * GA114, the upgrade: the world is stored at 1.39.0 with Wildwood's rules holding no switch, and a
 * timed run is started and stored as the released build stored it. The reload runs 1.40.0: the
 * rules then store `progressiveEvents: false`, a toast names Wildwood, and the run, finished in
 * the Journal once matured, records no ordinary event.
 *
 * GA115, the switch: the rules store `progressiveEvents: false`, so an attempt records no event.
 * Gathering settings › Readiness lists the events-off finding; its Open shows Rules with the Events
 * switch focused, and pressing the switch removes the key from the stored rules. After the manager
 * closes and the GM reloads, the key is still gone and the next attempt, found by its id, lists the
 * event and the complication of the step it awarded.
 *
 * Each row first captures every system, the gathering config, the migration version and the
 * glade's event list, and the actor's items the attempts add to, since resetting the version reruns 1.40.0 over the whole world, and puts
 * them back, with the manager closed, before a last reload.
 */

import { heldItems, restoreHeldItems } from './d100FailureAwardRow.mjs';
import { gatherPinned, storedRunEvents } from './d100FailureEventsRow.mjs';
import { gatheringSection, M, restoring, seeded, shown, SPEC } from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { startTimedRun } from './gatheringWrites.mjs';
import { closeApplication, MANAGER } from './nav.mjs';
import { storeRunAsReleasedBuild } from './routedAssignRows.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { awaitRunSettled, toastFacts } from './upgradeProbes.mjs';
import { finishInJournal } from './upgradeRows.mjs';

const TASK = 'parity-gather-moss';
const SQUALL = Object.freeze({ id: 'parity-event-squall', name: 'Squall' });
/** A visible gathering complication on the awarded step, so a player's run records its firing. */
const THORNS = Object.freeze({
  id: 'parity-moss-thorns',
  name: 'Thorny Moss',
  description: 'The moss hides thorns.',
  severity: 'minor',
  visibility: 'visible',
  activities: { crafting: false, salvage: false, gathering: true },
  match: 'any',
  when: { stageAwarded: true, stagePartial: false, stageMissed: false },
  rollCondition: { enabled: false, expr: '1d20', cmp: 'eq', value: '1' },
  effectRoll: { enabled: false, expr: '1d4', label: '' },
});
const TWO_HOURS = 2 * 60 * 60;
const RELEASED_VERSION = '1.39.0';

/** In-page: the glade's composed event ids, to put back. */
export function gladeEventIds({ environmentId }) {
  const place = game.fabricate.getGatheringEnvironmentStore().get(environmentId);
  return [...(place?.enabledEventIds ?? [])];
}

/** In-page (GM): put the glade's composed event ids back. */
export async function restoreGladeEvents({ environmentId, enabledEventIds }) {
  await game.fabricate.getGatheringEnvironmentStore().update(environmentId, { enabledEventIds });
}

/**
 * In-page (GM): store `systemId` Progressive, its check always totalling 31, `taskId` awarding
 * one step of the system's first component at DC 1, `rules` over its stored rules with no switch
 * unless `rules` names one, and a 100% `event` composed into `environmentId`; `hours` makes the
 * task timed, `version` is stored when given, and `complication` is the step's component's own.
 */
export async function storeProgressiveEventWorld({
  systemId,
  environmentId,
  taskId,
  event,
  rules = {},
  hours = 0,
  version = null,
  complication = null,
}) {
  const systems = foundry.utils.deepClone(game.settings.get('fabricate', 'craftingSystems'));
  const system = systems.find((entry) => entry.id === systemId);
  const [component] = system.components;
  component.difficulty = 1;
  if (complication) component.complications = [complication];
  system.gatheringCraftingCheck = {
    ...system.gatheringCraftingCheck,
    enabled: true,
    progressive: { rollFormula: '1d1 + 30', awardMode: 'equal' },
  };
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig'));
  const slice = config.systems[systemId];
  const { progressiveEvents: _kept, ...stored } = slice.rules ?? {};
  slice.rules = { ...stored, ...rules };
  slice.resolutionMode = 'progressive';
  const entry = { ...event, description: `${event.name}.`, enabled: true, dropRate: 100 };
  slice.events = [
    ...(slice.events ?? []).filter((each) => each.id !== event.id),
    { ...entry, craftingSystemId: systemId },
  ];
  slice.tasks = slice.tasks.map((task) =>
    task.id === taskId
      ? {
          ...task,
          enabled: true,
          resultGroups: [
            {
              id: `${taskId}-steps`,
              name: '',
              results: [{ id: `${taskId}-step`, componentId: component.id, quantity: 1 }],
            },
          ],
          timeRequirement: { minutes: 0, hours, days: 0, months: 0, years: 0 },
        }
      : task
  );
  await game.settings.set('fabricate', 'craftingSystems', systems);
  await game.settings.set('fabricate', 'gatheringConfig', config);
  const places = game.fabricate.getGatheringEnvironmentStore();
  const enabledEventIds = [...(places.get(environmentId)?.enabledEventIds ?? [])];
  if (!enabledEventIds.includes(event.id)) {
    await places.update(environmentId, { enabledEventIds: [...enabledEventIds, event.id] });
  }
  if (version) await game.settings.set('fabricate', 'migrationVersion', version);
}

/** In-page: `systemId`'s stored rules, whether they hold the switch, and its value. */
export function storedSwitch({ systemId }) {
  const rules = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.rules;
  const held = Boolean(rules) && Object.hasOwn(rules, 'progressiveEvents');
  return { held, value: held ? rules.progressiveEvents : null };
}

const FINDING = `${M} [data-gathering-readiness-finding="progressiveEventsOff"]`;
const EVENTS_SWITCH = 'manager-gathering-rule-progressive-events';

/** In-page: whether `systemId`'s stored rules no longer hold the switch. */
export function switchRemoved({ systemId }) {
  const rules = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.rules;
  return !rules || !Object.hasOwn(rules, 'progressiveEvents');
}

/** Turn events on as a GM does: Readiness's finding, its Open, then the focused Events switch. */
async function turnEventsOn(c, where) {
  await gatheringSection(c, { id: where.systemId, name: GATHERING_SYSTEM }, 'settings');
  await expectState(c.gm, FINDING, 'the events-off finding on Readiness');
  await c.gm.locator(`${FINDING} [data-gathering-readiness-open="rules"]`).first().click();
  const focused = `${M} [data-gathering-settings-panel="rules"] #${EVENTS_SWITCH}:focus`;
  await expectState(c.gm, `${focused}[aria-checked="false"]`, 'the Events switch, focused and off');
  await c.gm.locator(`${M} #${EVENTS_SWITCH}`).first().click();
  await expectState(c.gm, `${M} #${EVENTS_SWITCH}[aria-checked="true"]`, 'the Events switch, on');
  await c.gm.waitForFunction(switchRemoved, { systemId: where.systemId }, { timeout: 10_000 });
}

/** Frame the Rules tab with the Events switch showing, its stored reading on. */
async function showEventsSwitch(c, where) {
  await gatheringSection(c, { id: where.systemId, name: GATHERING_SYSTEM }, 'settings');
  await c.gm.locator(`${M} #manager-gathering-settings-tab-rules`).first().click();
  const shownSwitch = `${M} [data-gathering-settings-panel="rules"] #${EVENTS_SWITCH}`;
  await expectState(c.gm, `${shownSwitch}[aria-checked="true"]`, 'the Events switch, on');
  await c.gm.locator(shownSwitch).first().scrollIntoViewIfNeeded();
}

/** In-page: the name of `systemId`'s first component, which every attempt here awards. */
export function awardedName({ systemId }) {
  const systems = game.settings.get('fabricate', 'craftingSystems');
  return systems.find((entry) => entry.id === systemId).components[0].name;
}

/** Capture the world, run `act`, then put it back with the manager closed and reload. */
function eventsRow(id, act) {
  return {
    id,
    app: 'gm',
    setup: seeded,
    async drive(c) {
      const { systemId } = await seeded(c);
      const environmentId = SPEC.environmentId;
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      const stored = await c.gm.evaluate(captureStored);
      const enabledEventIds = await c.gm.evaluate(gladeEventIds, { environmentId });
      const actorId = c.ids.actorId;
      const name = await c.gm.evaluate(awardedName, { systemId });
      const held = await c.gm.evaluate(heldItems, { actorId, name });
      const after = async () => {
        try {
          await c.gm.evaluate(restoreHeldItems, { actorId, name, held });
        } finally {
          await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
          await c.gm.evaluate(restoreStored, { stored });
          await c.gm.evaluate(restoreGladeEvents, { environmentId, enabledEventIds });
          await c.reloadGm();
        }
      };
      const where = { systemId, environmentId, taskId: TASK, event: SQUALL };
      return restoring(c, after, () => act(c, where));
    },
  };
}

const gather = (c, where) =>
  c.gm.evaluate(gatherPinned, {
    actorId: c.ids.actorId,
    environmentId: where.environmentId,
    taskId: where.taskId,
    uniform: 0.5,
  });
/** In-page: the complication ids `runId`'s journal records as fired. */
export function firedComplicationIds({ actorId, runId }) {
  const run = game.fabricate.getGatheringRunManager().getRun(game.actors.get(actorId), runId);
  const effect = (run?.executionJournal?.effects ?? []).find(
    (entry) => entry?.effectId === 'complications'
  );
  return Array.isArray(effect?.receipt) ? effect.receipt.map((entry) => entry?.complicationId) : [];
}

const firedOf = (c, runId) =>
  c.gm.evaluate(firedComplicationIds, { actorId: c.ids.actorId, runId });
const eventsOf = async (c, runId) =>
  (await c.gm.evaluate(storedRunEvents, { actorId: c.ids.actorId, runIds: [runId] }))[0] ?? [];

const upgradeRow = eventsRow('GA114', async (c, where) => {
  const actorId = c.ids.actorId;
  await c.gm.evaluate(storeProgressiveEventWorld, {
    ...where,
    hours: 2,
    version: RELEASED_VERSION,
  });
  const before = await c.gm.evaluate(storedSwitch, where);
  const runId = await c.gm.evaluate(startTimedRun, {
    actorId,
    environmentId: where.environmentId,
    taskId: where.taskId,
  });
  const released = await c.gm.evaluate(storeRunAsReleasedBuild, { actorId, runId });
  await c.reloadGm();
  const toasts = await c.gm.evaluate(toastFacts);
  await c.hideNotifications();
  const after = await c.gm.evaluate(storedSwitch, where);
  await c.gm.evaluate((seconds) => game.time.advance(seconds), TWO_HOURS);
  // A Progressive run asks its player for the roll, so the clock alone never finishes it.
  await finishInJournal(c, runId);
  const run = await c.gm.evaluate(awaitRunSettled, { actorId, runId });
  const events = await eventsOf(c, runId);
  const note = expectFacts(
    { before, released, toasts, after, run, events },
    {
      'the rules stored no switch at 1.39.0': before.held === false,
      'the run was stored as the released build stored it': released,
      'the reload stored events off': after.held && after.value === false,
      'a toast names the system': toasts.some((toast) => toast.text.includes(GATHERING_SYSTEM)),
      'the run finished': run?.status === 'succeeded',
      'the matured run recorded no ordinary event': events.length === 0,
    },
    'a Progressive world upgraded to 1.40.0'
  );
  return { page: c.gm, root: '#sidebar', size: null, note };
});

const switchRow = eventsRow('GA115', async (c, where) => {
  await c.gm.evaluate(storeProgressiveEventWorld, {
    ...where,
    rules: { progressiveEvents: false },
    complication: THORNS,
  });
  const off = await gather(c, where);
  const offEvents = off.runId ? await eventsOf(c, off.runId) : null;
  await turnEventsOn(c, where);
  await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
  await c.reloadGm();
  await c.hideNotifications();
  const stored = await c.gm.evaluate(storedSwitch, where);
  const on = await gather(c, where);
  const onEvents = on.runId ? await eventsOf(c, on.runId) : null;
  const onFired = on.runId ? await firedOf(c, on.runId) : null;
  const note = expectFacts(
    { off, offEvents, stored, on, onEvents, onFired },
    {
      'with events off the attempt ran': off.accepted && off.runId !== null,
      'and recorded no event': offEvents?.length === 0,
      'the Events switch removed the key from the stored rules': stored.held === false,
      'the next attempt, found by its id, lists the event': onEvents?.some(
        (event) => event.id === SQUALL.id && !event.forced
      ),
      'and fired its awarded step’s complication': onFired?.includes(THORNS.id),
    },
    "a Progressive system's events, off then on"
  );
  // Every fact is read; the frame is the switch that turned them on. The row's restore closes
  // the manager before it writes the captured config back.
  await showEventsSwitch(c, where);
  return shown(c, note);
});

export const PROGRESSIVE_EVENTS_ROWS = Object.freeze([upgradeRow, switchRow]);
