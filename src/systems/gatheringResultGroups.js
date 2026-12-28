import { normalizeQuantityFormula, quantityFormulaErrors, Result } from '../models/Result.js';
import { isAllOfAlternative, isChoiceGroup } from '../utils/choiceGroupShape.js';
import { diceEngine } from '../utils/rollFormulaRollability.js';

function normalizeResult(result, id) {
  const normalized = Result.fromJSON({ ...result, id }).toJSON();
  if (result && typeof result === 'object' && Object.hasOwn(result, 'quantity')) {
    normalized.quantity = result.quantity;
  }
  return normalized;
}

/**
 * Normalize gathering result groups through the canonical Result serialization contract.
 * Callers own missing-id policy because persisted writes need random ids while read-time
 * composition needs stable fallbacks.
 *
 * @param {unknown} groups Raw result groups.
 * @param {object} [options]
 * @param {(kind: 'group'|'result', groupIndex: number, resultIndex?: number) => string} [options.createId]
 * @param {string} [options.fallbackPrefix]
 * @returns {Array<object>}
 */
export function normalizeGatheringResultGroups(
  groups,
  { createId = null, fallbackPrefix = 'gathering' } = {}
) {
  const list = Array.isArray(groups) ? groups : [];
  const idFor = (kind, groupIndex, resultIndex = null) => {
    const supplied =
      typeof createId === 'function' ? String(createId(kind, groupIndex, resultIndex) || '') : '';
    if (supplied) return supplied;
    const suffix =
      resultIndex === null ? String(groupIndex + 1) : `${groupIndex + 1}-${resultIndex + 1}`;
    return `${fallbackPrefix}-${kind}-${suffix}`;
  };

  return list.map((group, groupIndex) => {
    const checkOutcomeIds = (Array.isArray(group?.checkOutcomeIds) ? group.checkOutcomeIds : [])
      .map((id) => String(id ?? '').trim())
      .filter(Boolean);
    return {
      id: String(group?.id || idFor('group', groupIndex)),
      name: String(group?.name || `Result Group ${groupIndex + 1}`),
      ...(group?.role === 'failure' && { role: 'failure' }),
      ...(checkOutcomeIds.length > 0 && { checkOutcomeIds }),
      results: (Array.isArray(group?.results) ? group.results : []).map((result, resultIndex) =>
        normalizeResult(result, result?.id || idFor('result', groupIndex, resultIndex))
      ),
    };
  });
}

/** What a result set of a task in `mode` may hold, the one rule Save, the listing and the start
 *  gate read: a Progressive stage awards a component alone, every other set (a d100 task's Failure
 *  set included) a component, a currency or a choice group of those. */
export const gatheringSetShape = (mode) => {
  const progressive = mode === 'progressive';
  return { currency: !progressive, choices: !progressive };
};

/** The kinds a gathering result may award under `shape`: a component, a currency where
 *  `shape.currency`, and where `shape.choices` a choice group whose alternatives are each one of
 *  those, never knowledge and never an all-of alternative. */
export function gatheringResultShapeErrors(result, { currency = true, choices = false } = {}) {
  if (isChoiceGroup(result)) {
    if (!choices) return ['Gathering result cannot be a choice group'];
    return result.alternatives.flatMap((member) =>
      isAllOfAlternative(member)
        ? ['A gathering choice cannot hold an all-of alternative']
        : gatheringResultShapeErrors(member, { currency })
    );
  }
  const kind = result?.kind ?? 'component';
  if (kind === 'currency' && currency) {
    return String(result?.unit ?? '').trim() ? [] : ['A gathering currency needs a unit'];
  }
  return kind === 'component' ? [] : ['Gathering result must award a component'];
}

/** The rollability floor a gathering result's amount must clear, and its shape under `shape`, as
 *  task configuration errors; a choice group allowed there must also pass the group rules a save
 *  does. The data boundary applies the SAME floor the authoring surface does, because a row
 *  entered by import had no editor to refuse. */
export function gatheringResultAmountErrors(resultGroups, Roll = diceEngine(), shape = {}) {
  const groups = Array.isArray(resultGroups) ? resultGroups : [];
  return groups.flatMap((group) =>
    (Array.isArray(group?.results) ? group.results : []).flatMap((result) => {
      const shapeErrors = gatheringResultShapeErrors(result, shape);
      if (isChoiceGroup(result)) {
        if (shapeErrors.length > 0) return shapeErrors;
        return Result.fromJSON(result)
          .validate({ Roll })
          .errors.map((error) => `Gathering choice: ${error}`);
      }
      return [
        ...shapeErrors,
        ...quantityFormulaErrors(normalizeQuantityFormula(result?.quantityFormula), Roll).map(
          (error) => `Gathering result ${error}`
        ),
      ];
    })
  );
}
