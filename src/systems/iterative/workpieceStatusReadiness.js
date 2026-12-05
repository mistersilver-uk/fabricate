/**
 * Readiness for Workpiece Statuses and Every-session Effects (`resolution-modes` § Iterative
 * Validation): their library rows, an action's unknown status targets, a status rule's unknown
 * ids, and which of their critical issues refuse a new start. `iterativeReadiness.js` dispatches here.
 */
import { iterativeStepsOf } from '../../models/iterativeStepConfig.js';
import { arrayOrEmpty, trimString } from '../../utils/scalars.js';
import { everySessionEntryFaults } from '../normalize/everySessionEffects.js';
import { presentNonArray } from '../normalize/iterativeLibrary.js';
import { stepCounterRules } from '../normalize/iterativeRuleLists.js';
import { workpieceStatusFault } from '../normalize/workpieceStatuses.js';

import { carriedAdjustmentIds } from './adjustmentReadiness.js';
import { everySessionExpressionCodes } from './expressionReadiness.js';
import { iterativeTermsSubset } from './iterativeTerms.js';
import {
  actionStatusIds,
  everySessionStatusIds,
  statusIdsOf,
  statusReads,
} from './workpieceStatusPhase.js';

export const STATUS_READINESS_MESSAGES = Object.freeze({
  iterativeUnknownStatus: 'A status reference names a status that does not exist.',
  iterativeStatusNameInvalid: 'A status has no name, or shares its name with another.',
});

/** The library entity kinds whose issues {@link statusStartBlocks} judges. */
export const STATUS_ENTITY_KINDS = new Set(['status', 'everySession']);

/** The every-session codes the `everySession` phase refuses on, so each refuses every new start; an unknown circumstance joins them. */
const EVERY_SESSION_START_BLOCKERS = new Set([
  'iterativeInvalidEntry',
  'iterativeInvalidRule',
  'iterativeInvalidExpression',
  'iterativeExplodeUnbounded',
  'iterativeUnknownStatus',
  'iterativeUnknownCircumstance',
  'iterativeUnknownRecipeValue',
]);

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
 * The library rows of the statuses and every-session effects, `{ record, code, entityKind }` with
 * `entityKind` `'status'` or `'everySession'`; `ruleCodes(rules)` judges a rule list.
 */
export function statusLibraryRows(context, ruleCodes) {
  const { statuses, everySession } = context.library;
  const rows = (entityKind, record, codes) =>
    [...new Set(codes)].map((code) => ({ record, code, entityKind }));
  const listRows = (kind, list) =>
    presentNonArray(list) ? rows(kind, null, ['iterativeInvalidEntry']) : [];
  return [
    ...listRows('status', statuses),
    ...(Array.isArray(statuses) ? statuses : []).flatMap((status) =>
      rows('status', status, statusCodes(status, statuses))
    ),
    ...listRows('everySession', everySession),
    ...everySessionEntryFaults(Array.isArray(everySession) ? everySession : []).flatMap((row) =>
      rows('everySession', row.entry, everySessionCodes(row, context, ruleCodes))
    ),
  ];
}

/**
 * Every status the recipe can reach: through its allowed actions, its step rules, the While rules
 * and amounts of the Action Adjustments it carries, or any every-session entry.
 */
function statusIdsReached(recipe, library) {
  const steps = iterativeStepsOf(recipe).flatMap((view) => statusIdsOf(stepCounterRules(view)));
  const everySession = everySessionStatusIds(library);
  const { actions } = iterativeTermsSubset(recipe, library);
  const carried = carriedAdjustmentIds(library, actions);
  const adjustments = arrayOrEmpty(library?.actionAdjustments).flatMap((entry) =>
    carried.has(entry?.id)
      ? [
          ...statusIdsOf(entry?.when?.rules),
          ...statusReads(entry?.amount, entry?.target === 'cost' ? 'cost' : 'actionAdjustment'),
        ]
      : []
  );
  return new Set([...actions.flatMap(actionStatusIds), ...steps, ...adjustments, ...everySession]);
}

/**
 * Whether a critical status or every-session issue refuses a new start of `recipe`: an
 * every-session one does for every recipe when the `everySession` phase would refuse on it, and a status one only
 * when the recipe reaches that status, or any status for a list kept as authored.
 */
export function statusStartBlocks(issue, recipe, system) {
  if (issue.entityKind === 'everySession') return EVERY_SESSION_START_BLOCKERS.has(issue.code);
  const reached = statusIdsReached(recipe, system?.iterative);
  return issue.entityId === null ? reached.size > 0 : reached.has(issue.entityId);
}
