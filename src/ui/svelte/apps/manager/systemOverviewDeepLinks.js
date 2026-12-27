/**
 * Where a Validation issue deep-links: its group (an issue `kind`, or the `entityKind` of a
 * library entity) maps to the view it opens and the open helper that selects the record there.
 * `sessions` and `statusesAndAdjustments` open the Sessions screen, which holds each. A group with
 * no entry, a `system` blocker among them, has no link. `overviewIssueGroup(issue)` names the
 * group the Validation tab lists an issue under.
 */

/** The Validation group of each library entity kind that has its own; the table is append-only. */
const ENTITY_VALIDATION_GROUPS = Object.freeze({
  counter: 'counter',
  action: 'action',
  actionAdjustment: 'statusesAndAdjustments',
  status: 'statusesAndAdjustments',
  everySession: 'sessions',
  circumstance: 'sessions',
});

/**
 * The Validation group of `issue`: `sessions` for the unreadable supply policy, the group of its
 * library entity in `ENTITY_VALIDATION_GROUPS`, else its `kind`.
 */
export function overviewIssueGroup(issue) {
  if (issue?.kind === 'system' && issue.code === 'iterativeSessionSupplyInvalid') return 'sessions';
  const entityKind = issue?.entityKind;
  const libraryEntity =
    issue?.kind === 'system' && Object.hasOwn(ENTITY_VALIDATION_GROUPS, entityKind);
  return libraryEntity ? ENTITY_VALIDATION_GROUPS[entityKind] : issue?.kind;
}

/** Entity kinds that open their own editor, or the Tasks library, in place of their group's link. */
const ENTITY_LINKS = new Set([
  'gatheringTask',
  'gatheringCheck',
  'gatheringLibrary',
  'gatheringRules',
]);

/** The `links` key an issue opens through: its entity's own, else its group's. */
export function issueLinkKey(issue) {
  return ENTITY_LINKS.has(issue?.entityKind) ? issue.entityKind : overviewIssueGroup(issue);
}

/**
 * @param {object} open The root's open helpers, each taking the record id;
 *   `openGatheringSection` takes the gathering tab to open, then the settings tab.
 * @returns {{ links: object, selectIssue: (issue: object) => void }}
 */
export function createOverviewDeepLinks({
  editRecipe,
  editEnvironment,
  editComponent,
  editGatheringTask,
  openGatheringSection,
  openChecks,
  openCounter,
  openAction,
  openSessions,
}) {
  const environmentLink = {
    view: 'environment-edit',
    targetId: (issue) => issue.environmentId,
    open: editEnvironment,
  };
  const sessionsLink = {
    view: 'iterative-sessions',
    targetId: (issue) => issue.entityId,
    open: openSessions,
  };
  const links = {
    recipe: { view: 'recipe-edit', targetId: (issue) => issue.entityId, open: editRecipe },
    environment: environmentLink,
    task: environmentLink,
    event: environmentLink,
    salvage: { view: 'component-edit', targetId: (issue) => issue.entityId, open: editComponent },
    counter: { view: 'iterative-counters', targetId: (issue) => issue.entityId, open: openCounter },
    action: {
      view: 'iterative-action-edit',
      targetId: (issue) => issue.entityId,
      open: openAction,
    },
    sessions: sessionsLink,
    statusesAndAdjustments: sessionsLink,
    gatheringTask: {
      view: 'gathering-task-edit',
      targetId: (issue) => issue.entityId,
      open: editGatheringTask,
    },
    gatheringCheck: { view: 'checks-gathering', targetId: () => 'gathering', open: openChecks },
    gatheringLibrary: { view: 'environments', targetId: () => 'tasks', open: openGatheringSection },
    gatheringRules: {
      view: 'environments',
      targetId: () => 'rules',
      open: (tab) => openGatheringSection('settings', tab),
    },
  };

  function selectIssue(issue) {
    if (!issue) return;
    const key = issueLinkKey(issue);
    const target = Object.hasOwn(links, key) ? links[key] : null;
    const id = target?.targetId(issue);
    if (id) target.open(id);
  }

  return { links, selectIssue };
}
