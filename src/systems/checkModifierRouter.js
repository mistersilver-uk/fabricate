/**
 * Places already resolved check benefits without selecting, bounding or rolling them.
 * Original contribution indices identify pre-rolls even when labels repeat.
 */

const SOURCES = new Set([
  'tool',
  'circumstance',
  'biome',
  'library',
  'situational',
  'advantage',
  'additionalDice',
  'group',
]);

/** The stable `code` of each guard that refuses a modifier placement. */
export const CHECK_MODIFIER_ERROR_CODES = Object.freeze({
  EVALUATION_PRODUCT_REQUIRED: 'EVALUATION_PRODUCT_REQUIRED',
  EVALUATION_DIRECTION_REQUIRED: 'EVALUATION_DIRECTION_REQUIRED',
  COUNT_DESTINATION_REQUIRED: 'COUNT_DESTINATION_REQUIRED',
  UNKNOWN_SOURCE: 'UNKNOWN_SOURCE',
  BOUGHT_DICE_OUTSIDE_COUNT_POOL: 'BOUGHT_DICE_OUTSIDE_COUNT_POOL',
  SCALAR_NOT_FINITE: 'SCALAR_NOT_FINITE',
  CONTRIBUTION_FORM_REQUIRED: 'CONTRIBUTION_FORM_REQUIRED',
  NEGATE_NOT_BOOLEAN: 'NEGATE_NOT_BOOLEAN',
  PRE_ROLL_EVIDENCE_NOT_SCALAR: 'PRE_ROLL_EVIDENCE_NOT_SCALAR',
  PRE_ROLL_EVIDENCE_MISMATCH: 'PRE_ROLL_EVIDENCE_MISMATCH',
  CONTRIBUTIONS_NOT_ARRAY: 'CONTRIBUTIONS_NOT_ARRAY',
  SCALAR_ADVANTAGE_OUTSIDE_COUNT_POOL: 'SCALAR_ADVANTAGE_OUTSIDE_COUNT_POOL',
  PRE_ROLL_RESULTS_NOT_ARRAY: 'PRE_ROLL_RESULTS_NOT_ARRAY',
  DUPLICATE_PRE_ROLL_RESULT: 'DUPLICATE_PRE_ROLL_RESULT',
  UNKNOWN_PRE_ROLL_RESULT: 'UNKNOWN_PRE_ROLL_RESULT',
  PRE_ROLL_TOTAL_NOT_FINITE: 'PRE_ROLL_TOTAL_NOT_FINITE',
  MISSING_PRE_ROLL_RESULT: 'MISSING_PRE_ROLL_RESULT',
});

function checkModifierError(code, message) {
  return Object.assign(new TypeError(message), { code });
}

/** The compatibility evaluation every caller places by until an engine activates another mode. */
export const SUM_OVER_EVALUATION = Object.freeze({
  product: 'sum',
  direction: 'over',
  target: Object.freeze({ source: 'fixed' }),
});

function placementOrder({ source, form }) {
  if (['tool', 'circumstance', 'biome'].includes(source)) return 0;
  if (source === 'library') return form === 'scalar' ? 1 : 2;
  if (source === 'situational') return 3;
  return source === 'advantage' ? 4 : 5;
}

/** Where one source's benefit lands for `evaluation`: `append`, `target`, `pool` or `threshold`. */
export function destinationFor(evaluation, source) {
  if (evaluation.product === 'sum') return evaluation.direction === 'over' ? 'append' : 'target';
  if (source === 'advantage' || source === 'additionalDice') return 'pool';
  return evaluation.pool?.modifierDestination === 'threshold' ? 'threshold' : 'pool';
}

/** A threshold benefit lowers a roll-high threshold and raises a roll-low one. */
export function benefitSign(destination, direction) {
  return destination === 'threshold' && direction === 'over' ? -1 : 1;
}

/** What a settled pre-roll moved its destination by: its total, subtracted when `negate`. */
export function preRollBenefit(entry) {
  return entry?.negate === true ? -entry.total : entry?.total;
}

function addBenefit(plan, destination, value) {
  if (destination === 'target') plan.targetDelta += value;
  if (destination === 'threshold') {
    plan.thresholdDelta += benefitSign(destination, plan.direction) * value;
  }
  if (destination === 'pool') plan.poolDelta += value;
}

function validateEvaluation(evaluation) {
  if (!['sum', 'count'].includes(evaluation?.product)) {
    throw checkModifierError(
      CHECK_MODIFIER_ERROR_CODES.EVALUATION_PRODUCT_REQUIRED,
      'A sum or count evaluation is required'
    );
  }
  if (!['over', 'under'].includes(evaluation.direction)) {
    throw checkModifierError(
      CHECK_MODIFIER_ERROR_CODES.EVALUATION_DIRECTION_REQUIRED,
      'An over or under direction is required'
    );
  }
  if (
    evaluation.product === 'count' &&
    !['pool', 'threshold'].includes(evaluation.pool?.modifierDestination)
  ) {
    throw checkModifierError(
      CHECK_MODIFIER_ERROR_CODES.COUNT_DESTINATION_REQUIRED,
      'A count modifier destination is required'
    );
  }
}

function validateSource(source, evaluation) {
  if (!SOURCES.has(source))
    throw checkModifierError(
      CHECK_MODIFIER_ERROR_CODES.UNKNOWN_SOURCE,
      'Unknown contribution source'
    );
  if (source === 'additionalDice' && evaluation.product !== 'count') {
    throw checkModifierError(
      CHECK_MODIFIER_ERROR_CODES.BOUGHT_DICE_OUTSIDE_COUNT_POOL,
      'Bought dice belong only to a count pool'
    );
  }
}

function validateContribution(contribution, evaluation) {
  validateSource(contribution?.source, evaluation);
  if (contribution.form === 'scalar') {
    if (!Number.isFinite(contribution.value))
      throw checkModifierError(
        CHECK_MODIFIER_ERROR_CODES.SCALAR_NOT_FINITE,
        'Scalar benefit must be finite'
      );
  } else if (
    contribution.form !== 'expression' ||
    typeof contribution.expression !== 'string' ||
    !contribution.expression.trim()
  ) {
    throw checkModifierError(
      CHECK_MODIFIER_ERROR_CODES.CONTRIBUTION_FORM_REQUIRED,
      'Contribution requires a scalar or expression form'
    );
  }
  if (Object.hasOwn(contribution, 'negate') && typeof contribution.negate !== 'boolean') {
    throw checkModifierError(
      CHECK_MODIFIER_ERROR_CODES.NEGATE_NOT_BOOLEAN,
      'A negated benefit requires a boolean flag'
    );
  }
  if (contribution.preRoll) {
    if (contribution.form !== 'scalar') {
      throw checkModifierError(
        CHECK_MODIFIER_ERROR_CODES.PRE_ROLL_EVIDENCE_NOT_SCALAR,
        'Evaluated pre-roll evidence requires a scalar benefit'
      );
    }
    if (
      typeof contribution.preRoll.expression !== 'string' ||
      !contribution.preRoll.expression.trim() ||
      !Number.isFinite(contribution.preRoll.total) ||
      contribution.preRoll.total !== contribution.value
    ) {
      throw checkModifierError(
        CHECK_MODIFIER_ERROR_CODES.PRE_ROLL_EVIDENCE_MISMATCH,
        'Pre-roll evidence must match its finite scalar benefit'
      );
    }
  }
}

function preRollRecord({ index, contribution, destination }) {
  const evidence = contribution.preRoll;
  const record = {
    index,
    source: contribution.source,
    label: contribution.label,
    expression: evidence?.expression ?? contribution.expression,
    destination,
    ...(contribution.negate === true && { negate: true }),
  };
  if (evidence) {
    record.total = evidence.total;
    if (Object.hasOwn(evidence, 'serializedRoll')) {
      record.serializedRoll = structuredClone(evidence.serializedRoll);
    }
  }
  return record;
}

/**
 * Orders resolved sources once and routes their benefit without selecting or evaluating them.
 * Pending expressions retain their source order so settlement and evidence describe the same plan.
 */
export function planModifierPlacement({ evaluation, contributions = [] } = {}) {
  validateEvaluation(evaluation);
  if (!Array.isArray(contributions))
    throw checkModifierError(
      CHECK_MODIFIER_ERROR_CODES.CONTRIBUTIONS_NOT_ARRAY,
      'Contributions must be an array'
    );

  const ordered = contributions
    .map((contribution, index) => {
      validateContribution(contribution, evaluation);
      return { contribution, index };
    })
    .sort(
      (left, right) =>
        placementOrder(left.contribution) - placementOrder(right.contribution) ||
        left.index - right.index
    );
  const plan = {
    direction: evaluation.direction,
    appendTerms: [],
    targetDelta: 0,
    thresholdDelta: 0,
    poolDelta: 0,
    preRolls: [],
  };

  for (const { contribution, index } of ordered) {
    if (
      contribution.source === 'advantage' &&
      contribution.form === 'scalar' &&
      evaluation.product !== 'count'
    ) {
      throw checkModifierError(
        CHECK_MODIFIER_ERROR_CODES.SCALAR_ADVANTAGE_OUTSIDE_COUNT_POOL,
        'A scalar advantage benefit belongs only to a count pool'
      );
    }
    const destination = destinationFor(evaluation, contribution.source);
    // Sum/over appends the numeric result exactly as before, so it records no roll evidence.
    if (contribution.preRoll && destination !== 'append') {
      plan.preRolls.push(preRollRecord({ index, contribution, destination }));
    }
    if (destination === 'append') {
      if (contribution.form === 'expression' || contribution.value !== 0) {
        plan.appendTerms.push({
          index,
          source: contribution.source,
          label: contribution.label,
          form: contribution.form,
          ...(contribution.form === 'scalar'
            ? { value: contribution.value }
            : { expression: contribution.expression }),
          ...(contribution.negate === true && { negate: true }),
        });
      }
    } else if (contribution.form === 'scalar') {
      addBenefit(plan, destination, contribution.value);
    } else {
      plan.preRolls.push(preRollRecord({ index, contribution, destination }));
    }
  }

  return plan;
}

/**
 * Settles each pending expression once; preserved evidence adds no second benefit. A `negate`
 * entry keeps its rolled total unsigned and subtracts it.
 */
export function settlePlacement(plan, preRollResults = []) {
  if (!Array.isArray(preRollResults))
    throw checkModifierError(
      CHECK_MODIFIER_ERROR_CODES.PRE_ROLL_RESULTS_NOT_ARRAY,
      'Pre-roll results must be an array'
    );
  const pending = new Set(
    plan.preRolls.filter((entry) => !Object.hasOwn(entry, 'total')).map((entry) => entry.index)
  );
  const results = new Map();
  for (const result of preRollResults) {
    if (results.has(result?.index))
      throw checkModifierError(
        CHECK_MODIFIER_ERROR_CODES.DUPLICATE_PRE_ROLL_RESULT,
        'Duplicate pre-roll result index'
      );
    if (!pending.has(result?.index))
      throw checkModifierError(
        CHECK_MODIFIER_ERROR_CODES.UNKNOWN_PRE_ROLL_RESULT,
        'Unknown pre-roll result index'
      );
    if (!Number.isFinite(result.total))
      throw checkModifierError(
        CHECK_MODIFIER_ERROR_CODES.PRE_ROLL_TOTAL_NOT_FINITE,
        'Pre-roll total must be finite'
      );
    results.set(result.index, result);
  }
  if (results.size !== pending.size)
    throw checkModifierError(
      CHECK_MODIFIER_ERROR_CODES.MISSING_PRE_ROLL_RESULT,
      'Missing pre-roll result'
    );

  const settled = {
    ...plan,
    appendTerms: plan.appendTerms.map((term) => ({ ...term })),
    preRolls: plan.preRolls.map((entry) => structuredClone(entry)),
  };
  for (const entry of settled.preRolls) {
    if (!pending.has(entry.index)) continue;
    const result = results.get(entry.index);
    entry.total = result.total;
    if (Object.hasOwn(result, 'serializedRoll')) {
      entry.serializedRoll = structuredClone(result.serializedRoll);
    }
    addBenefit(settled, entry.destination, preRollBenefit(entry));
  }
  return settled;
}
