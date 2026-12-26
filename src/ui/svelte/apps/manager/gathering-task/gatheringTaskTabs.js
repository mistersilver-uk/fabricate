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

/** The ids of {@link TASK_TABS}, in order. */
export const TASK_TAB_IDS = Object.freeze(TASK_TABS.map((tab) => tab.id));
