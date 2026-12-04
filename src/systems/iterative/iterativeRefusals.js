/**
 * Every refusal code the iterative runtime mints, and the only two builders of a refusal: `refuse`
 * for the engine's own value and `refusalReply` for a command reply. Codes are a public contract
 * with the UI copy, so no string here changes.
 */

/** Every reason an attempt, or the start of a step, can be refused. */
export const ITERATIVE_ATTEMPT_REFUSALS = Object.freeze({
  versionUnsupported: 'version-unsupported',
  stepEnded: 'step-ended',
  invalidEntry: 'invalid-entry',
  actionNotAllowed: 'action-not-allowed',
  unknownCounter: 'unknown-counter',
  prerequisiteUnmet: 'prerequisite-unmet',
  actionUnavailable: 'action-unavailable',
  costUnaffordable: 'cost-unaffordable',
  expressionInvalid: 'expression-invalid',
  rollUnavailable: 'roll-unavailable',
  checkMismatch: 'check-mismatch',
});

/** Every reason a material refuses an Iterative Attempt; nothing is spent for any. */
export const ITERATIVE_MATERIAL_REFUSALS = Object.freeze({
  short: 'material-short',
  choiceInvalid: 'material-choice-invalid',
  unavailable: 'material-unavailable',
});

/** Every reason a spend or an adjustment refuses; nothing is written for any. */
export const ITERATIVE_SUPPLY_REFUSALS = Object.freeze({
  empty: 'session-supply-empty',
  unavailable: 'session-supply-unavailable',
  grantsOff: 'session-grants-off',
  grantInvalid: 'session-grant-invalid',
});

/** The reasons the inspection of an attempt refuses before preflight. */
export const ITERATIVE_INSPECTION_REFUSALS = Object.freeze({
  stepNotStarted: 'step-not-started',
  stepTimePending: 'step-time-pending',
  actionNotFound: 'action-not-found',
  toolsUnavailable: 'tools-unavailable',
});

/** The craft gate's refusals when a Crafting Run starts; step-start refusals are in ATTEMPT. */
export const ITERATIVE_CRAFT_GATE_REFUSALS = Object.freeze({
  notReady: 'iterative-not-ready',
  recipePrerequisiteUnmet: 'recipe-prerequisite-unmet',
});

/** Expression reasons a start contribution carries to the Manager UI, not journal-run reasons. */
export const ITERATIVE_CONTRIBUTION_REFUSALS = Object.freeze({
  negativeAmount: 'negative-amount',
  nonFinite: 'non-finite',
});

/** The refusals a rest scan and a rest settlement answer. */
export const ITERATIVE_REST_REFUSALS = Object.freeze({
  notPending: 'rest-not-pending',
  notDue: 'rest-not-due',
});

/** The refusals that belong to the Crafting Run and its journal operations. */
export const ITERATIVE_RUN_REFUSALS = Object.freeze({
  lifecycleRefused: 'lifecycle-refused',
  staleRun: 'stale-run',
  recoveryRequired: 'recoveryRequired',
  executionInProgress: 'executionInProgress',
  gmRequired: 'gm-required',
  sourceActorNotFound: 'source-actor-not-found',
  unsupportedOperation: 'unsupported-operation',
  operationFailed: 'operation-failed',
});

/** A refusal; it changes nothing, and `detail` names what was refused. */
export const refuse = (reason, detail = {}) => ({ ok: false, reason, detail });

/** A refusal as a command reply: `detail` and `message` are present only when `fields` holds them. */
export function refusalReply(reason, fields = {}) {
  const reply = { success: false, reason };
  if (Object.hasOwn(fields, 'detail')) reply.detail = fields.detail;
  if (Object.hasOwn(fields, 'message')) reply.message = fields.message;
  return reply;
}

/** The error code a run write throws for each spend refusal, and the reason it answers. */
export const SUPPLY_ERROR_REASONS = new Map([
  ['SESSION_SUPPLY_EMPTY', ITERATIVE_SUPPLY_REFUSALS.empty],
  ['SESSION_SUPPLY_UNAVAILABLE', ITERATIVE_SUPPLY_REFUSALS.unavailable],
]);

/** The error code that carries the spend refusal `reason`, or `undefined` for any other. */
export const supplyErrorCode = (reason) =>
  [...SUPPLY_ERROR_REASONS].find(([, answered]) => answered === reason)?.[0];

const RUN = ITERATIVE_RUN_REFUSALS;

/** The refusal each code thrown before a plan is written answers; nothing was written for any. */
const PRE_PLAN_REASONS = new Map([
  ['STALE_RUN_REVISION', RUN.staleRun],
  ['EXECUTION_IN_PROGRESS', RUN.executionInProgress],
  ['EXECUTION_RECOVERY_REQUIRED', RUN.recoveryRequired],
  ['RUN_PAUSED', RUN.lifecycleRefused],
  ['RUN_NOT_FOUND', RUN.lifecycleRefused],
  ['STALE_RUN_STAGE', RUN.lifecycleRefused],
  ['PLAN_MISMATCH', RUN.lifecycleRefused],
  ['LEGACY_RUN', RUN.lifecycleRefused],
  ['LIFECYCLE_OPERATION_UNAVAILABLE', RUN.lifecycleRefused],
  ['UNSUPPORTED_RUN', RUN.lifecycleRefused],
  ...SUPPLY_ERROR_REASONS,
]);

/** The reply a thrown `{ code, message }` answers before a plan is written, else `null`. */
export function prePlanRefusal({ code, message }) {
  const reason = PRE_PLAN_REASONS.get(code);
  if (!reason) return null;
  return refusalReply(reason, reason === RUN.lifecycleRefused ? { message } : {});
}
