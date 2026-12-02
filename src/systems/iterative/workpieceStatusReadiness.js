/**
 * Readiness for Workpiece Statuses and Every-session Effects (`resolution-modes` § Iterative
 * Validation): their library issues, an action's unknown status targets, a status rule's unknown
 * ids, and which of their critical issues refuse a new start. `iterativeReadiness.js` dispatches here.
 */
import { iterativeStepsOf } from '../../models/iterativeStepConfig.js';
import { arrayOrEmpty, trimString } from '../../utils/scalars.js';
import { everySessionEntryFaults } from '../normalize/everySessionEffects.js';
import { iterativeEntryFault } from '../normalize/iterativeLibrary.js';
import { workpieceStatusFault } from '../normalize/workpieceStatuses.js';

import { carriedAdjustmentIds } from './adjustmentReadiness.js';
import { analyzeIterativeExpression } from './expression.js';
import { everySessionExpressionCodes } from './expressionReadiness.js';
import { iterativeTermsSubset } from './iterativeTerms.js';

export const STATUS_READINESS_MESSAGES = Object.freeze({
  iterativeUnknownStatus: 'A status reference names a status that does not exist.',
  iterativeStatusNameInvalid: 'A status has no name, or shares its name with another.',
});

/** The library entity kinds whose issues {@link statusStartBlocks} judges. */
export const STATUS_ENTITY_KINDS = new Set(['status', 'everySession']);

/** The every-session codes phase 7 refuses on, so each refuses every new start. */
const EVERY_SESSION_START_BLOCKERS = new Set([
  'iterativeInvalidEntry',
  'iterativeInvalidRule',
  'iterativeInvalidExpression',
  'iterativeExplodeUnbounded',
  'iterativeUnknownStatus',
  'iterativeUnknownRecipeValue',
]);

const presentNonArray = (value) => value != null && !Array.isArray(value);
const nameKey = (label) => trimString(label).toLowerCase();

/** An action's codes for a status effect naming a status the library lacks. */
export function statusActionCodes(action, { libraryStatusIds }) {
  const named = arrayOrEmpty(action?.effects)
    .filter((effect) => effect?.target?.kind === 'status')
    .map((effect) => effect.target.statusId);
  return named.some((id) => typeof id === 'string' && !libraryStatusIds.has(id))
    ? ['iterativeUnknownStatus']
    : [];
}

function statusCodes(status, statuses) {
  const key = nameKey(status?.label);
  const clash = statuses.some((other) => other !== status && nameKey(other?.label) === key);
  return [
    ...(workpieceStatusFault(status) ? ['iterativeInvalidEntry'] : []),
    ...(key === '' || clash ? ['iterativeStatusNameInvalid'] : []),
  ];
}

function everySessionCodes({ entry, fault }, context, ruleCodes) {
  if (fault) return ['iterativeInvalidEntry'];
  return [
    ...(context.libraryCounterIds.has(entry.target.counterId) ? [] : ['iterativeUnknownCounter']),
    ...ruleCodes(arrayOrEmpty(entry.when?.rules)),
    ...everySessionExpressionCodes(entry, context),
  ];
}

/**
 * The library issues of the statuses and every-session effects, `entityKind` `'status'` or
 * `'everySession'`; `libraryIssue` builds each one and `ruleCodes(rules)` judges a rule list.
 */
export function statusLibraryIssues(system, context, libraryIssue, ruleCodes) {
  const { statuses, everySession } = context.library;
  const issues = (kind, record, codes) =>
    [...new Set(codes)].map((code) => libraryIssue(system, record, code, kind));
  const listIssues = (kind, list) =>
    presentNonArray(list) ? issues(kind, null, ['iterativeInvalidEntry']) : [];
  return [
    ...listIssues('status', statuses),
    ...(Array.isArray(statuses) ? statuses : []).flatMap((status) =>
      issues('status', status, statusCodes(status, statuses))
    ),
    ...listIssues('everySession', everySession),
    ...everySessionEntryFaults(Array.isArray(everySession) ? everySession : []).flatMap((row) =>
      issues('everySession', row.entry, everySessionCodes(row, context, ruleCodes))
    ),
  ];
}

const statusIdsOf = (rules) =>
  arrayOrEmpty(rules).flatMap((rule) =>
    rule?.source === 'status' ? arrayOrEmpty(rule.statusIds) : []
  );

const statusReads = (text, profile) =>
  arrayOrEmpty(analyzeIterativeExpression(text, profile).roots.status);

function actionStatusIds(action) {
  const effects = arrayOrEmpty(action?.effects).filter(
    (entry) => iterativeEntryFault('effect', entry) === null
  );
  return [
    ...effects.filter((entry) => entry.target.kind === 'status').map((e) => e.target.statusId),
    ...statusIdsOf(action?.availability?.rules),
    ...arrayOrEmpty(action?.effects).flatMap((entry) => statusIdsOf(entry?.when?.rules)),
    ...arrayOrEmpty(action?.costs).flatMap((entry) => statusReads(entry?.amount, 'cost')),
    ...effects.flatMap((entry) =>
      statusReads(entry.amount, entry.target.kind === 'status' ? 'duration' : 'effect')
    ),
  ];
}

/**
 * Every status the recipe can reach: through its allowed actions, its step rules, the While rules
 * of the Modifiers it carries, or any every-session entry.
 */
function statusIdsReached(recipe, library) {
  const steps = iterativeStepsOf(recipe).flatMap((view) => [
    ...statusIdsOf(view.iterative?.success),
    ...statusIdsOf(view.iterative?.failure),
    ...view.resultGroups.flatMap((group) =>
      arrayOrEmpty(group?.producedWhen).flatMap((line) => statusIdsOf(line?.rules))
    ),
  ]);
  const everySession = everySessionEntryFaults(
    Array.isArray(library?.everySession) ? library.everySession : []
  ).flatMap(({ entry }) => [
    ...statusIdsOf(entry?.when?.rules),
    ...statusReads(entry?.amount, 'everySession'),
  ]);
  const { actions } = iterativeTermsSubset(recipe, library);
  const carried = carriedAdjustmentIds(library, actions);
  const modifiers = arrayOrEmpty(library?.actionAdjustments)
    .filter((entry) => carried.has(entry?.id))
    .flatMap((entry) => statusIdsOf(entry?.when?.rules));
  return new Set([...actions.flatMap(actionStatusIds), ...steps, ...modifiers, ...everySession]);
}

/**
 * Whether a critical status or every-session issue refuses a new start of `recipe`: an
 * every-session one does for every recipe when phase 7 would refuse on it, and a status one only
 * when the recipe reaches that status, or any status for a list kept as authored.
 */
export function statusStartBlocks(issue, recipe, system) {
  if (issue.entityKind === 'everySession') return EVERY_SESSION_START_BLOCKERS.has(issue.code);
  const reached = statusIdsReached(recipe, system?.iterative);
  return issue.entityId === null ? reached.size > 0 : reached.has(issue.entityId);
}
