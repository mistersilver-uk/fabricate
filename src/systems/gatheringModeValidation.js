/**
 * System validation's Gathering Resolution Mode findings, for a system whose gathering slice
 * stores its mode: each task a mode conversion switched off, no enabled task at all, a gathering
 * check that is off while the mode needs it, a Simple check switched on with no formula, which
 * rolls nothing, each task paying a currency the world cannot credit, which no attempt starts, and,
 * as an optional finding, a Progressive system whose rules keep events off. A system with no
 * stored mode raises none.
 */
import { permitsFailureResults } from '../utils/failureResultPolicy.js';

import { heldCurrencyBlockers } from './gatheringCurrencyBlockers.js';
import { resolveGatheringResolution } from './gatheringResolutionMode.js';
import { switchOffMarkerOf } from './gatheringSwitchOffMarker.js';
import { resolvesWithoutRoll } from './gatheringTaskModes.js';

/** `gathering` is `{ slice, tasks, world, currencyUnits }`: the system's raw slice, its tasks, the
 *  world and the world's currency units. */
export function collectGatheringModeIssues(system, gathering) {
  if (system?.features?.gathering !== true || !gathering) return [];
  const { slice, world } = gathering;
  const resolution = resolveGatheringResolution({ slice, system, world });
  if (resolution.source !== 'system') return [];
  const tasks = Array.isArray(gathering.tasks) ? gathering.tasks : [];
  const issues = tasks
    .filter((task) => switchOffMarkerOf(task))
    .map((task) => ({
      kind: 'task',
      entityKind: 'gatheringTask',
      entityId: String(task.id ?? ''),
      entityName: String(task.name ?? ''),
      severity: 'warning',
      code: 'taskSwitchedOff',
      message: 'The task was switched off when the system moved to one gathering mode.',
    }));
  issues.push(...unpaidCurrencyIssues(tasks, resolution, system, gathering.currencyUnits));
  if (tasks.every((task) => task?.enabled === false)) {
    issues.push({
      kind: 'system',
      entityKind: 'gatheringLibrary',
      entityId: null,
      entityName: String(system?.name ?? ''),
      severity: 'warning',
      code: 'noEnabledGatheringTask',
      message: 'No gathering task is enabled, so players have nothing to attempt.',
    });
  }
  if (!resolution.checkEnabled && !resolvesWithoutRoll(resolution.mode)) {
    issues.push({
      kind: 'system',
      entityKind: 'gatheringCheck',
      entityId: null,
      entityName: String(system?.name ?? ''),
      severity: 'critical',
      code: 'gatheringCheckOff',
      message: 'The gathering check is off, but the gathering mode needs it.',
    });
  }
  if (simpleCheckUnusable(resolution, system)) {
    issues.push({
      kind: 'system',
      entityKind: 'gatheringCheck',
      entityId: null,
      entityName: String(system?.name ?? ''),
      severity: 'warning',
      code: 'simpleCheckNoFormula',
      message:
        'The Simple check is on but has no formula, so attempts still award the Success set with no roll. Add a formula in Checks › Gathering, or turn the check off.',
    });
  }
  if (resolution.mode === 'progressive' && slice?.rules?.progressiveEvents === false) {
    issues.push({
      kind: 'system',
      entityKind: 'gatheringRules',
      entityId: null,
      entityName: String(system?.name ?? ''),
      severity: 'info',
      code: 'progressiveEventsOff',
      message:
        'Events are off for Progressive tasks: no attempt rolls one, but an event a check trigger forces still fires.',
    });
  }
  return issues;
}

/** A warning per enabled task with a currency row no attempt can credit, whoever gathers. */
function unpaidCurrencyIssues(tasks, resolution, system, units) {
  const stamp = { resolutionMode: resolution.mode, checkEnabled: resolution.checkEnabled };
  const currency = {
    currencyEnabled: system?.requirements?.currency?.enabled === true,
    units: Array.isArray(units) ? units : [],
    failureAwards: permitsFailureResults(system?.gatheringCraftingCheck?.failureResultPolicy),
  };
  return tasks
    .filter((task) => task?.enabled !== false)
    .filter((task) => heldCurrencyBlockers({ ...task, ...stamp }, currency).length > 0)
    .map((task) => ({
      kind: 'task',
      entityKind: 'gatheringTask',
      entityId: String(task.id ?? ''),
      entityName: String(task.name ?? ''),
      severity: 'warning',
      code: 'taskCurrencyUnpaid',
      message:
        'The task pays a currency this system or world cannot credit, so no attempt can start until it is fixed.',
    }));
}

/** Simple with its switch on but no active check: it behaves as off. */
function simpleCheckUnusable(resolution, system) {
  return (
    resolution.mode === 'simple' &&
    !resolution.checkEnabled &&
    system?.gatheringCraftingCheck?.enabled !== false
  );
}
