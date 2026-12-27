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

/** A d100 task's results are its drop rules, so its Results tab is named Drops. */
const D100_RESULTS = Object.freeze({
  icon: 'fas fa-dice-d20',
  labelKey: 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Drops',
  label: 'Drops',
});

/** `tab` as a task under `mode` names it; the id never changes, so routes and hooks hold. */
export function taskTabFor(tab, mode) {
  return mode === 'd100' && tab?.id === 'results' ? { ...tab, ...D100_RESULTS } : tab;
}

/** The tabs under `mode`; a d100 task's Drops tab counts its drop rules. */
export function taskTabsFor(mode, dropCount = 0) {
  return TASK_TABS.map((tab) => {
    const named = taskTabFor(tab, mode);
    return named === tab ? tab : { ...named, count: dropCount };
  });
}
