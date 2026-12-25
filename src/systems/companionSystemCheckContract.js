/**
 * The tables and answers of the System Check members, `describeSystemCheck` and `rollSystemCheck`.
 * A Foundry-free leaf beside `companionContract.js`, which declares their rows, tokens and the
 * `ownerAction` call site; behaviour lives in `companionSystemCheck.js`.
 */

import { COMPANION_OUTCOMES } from './companionContract.js';

/** The activities a System Check Reference names, each its own check slot on the system. */
export const SYSTEM_CHECK_KINDS = Object.freeze(['crafting', 'salvage', 'gathering']);

/** `describeSystemCheck`'s table; `read` is the description, and no key interpolates anything. */
export const SYSTEM_CHECK_DESCRIBE_MESSAGE_KEYS = Object.freeze({
  [COMPANION_OUTCOMES.read]: 'FABRICATE.Check.System.Describe.Read',
  [COMPANION_OUTCOMES.systemNotFound]: 'FABRICATE.Check.System.Describe.SystemNotFound',
  [COMPANION_OUTCOMES.invalidCheckKind]: 'FABRICATE.Check.System.Describe.InvalidCheckKind',
  [COMPANION_OUTCOMES.notReady]: 'FABRICATE.Check.System.Describe.NotReady',
});

/** `rollSystemCheck`'s table; `RollFailed` needs `detail`, and the rest interpolate nothing. */
export const SYSTEM_CHECK_ROLL_MESSAGE_KEYS = Object.freeze({
  [COMPANION_OUTCOMES.checkPassed]: 'FABRICATE.Check.System.Roll.Passed',
  [COMPANION_OUTCOMES.checkFailed]: 'FABRICATE.Check.System.Roll.Failed',
  [COMPANION_OUTCOMES.rolled]: 'FABRICATE.Check.System.Roll.Rolled',
  [COMPANION_OUTCOMES.rollFailed]: 'FABRICATE.Check.System.Roll.RollFailed',
  [COMPANION_OUTCOMES.cancelled]: 'FABRICATE.Check.System.Roll.Cancelled',
  [COMPANION_OUTCOMES.checkModeUnsupported]: 'FABRICATE.Check.System.Roll.CheckModeUnsupported',
  [COMPANION_OUTCOMES.systemNotFound]: 'FABRICATE.Check.System.Roll.SystemNotFound',
  [COMPANION_OUTCOMES.invalidCheckKind]: 'FABRICATE.Check.System.Roll.InvalidCheckKind',
  [COMPANION_OUTCOMES.engineUnavailable]: 'FABRICATE.Check.System.Roll.EngineUnavailable',
  [COMPANION_OUTCOMES.invalidRollDecision]: 'FABRICATE.Check.System.Roll.InvalidRollDecision',
  [COMPANION_OUTCOMES.evaluationInvalid]: 'FABRICATE.Check.System.Roll.EvaluationInvalid',
  [COMPANION_OUTCOMES.targetUnresolved]: 'FABRICATE.Check.System.Roll.TargetUnresolved',
  [COMPANION_OUTCOMES.poolUnresolved]: 'FABRICATE.Check.System.Roll.PoolUnresolved',
  [COMPANION_OUTCOMES.invalidCallSite]: 'FABRICATE.Check.System.Roll.InvalidCallSite',
  [COMPANION_OUTCOMES.notElected]: 'FABRICATE.Check.System.Roll.NotElected',
  [COMPANION_OUTCOMES.gmOnly]: 'FABRICATE.Check.System.Roll.GMOnly',
  [COMPANION_OUTCOMES.noActor]: 'FABRICATE.Check.System.Roll.NoActor',
  [COMPANION_OUTCOMES.notReady]: 'FABRICATE.Check.System.Roll.NotReady',
});

/** The rolled outcomes: each answers `success: true`, since the check rolled whichever way it landed. */
const ROLLED_OUTCOMES = Object.freeze([
  COMPANION_OUTCOMES.checkPassed,
  COMPANION_OUTCOMES.checkFailed,
  COMPANION_OUTCOMES.rolled,
]);

/** A frozen copy of a list, or `[]`. */
const frozenList = (list) => Object.freeze(Array.isArray(list) ? [...list] : []);

/** A frozen copy of a dice pool, its face rules and additional dice frozen too. */
const frozenPool = (pool) =>
  Object.freeze(
    Object.fromEntries(
      Object.entries(pool).map(([key, value]) => [
        key,
        value && typeof value === 'object' ? Object.freeze({ ...value }) : value,
      ])
    )
  );

/** A routed slot's tiers, frozen; `null` on a read that is not routed, `[]` on a refusal. */
function frozenTiers(read, tiers) {
  if (read && tiers === null) return null;
  return Object.freeze(
    (read && Array.isArray(tiers) ? tiers : []).map((t) => Object.freeze({ ...t }))
  );
}

/**
 * Build `describeSystemCheck`'s answer; a refusal answers every described field, `target`
 * included, `null`, both lists empty and `outcomeTiers` `[]`. `modifiers` rows are frozen as given, so the caller decides whether `expression` rides.
 */
export function systemCheckDescription(outcome, record = null) {
  const read = outcome === COMPANION_OUTCOMES.read;
  const field = (key) => (read ? (record?.[key] ?? null) : null);
  return Object.freeze({
    success: read,
    enabled: read ? record?.enabled === true : null,
    name: field('name'),
    product: field('product'),
    resolutionMode: field('resolutionMode'),
    formula: field('formula'),
    target: read && record?.target ? Object.freeze({ ...record.target }) : null,
    pool: read && record?.pool ? frozenPool(record.pool) : null,
    modifierPolicy: field('modifierPolicy'),
    maxModifierPicks: field('maxModifierPicks'),
    highestModifierCount: field('highestModifierCount'),
    defaultModifierIds: frozenList(read ? record?.defaultModifierIds : null),
    modifiers: Object.freeze(
      (read && Array.isArray(record?.modifiers) ? record.modifiers : []).map((row) =>
        Object.freeze({ ...row, bounds: Object.freeze({ ...row.bounds }) })
      )
    ),
    withheldModifierIds:
      read && Array.isArray(record?.withheldModifierIds)
        ? frozenList(record.withheldModifierIds)
        : null,
    outcomeTiers: frozenTiers(read, record?.outcomeTiers),
    outcome,
    message:
      SYSTEM_CHECK_DESCRIBE_MESSAGE_KEYS[outcome] ??
      SYSTEM_CHECK_DESCRIBE_MESSAGE_KEYS[COMPANION_OUTCOMES.systemNotFound],
  });
}

/**
 * Build `rollSystemCheck`'s answer. `passed` is set only for a pass/fail grade, `outcomeId` only
 * for a routed one, and a refusal answers `total`, `margin` and `evaluation` as `null`.
 */
export function systemCheckRollResult(outcome, roll = null, messageData = null) {
  const rolled = ROLLED_OUTCOMES.includes(outcome);
  let passed = null;
  if (outcome === COMPANION_OUTCOMES.checkPassed) passed = true;
  else if (outcome === COMPANION_OUTCOMES.checkFailed) passed = false;
  const outcomeId = rolled ? (roll?.outcomeId ?? null) : null;
  const margin = rolled ? (roll?.margin ?? null) : null;
  const result = {
    success: rolled,
    passed,
    total: rolled ? (roll?.total ?? null) : null,
    outcomeId,
    margin,
    evaluation: rolled
      ? Object.freeze({
          formula: roll?.formula ?? null,
          target: roll?.target ?? null,
          appliedModifierIds: frozenList(roll?.appliedModifierIds),
          outcomeId,
          margin,
        })
      : null,
    outcome,
    message:
      SYSTEM_CHECK_ROLL_MESSAGE_KEYS[outcome] ??
      SYSTEM_CHECK_ROLL_MESSAGE_KEYS[COMPANION_OUTCOMES.rollFailed],
  };
  if (messageData) result.messageData = messageData;
  return Object.freeze(result);
}
