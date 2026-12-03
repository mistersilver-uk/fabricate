/**
 * The Validation tab's grouping of the iterative readiness codes. Its only local import is
 * `iterativeFaultCopy.js` (which imports only `checksCopy.js`), so a hand-listed closure adds those
 * two paths; that module holds the words, and its `ITERATIVE_ISSUE_KEYS`, `ITERATIVE_ISSUE_NAMED_KEYS` and
 * `iterativeIssueSentence` are re-exported here. `overviewIssueGroup(issue)` names the group an
 * issue is listed under.
 */
export {
  ITERATIVE_ISSUE_KEYS,
  ITERATIVE_ISSUE_NAMED_KEYS,
  iterativeIssueSentence,
} from './iterativeFaultCopy.js';

/** The Validation group of each library entity kind that has its own; the table is append-only. */
const LIBRARY_ENTITY_GROUPS = Object.freeze({
  counter: 'counter',
  action: 'action',
  actionAdjustment: 'statuses',
  recipeValue: 'statuses',
  status: 'statuses',
  everySession: 'sessions',
  circumstance: 'sessions',
});

/**
 * The Validation group of `issue`: `sessions` for the unreadable supply policy, the group of its
 * library entity in `LIBRARY_ENTITY_GROUPS`, else its `kind`.
 */
export function overviewIssueGroup(issue) {
  if (issue?.kind === 'system' && issue.code === 'iterativeSessionSupplyInvalid') return 'sessions';
  const entityKind = issue?.entityKind;
  const libraryEntity =
    issue?.kind === 'system' && Object.hasOwn(LIBRARY_ENTITY_GROUPS, entityKind);
  return libraryEntity ? LIBRARY_ENTITY_GROUPS[entityKind] : issue?.kind;
}
