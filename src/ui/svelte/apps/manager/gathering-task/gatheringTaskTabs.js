import { gatheringModeOptions } from '../gatheringModeOptions.js';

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

const modeIcon = (mode) => gatheringModeOptions.find((option) => option.value === mode)?.icon;
const RESULTS_NAME = {
  labelKey: 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Results',
  label: 'Results',
};

/** Each mode's Results tab, under its mode's own icon: d100's holds its drop rules, so it is
 * Drops, and Progressive's its award steps. */
const MODE_RESULTS = Object.freeze({
  simple: { ...RESULTS_NAME, icon: modeIcon('simple') },
  d100: {
    icon: modeIcon('d100'),
    labelKey: 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Drops',
    label: 'Drops',
  },
  routed: { ...RESULTS_NAME, icon: modeIcon('routed') },
  progressive: {
    icon: modeIcon('progressive'),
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
 * What the Results tab counts under `mode`: d100's drop rules, Routed's result sets,
 * Progressive's steps, the engine's first success set's results, and Simple's sets, its Failure
 * set only while `failureAwarded`, its check on and results on failure allowed.
 */
export function resultTabCount(task, mode, failureAwarded = false) {
  const sets = Array.isArray(task?.resultGroups) ? task.resultGroups : [];
  const success = sets.filter((set) => set?.role !== 'failure');
  const branch = modeOf(mode);
  if (branch === 'd100') return Array.isArray(task?.dropRows) ? task.dropRows.length : 0;
  if (branch === 'routed') return success.length;
  if (branch === 'progressive') return success[0]?.results?.length ?? 0;
  if (branch !== 'simple') return null;
  const failing = failureAwarded && sets.some((set) => set?.role === 'failure') ? 1 : 0;
  return success.length + failing;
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
