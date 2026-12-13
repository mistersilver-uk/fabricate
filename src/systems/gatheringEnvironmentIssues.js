import { stringOrEmpty } from '../utils/scalars.js';

import { validationIssue } from './validationIssue.js';

/** Stable `code`s on the issues a gathering environment validation records. */
export const GATHERING_ENVIRONMENT_ISSUE_CODES = Object.freeze({
  MISSING_CRAFTING_SYSTEM_ID: 'MISSING_CRAFTING_SYSTEM_ID',
  UNRESOLVED_CRAFTING_SYSTEM_ID: 'UNRESOLVED_CRAFTING_SYSTEM_ID',
  UNKNOWN_INCLUDED_REALM: 'UNKNOWN_INCLUDED_REALM',
  UNKNOWN_EXCLUDED_REALM: 'UNKNOWN_EXCLUDED_REALM',
  INVALID_SELECTION_MODE: 'INVALID_SELECTION_MODE',
  INVALID_COMPOSITION_MODE: 'INVALID_COMPOSITION_MODE',
  INVALID_DANGER_LEVEL: 'INVALID_DANGER_LEVEL',
  NO_TASK_SOURCE: 'NO_TASK_SOURCE',
  INVALID_RISK: 'INVALID_RISK',
  DROP_RATE_ADJUSTMENTS_NOT_OBJECT: 'DROP_RATE_ADJUSTMENTS_NOT_OBJECT',
  DROP_RATE_ADJUSTMENT_KEY_EMPTY: 'DROP_RATE_ADJUSTMENT_KEY_EMPTY',
  DROP_RATE_ADJUSTMENT_TASK_ID_EMPTY: 'DROP_RATE_ADJUSTMENT_TASK_ID_EMPTY',
  DROP_RATE_ADJUSTMENT_EVENT_ID_EMPTY: 'DROP_RATE_ADJUSTMENT_EVENT_ID_EMPTY',
  DROP_RATE_ADJUSTMENT_INVALID: 'DROP_RATE_ADJUSTMENT_INVALID',
  DROP_RATE_ADJUSTMENT_ENABLED_NOT_BOOLEAN: 'DROP_RATE_ADJUSTMENT_ENABLED_NOT_BOOLEAN',
});

const CODES = GATHERING_ENVIRONMENT_ISSUE_CODES;

/** One issue on an adjustment field; `ref` is `{ environment, field, taskId? }`. */
function adjustmentIssue(code, ref, suffix, extra = {}) {
  const { environment, field, taskId } = ref;
  const at = taskId === undefined ? field : `${field}.${taskId}`;
  const params = { ...ref, ...extra };
  return validationIssue(code, params, `Environment "${environment}" ${at}${suffix}`);
}

export function validateDropRateAdjustmentMap(value, ref) {
  if (value === undefined || value === null) return [];
  if (typeof value !== 'object' || Array.isArray(value)) {
    return [adjustmentIssue(CODES.DROP_RATE_ADJUSTMENTS_NOT_OBJECT, ref, ' must be an object')];
  }
  const issues = [];
  for (const [id, adjustment] of Object.entries(value)) {
    const key = stringOrEmpty(id);
    const number = Number(adjustment);
    if (!key) {
      issues.push(
        adjustmentIssue(CODES.DROP_RATE_ADJUSTMENT_KEY_EMPTY, ref, ' keys must be non-empty ids')
      );
      continue;
    }
    if (!Number.isInteger(number) || number < -100 || number > 100) {
      issues.push(
        adjustmentIssue(
          CODES.DROP_RATE_ADJUSTMENT_INVALID,
          ref,
          `.${key} must be an integer from -100 to 100`,
          {
            key,
          }
        )
      );
    }
  }
  return issues;
}

export function validateTaskDropRateAdjustments(value, environment) {
  const ref = { environment, field: 'taskDropRateAdjustments' };
  if (value === undefined || value === null) return [];
  if (typeof value !== 'object' || Array.isArray(value)) {
    return [adjustmentIssue(CODES.DROP_RATE_ADJUSTMENTS_NOT_OBJECT, ref, ' must be an object')];
  }
  return Object.entries(value).flatMap(([taskId, rowAdjustments]) => {
    const key = stringOrEmpty(taskId);
    if (!key) {
      return [
        adjustmentIssue(
          CODES.DROP_RATE_ADJUSTMENT_TASK_ID_EMPTY,
          ref,
          ' keys must be non-empty task ids'
        ),
      ];
    }
    return validateDropRateAdjustmentMap(rowAdjustments, { ...ref, taskId: key });
  });
}

/** Shared walk for the two `*Enabled` maps: an object whose keys are ids and values booleans. */
function validateEnabledMap(value, ref, emptyIdCode, emptyIdSuffix) {
  if (value === undefined || value === null) return [];
  if (typeof value !== 'object' || Array.isArray(value)) {
    return [adjustmentIssue(CODES.DROP_RATE_ADJUSTMENTS_NOT_OBJECT, ref, ' must be an object')];
  }
  const issues = [];
  for (const [id, enabled] of Object.entries(value)) {
    const key = stringOrEmpty(id);
    if (!key) {
      issues.push(adjustmentIssue(emptyIdCode, ref, emptyIdSuffix));
      continue;
    }
    if (typeof enabled !== 'boolean') {
      issues.push(
        adjustmentIssue(
          CODES.DROP_RATE_ADJUSTMENT_ENABLED_NOT_BOOLEAN,
          ref,
          `.${key} must be a boolean`,
          {
            key,
          }
        )
      );
    }
  }
  return issues;
}

export function validateTaskDropRateAdjustmentsEnabled(value, environment) {
  const ref = { environment, field: 'taskDropRateAdjustmentsEnabled' };
  return validateEnabledMap(
    value,
    ref,
    CODES.DROP_RATE_ADJUSTMENT_TASK_ID_EMPTY,
    ' keys must be non-empty task ids'
  );
}

export function validateEventDropRateAdjustmentsEnabled(value, environment) {
  const ref = { environment, field: 'eventDropRateAdjustmentsEnabled' };
  return validateEnabledMap(
    value,
    ref,
    CODES.DROP_RATE_ADJUSTMENT_EVENT_ID_EMPTY,
    ' keys must be non-empty event ids'
  );
}
