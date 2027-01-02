/**
 * The Routed task editor's Assign, on real Foundry, on Scrape Ridge Moss in Routed mode with a
 * check whose roll is fixed. GA107 assigns the failing outcome in the editor and saves; after a
 * reload the stored ids are unchanged, a failed roll awards that set while results on failure are
 * on, and nothing once they are off. GA109 replaces an outcome in Checks with a new one of the
 * same name: no set lists the old id, Validation blocks Save after an edit, and an attempt that
 * lands on it is refused before it spends anything. GA110 starts a timed run in a world stored at
 * `1.38.0` and stores its snapshot as the released build did, routed by name; after
 * the upgrade reload its player finishes it in the Journal, and it awards the set its outcome
 * named. Each row restores the stored config and deletes its chat cards, then reloads; they walk after GA106.
 */

import {
  gatheringChecks,
  M,
  restoring,
  seeded,
  SPEC,
  TASK_EDITOR,
  taskEditor,
} from './gatheringNav.mjs';
import { GATHERING_SYSTEM } from './gatheringSeed.mjs';
import { startTimedRun } from './gatheringWrites.mjs';
import { MANAGER, closeApplication } from './nav.mjs';
import { captureStored, gatherOnce, restoreStored, storedSets } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { awaitRunSettled, spentState } from './upgradeProbes.mjs';
import { finishInJournal } from './upgradeRows.mjs';

const historyOf = (state) => JSON.parse(state).history;

/** A `spentState` reading without the gatherer's run records: a refused attempt leaves one. */
const withoutRuns = (state) => {
  const { history: _history, ...rest } = JSON.parse(state);
  const { gatheringRuns: _runs, ...flags } = rest.actor?.flags?.fabricate ?? {};
  return JSON.stringify({
    ...rest,
    actor: { ...rest.actor, flags: { ...rest.actor?.flags, fabricate: flags } },
  });
};

const TASK = 'parity-gather-moss';
const SAVE_TASK = `${M} [data-gathering-task-back] ~ button:has(.fa-save)`;
const POPOVER_OPTION = '.fabricate-route-sources-popover [role="option"]';
const ROUTED_BLOCK = `${TASK_EDITOR} [data-gathering-task-validation-check="routedAssigned"].is-block`;
const TWO_HOURS = 2 * 60 * 60;

/**
 * In-page: store `systemId`'s routed check as `tiers` under `formula`, with `policy` for results
 * on failure, and `taskId` in Routed mode with one set per entry of `sets` (`{ id, name, ids }`),
 * set `i` awarding the system's `i`-th component; `version` and `hours` are stored when given.
 * Answers the component each set awards, by set id.
 */
export async function storeRoutedWorld({
  systemId,
  taskId,
  tiers,
  formula,
  policy,
  sets,
  version,
  hours,
}) {
  const systems = JSON.parse(JSON.stringify(game.settings.get('fabricate', 'craftingSystems')));
  const system = systems.find((entry) => entry.id === systemId);
  system.gatheringCraftingCheck = {
    ...system.gatheringCraftingCheck,
    enabled: true,
    failureResultPolicy: policy,
    routed: {
      type: 'relative',
      rollFormula: formula,
      dc: 12,
      relativeOutcomes: tiers,
      fixedOutcomes: [],
    },
  };
  const config = JSON.parse(JSON.stringify(game.settings.get('fabricate', 'gatheringConfig')));
  const slice = config.systems[systemId];
  const task = slice.tasks.find((entry) => entry.id === taskId);
  const awards = Object.fromEntries(
    sets.map((set, index) => [set.id, system.components[index].id])
  );
  task.resultGroups = sets.map((set) => ({
    id: set.id,
    name: set.name,
    ...(set.ids && { checkOutcomeIds: set.ids }),
    results: [{ id: `${set.id}-result`, componentId: awards[set.id], quantity: 1 }],
  }));
  task.enabled = true;
  if (hours) task.timeRequirement = { minutes: 0, hours, days: 0, months: 0, years: 0 };
  slice.resolutionMode = 'routed';
  await game.settings.set('fabricate', 'craftingSystems', systems);
  await game.settings.set('fabricate', 'gatheringConfig', config);
  if (version) await game.settings.set('fabricate', 'migrationVersion', version);
  return awards;
}

/** In-page: store `systemId`'s gathering check with `patch` merged in, as the Checks Studio does. */
export async function patchGatheringCheck({ systemId, patch }) {
  const manager = game.fabricate.getCraftingSystemManager();
  const check = manager.getSystem(systemId).gatheringCraftingCheck;
  await manager.updateSystem(systemId, { gatheringCraftingCheck: { ...check, ...patch } });
}

/** In-page: `taskId`'s stored sets once none lists `tierId`, or as they stand after ten seconds. */
export async function storedSetsWithout({ systemId, taskId, tierId, turns = 100 }) {
  const read = () => {
    const config = game.settings.get('fabricate', 'gatheringConfig');
    const task = config.systems?.[systemId]?.tasks?.find((entry) => entry.id === taskId);
    return (task?.resultGroups ?? []).map((group) => ({
      id: group.id,
      ids: [...(group.checkOutcomeIds ?? [])],
    }));
  };
  let sets = read();
  for (let turn = 0; turn < turns && sets.some(({ ids }) => ids.includes(tierId)); turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    sets = read();
  }
  return { sets };
}

/** In-page: the ids of `systemId`'s stored routed tiers named `name`. */
export function tierIdsNamed({ systemId, name }) {
  const routed = game.fabricate.getCraftingSystemManager().getSystem(systemId)
    .gatheringCraftingCheck.routed;
  return (routed?.relativeOutcomes ?? [])
    .filter((tier) => tier.name === name)
    .map((tier) => tier.id);
}

/** In-page: the sorted component ids a settled run's receipt awarded. */
export function runComponents({ actorId, runId }) {
  const run = game.fabricate.getGatheringRunManager().getRun(game.actors.get(actorId), runId);
  const effect = run?.executionJournal?.effects?.find((entry) => entry.effectId === 'results');
  return [...(effect?.receipt ?? [])]
    .map((entry) => String(entry?.componentId ?? ''))
    .toSorted((left, right) => left.localeCompare(right));
}

/** Store the row's world, run `act`, then restore the stored config and reload. */
function routedRow(id, act) {
  return {
    id,
    app: 'gm',
    setup: seeded,
    async drive(c) {
      const { systemId } = await seeded(c);
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      const stored = await c.gm.evaluate(captureStored);
      const after = async () => {
        await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
        await c.gm.evaluate(restoreStored, { stored });
        await c.reloadGm();
      };
      return restoring(c, after, () => act(c, { systemId, taskId: TASK }));
    },
  };
}

const system = (systemId) => ({ id: systemId, name: GATHERING_SYSTEM });
const gather = (c, where) =>
  c.gm.evaluate(gatherOnce, {
    actorId: c.ids.actorId,
    environmentId: SPEC.environmentId,
    taskId: where.taskId,
  });

const assignRow = routedRow('GA107', async (c, where) => {
  const sets = [
    { id: 'ga107-set-steady', name: '', ids: ['ga107-steady'] },
    { id: 'ga107-set-failure', name: '', ids: [] },
  ];
  const awards = await c.gm.evaluate(storeRoutedWorld, {
    ...where,
    tiers: [
      { id: 'ga107-failure', name: 'Failure', success: false, dc: -100 },
      { id: 'ga107-steady', name: 'Steady', success: true, dc: 0 },
    ],
    formula: '1d1',
    policy: 'always',
    sets,
  });
  await taskEditor(c, system(where.systemId), where.taskId);
  await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="results"]`).first().click();
  const assign = `${TASK_EDITOR} [data-recipe-result-set-id="ga107-set-failure"] [data-route-sources-assign]`;
  await c.gm.locator(assign).first().click();
  await c.gm.locator(POPOVER_OPTION).filter({ hasText: 'Failure' }).first().click();
  await c.gm.keyboard.press('Escape');
  await expectState(c.gm, `${SAVE_TASK}:not(:disabled)`, 'Save, with the outcome assigned');
  await c.gm.locator(SAVE_TASK).first().click();
  await expectState(c.gm, `${SAVE_TASK}:disabled`, 'Save, once saved');
  const saved = await c.gm.evaluate(storedSets, where);
  await c.reloadGm();
  await c.hideNotifications();
  const reloaded = await c.gm.evaluate(storedSets, where);
  const awarded = await gather(c, where);
  await c.gm.evaluate(patchGatheringCheck, {
    systemId: where.systemId,
    patch: { failureResultPolicy: 'never' },
  });
  const off = await gather(c, where);
  const listed = Object.fromEntries(reloaded.sets.map((set) => [set.id, set.ids.join(',')]));
  const note = expectFacts(
    { saved, reloaded, awarded, off },
    {
      'the failing outcome is stored on the set it was assigned to':
        listed['ga107-set-failure'] === 'ga107-failure',
      'the success outcome stays on its own set': listed['ga107-set-steady'] === 'ga107-steady',
      'a reload leaves the stored ids as saved':
        JSON.stringify(saved.sets) === JSON.stringify(reloaded.sets),
      'with results on failure on, the failed roll awards that set':
        awarded.accepted &&
        awarded.outcomeId === 'ga107-failure' &&
        awarded.componentIds.join(',') === awards['ga107-set-failure'],
      'with them off, it awards nothing':
        off.accepted && off.outcomeId === 'ga107-failure' && off.componentIds.length === 0,
    },
    'a failing outcome assigned in the task editor'
  );
  // The restore closes the manager before the frame is taken, so it frames the sidebar.
  return { page: c.gm, root: '#sidebar', size: null, note };
});

const replacedTierRow = routedRow('GA109', async (c, where) => {
  const { systemId } = where;
  await c.gm.evaluate(storeRoutedWorld, {
    ...where,
    tiers: [
      { id: 'ga109-failure', name: 'Failure', success: false, dc: -100 },
      { id: 'ga109-steady', name: 'Steady', success: true, dc: -5 },
      { id: 'ga109-rich', name: 'Rich', success: true, dc: -1 },
    ],
    formula: '1d1 + 30',
    policy: 'never',
    sets: [
      { id: 'ga109-set-steady', name: 'Steady', ids: ['ga109-steady'] },
      { id: 'ga109-set-rich', name: 'Rich', ids: ['ga109-rich'] },
    ],
  });
  await gatheringChecks(c, system(systemId));
  // Checks › Gathering opens on The roll; the outcome rows are on its Outcomes tab.
  await c.gm.locator(`${M} [data-checks-section-button="outcomes"]`).first().click();
  const rows = `${M} [data-outcome-row]`;
  await c.gm.locator(`${M} [data-outcome-row="ga109-rich"] [data-remove-outcome]`).first().click();
  await c.gm.locator(`${M} [data-add-outcome-tier]`).first().click();
  await c.gm.locator(`${rows} [data-outcome-name]`).last().fill('Rich');
  await c.gm.locator(`${rows} [data-outcome-success-option="success"]`).last().click();
  await c.gm.locator(`${M} [data-checks-save]`).first().click();
  await expectState(c.gm, `${M} [data-checks-save]:disabled`, 'Checks, once saved');
  const newIds = await c.gm.evaluate(tierIdsNamed, { systemId, name: 'Rich' });
  // The check is stored first and its tasks after, so the row waits, and fails if none follows.
  const pruned = await c.gm.evaluate(storedSetsWithout, { ...where, tierId: 'ga109-rich' });
  await taskEditor(c, system(systemId), where.taskId);
  await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="validation"]`).first().click();
  await expectState(c.gm, ROUTED_BLOCK, 'the Validation row for the unassigned outcome');
  // Save is off with no unsaved change too, so an edit first leaves Validation alone to block it.
  await c.gm.locator(`${TASK_EDITOR} [data-gathering-task-tab="overview"]`).first().click();
  await c.gm
    .locator(`${TASK_EDITOR} [data-gathering-task-field="name"]`)
    .first()
    .fill('GA109 edit');
  const save = c.gm.locator(SAVE_TASK).first();
  const saveOff = (await save.isDisabled()) && ((await save.getAttribute('title')) ?? '');
  await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
  const spent = { actorId: c.ids.actorId, environmentId: SPEC.environmentId };
  const before = await c.gm.evaluate(spentState, spent);
  const refused = await gather(c, where);
  const afterState = await c.gm.evaluate(spentState, spent);
  const listed = Object.fromEntries(pruned.sets.map((set) => [set.id, set.ids.join(',')]));
  const note = expectFacts(
    { newIds, pruned, saveOff, refused },
    {
      'the new outcome has a new id': newIds.length === 1 && newIds[0] !== 'ga109-rich',
      'no set lists the removed outcome': listed['ga109-set-rich'] === '',
      'the other set keeps its outcome': listed['ga109-set-steady'] === 'ga109-steady',
      'after an edit, Validation blocks Save on the new outcome': saveOff.includes('"Rich"'),
      'the attempt on the new outcome is refused': !refused.accepted,
      'it spent nothing': withoutRuns(before) === withoutRuns(afterState),
      'and the Journal keeps it, closed':
        refused.status === 'cancelled' && historyOf(afterState) === historyOf(before) + 1,
    },
    'an outcome replaced by a new one of the same name'
  );
  return { page: c.gm, root: '#sidebar', size: null, note };
});

/**
 * In-page: store run `runId`'s start snapshot as the released build did, which routed by name and
 * rolled no Progressive events: no routing marker, no ids on its sets and no events stamp
 * (`storeSnapshotsAsReleasedBuild`). True once stored so.
 */
export async function storeRunAsReleasedBuild({ actorId, runId }) {
  const actor = game.actors.get(actorId);
  const container = foundry.utils.deepClone(actor.getFlag('fabricate', 'gatheringRuns'));
  const snapshot = container?.active?.[runId]?.economyEvidence?.runtimeSnapshot;
  if (!snapshot) return false;
  // A flag write merges, so the marker is cleared rather than deleted.
  snapshot.routing = null;
  if (snapshot.rules) snapshot.rules.progressiveEvents = null;
  for (const group of snapshot.task?.resultGroups ?? []) group.checkOutcomeIds = [];
  await actor.setFlag('fabricate', 'gatheringRuns', container);
  game.fabricate.getGatheringRunManager().invalidateCache?.(actor);
  const stored = actor.getFlag('fabricate', 'gatheringRuns')?.active?.[runId];
  const groups = stored?.economyEvidence?.runtimeSnapshot?.task?.resultGroups ?? [];
  const kept = stored?.economyEvidence?.runtimeSnapshot;
  return (
    kept?.routing == null &&
    kept?.rules?.progressiveEvents == null &&
    groups.length > 0 &&
    groups.every((group) => (group.checkOutcomeIds ?? []).length === 0)
  );
}

const timedUpgradeRow = routedRow('GA110', async (c, where) => {
  const actorId = c.ids.actorId;
  const awards = await c.gm.evaluate(storeRoutedWorld, {
    ...where,
    tiers: [
      { id: 'ga110-failure', name: 'Failure', success: false, dc: -100 },
      { id: 'ga110-success', name: 'Success', success: true, dc: 0 },
    ],
    formula: '1d1 + 30',
    policy: 'never',
    sets: [
      { id: 'ga110-set-other', name: 'Bountiful' },
      { id: 'ga110-set-success', name: 'Success' },
    ],
    version: '1.38.0',
    hours: 2,
  });
  const runId = await c.gm.evaluate(startTimedRun, {
    actorId,
    environmentId: SPEC.environmentId,
    taskId: where.taskId,
  });
  const released = await c.gm.evaluate(storeRunAsReleasedBuild, { actorId, runId });
  await c.reloadGm();
  await c.hideNotifications();
  const upgraded = await c.gm.evaluate(storedSets, where);
  await c.gm.evaluate((seconds) => game.time.advance(seconds), TWO_HOURS);
  // A Routed run asks its player for the roll, so the clock alone never finishes it.
  const pressed = await finishInJournal(c, runId);
  const run = await c.gm.evaluate(awaitRunSettled, { actorId, runId });
  const awarded = await c.gm.evaluate(runComponents, { actorId, runId });
  const note = expectFacts(
    { released, upgraded, pressed, run, awarded },
    {
      'the run was stored as the released build stored it': released,
      'the reload upgraded the world': upgraded.version !== '1.38.0',
      'its player finished the run in the Journal': run?.status === 'succeeded',
      'it awards the set its outcome named': awarded.join(',') === awards['ga110-set-success'],
    },
    'a timed run started before the upgrade'
  );
  return { page: c.gm, root: '#sidebar', size: null, note };
});

export const ROUTED_ASSIGN_ROWS = Object.freeze([assignRow, replacedTierRow, timedUpgradeRow]);
