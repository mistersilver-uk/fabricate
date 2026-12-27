import { gatheringModeIcon } from '../gatheringModeOptions.js';
import { taskShownCount } from '../gatheringTaskCounts.js';

/**
 * The gathering task editor's tabs, in order: the tab strip draws every one, and the readiness
 * rows are grouped under each tab but Validation, so a row's group and its View target are
 * always a tab the editor draws.
 */
export const TASK_TABS = Object.freeze([
  {
    id: 'overview',
    icon: 'fas fa-circle-info',
    labelKey: 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Overview',
    label: 'Overview',
  },
  {
    id: 'results',
    icon: 'fas fa-box-open',
    labelKey: 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Results',
    label: 'Results',
  },
  {
    id: 'validation',
    icon: 'fas fa-clipboard-check',
    labelKey: 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Validation',
    label: 'Validation',
  },
]);

/** A d100 task's Failure tab, drawn after Drops while the system can fail an attempt. */
export const FAILURE_TAB = Object.freeze({
  id: 'failure',
  icon: 'fas fa-circle-xmark',
  labelKey: 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Failure',
  label: 'Failure',
});

const RESULTS_NAME = {
  labelKey: 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Results',
  label: 'Results',
};

/** Each mode's Results tab, under its mode's own icon: d100's holds its drop rules, so it is
 * Drops, and Progressive's its award steps. */
const MODE_RESULTS = Object.freeze({
  simple: { ...RESULTS_NAME, icon: gatheringModeIcon('simple') },
  d100: {
    icon: gatheringModeIcon('d100'),
    labelKey: 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Drops',
    label: 'Drops',
  },
  routed: { ...RESULTS_NAME, icon: gatheringModeIcon('routed') },
  progressive: {
    icon: gatheringModeIcon('progressive'),
    labelKey: 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.AwardSteps',
    label: 'Award steps',
  },
});

const modeOf = (mode) => (mode === 'straight' ? 'simple' : mode);

/** `tab` as a task under `mode` names it; the id never changes, so routes and hooks hold. */
export function taskTabFor(tab, mode) {
  const named = MODE_RESULTS[modeOf(mode)];
  return named && tab?.id === 'results' ? { ...tab, ...named } : tab;
}

/**
 * What the Results tab counts under `mode`, as the header and the task rows count it, with
 * `check` the system's gathering check; null while the task has no mode.
 */
export function resultTabCount(task, mode, check) {
  const branch = modeOf(mode);
  if (!Object.hasOwn(MODE_RESULTS, branch ?? '')) return null;
  return taskShownCount(task, branch, { system: { gatheringCraftingCheck: check } });
}

/**
 * The tabs under `mode`; its Results tab counts `resultCount` where a number, and
 * `failureCount`, a number while a d100 system can fail an attempt, adds the Failure tab after
 * Drops with that count.
 */
export function taskTabsFor(mode, resultCount = null, failureCount = null) {
  return TASK_TABS.flatMap((tab) => {
    const named = taskTabFor(tab, mode);
    if (named === tab) return [tab];
    const results = Number.isInteger(resultCount) ? { ...named, count: resultCount } : named;
    return Number.isInteger(failureCount) && modeOf(mode) === 'd100'
      ? [results, { ...FAILURE_TAB, count: failureCount }]
      : [results];
  });
}
