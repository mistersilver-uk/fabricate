/**
 * Where a Validation issue deep-links: its group (an issue `kind`, or the `entityKind` of a
 * library entity) maps to the view it opens and the open helper that selects the record there.
 * `sessions` and `statusesAdjustmentsAndValues` open the Sessions screen, which holds each. A group with no entry, a
 * `system` blocker among them, has no link. `overviewIssueGroup(issue)` names the group the
 * Validation tab lists an issue under.
 */

/** The Validation group of each library entity kind that has its own; the table is append-only. */
const ENTITY_VALIDATION_GROUPS = Object.freeze({
  counter: 'counter',
  action: 'action',
  actionAdjustment: 'statusesAdjustmentsAndValues',
  recipeValue: 'statusesAdjustmentsAndValues',
  status: 'statusesAdjustmentsAndValues',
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

/**
 * @param {object} open The root's open helpers, each taking the record id.
 * @returns {{ links: object, selectIssue: (issue: object) => void }}
 */
export function createOverviewDeepLinks({
  editRecipe,
  editEnvironment,
  editComponent,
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
    statusesAdjustmentsAndValues: sessionsLink,
  };

  function selectIssue(issue) {
    if (!issue) return;
    const group = overviewIssueGroup(issue);
    const target = Object.hasOwn(links, group) ? links[group] : null;
    const id = target?.targetId(issue);
    if (id) target.open(id);
  }

  return { links, selectIssue };
}
