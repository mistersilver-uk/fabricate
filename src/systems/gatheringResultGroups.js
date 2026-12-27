import { normalizeQuantityFormula, quantityFormulaErrors, Result } from '../models/Result.js';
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

/** The kinds a gathering result set may award: a component, or a currency except on a
 *  Progressive stage. Another kind or a choice group is refused at the data boundary. */
export function gatheringResultShapeErrors(result, { currency = true } = {}) {
  const errors = [];
  const kind = result?.kind ?? 'component';
  if (kind === 'currency' && currency) {
    if (!String(result?.unit ?? '').trim()) errors.push('A gathering currency needs a unit');
  } else if (kind !== 'component') {
    errors.push('Gathering result must award a component');
  }
  if (result && Object.hasOwn(result, 'alternatives')) {
    errors.push('Gathering result cannot be a choice group');
  }
  return errors;
}

/** The rollability floor a gathering result's amount must clear, and its shape, as task
 *  configuration errors, `shape.currency` false refusing a currency. The data boundary applies the
 *  SAME floor the authoring surface does, because a row entered by import had no editor to refuse. */
export function gatheringResultAmountErrors(resultGroups, Roll = diceEngine(), shape = {}) {
  const groups = Array.isArray(resultGroups) ? resultGroups : [];
  return groups.flatMap((group) =>
    (Array.isArray(group?.results) ? group.results : []).flatMap((result) => [
      ...gatheringResultShapeErrors(result, shape),
      ...quantityFormulaErrors(normalizeQuantityFormula(result?.quantityFormula), Roll).map(
        (error) => `Gathering result ${error}`
      ),
    ])
  );
}
