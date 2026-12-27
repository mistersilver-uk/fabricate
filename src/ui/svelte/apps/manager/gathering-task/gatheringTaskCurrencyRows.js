/**
 * The gathering task editor's currency warnings: a currency row in a set an attempt awards that no
 * attempt can credit, for a cause outside the task, the system's currency switched off or its unit
 * gone from the world's settings. The start gate then refuses every attempt, but the task's other
 * edits still save, so each row warns rather than blocks, names its set and lands on its row.
 */
import { heldCurrencyBlockers } from '../../../../../systems/gatheringCurrencyBlockers.js';

/** The Validation target of the result row `resultId`, on its remove: the row's focusable half. */
export const resultRowTarget = (resultId) => `result-row-${resultId}`;

const isFailureSet = (task, setId) =>
  setId !== null &&
  (Array.isArray(task?.resultGroups) ? task.resultGroups : []).some(
    (group) => group?.id === setId && group.role === 'failure'
  );

/** The set `blocker` names as the editor shows it: Simple's reserved slots by their role. */
function setNameOf(task, mode, blocker, text, checkOn) {
  const groups = Array.isArray(task?.resultGroups) ? task.resultGroups : [];
  const index = groups.findIndex((group) => group?.id === blocker.setId);
  const group = groups[index];
  if (group?.role === 'failure') {
    return text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleFailure', 'Failure');
  }
  // Under a check that is on, a lone success set is the reserved Success slot, whatever its name.
  const lone = groups.filter((entry) => entry?.role !== 'failure').length === 1;
  if (mode === 'simple' && checkOn && lone) {
    return text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleSuccess', 'Success');
  }
  const named = String(group?.name ?? '').trim();
  if (named) return named;
  if (mode === 'simple') {
    return text('FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleSuccess', 'Success');
  }
  return text(
    'FABRICATE.Admin.Manager.Environment.Tasks.Results.UnnamedSet',
    'Result set {n}'
  ).replace('{n}', String(index + 1));
}

/**
 * The warning rows, string-free but for the set's name: `{ id, copy, group, status, setName,
 * rowTarget, failureSet }`, `failureSet` marking a row in the Failure set. `currency` is `{ enabled, units }`, the system's switch and the world's units; none
 * without it.
 */
export function currencyRows(task, mode, { currency, failureResults, gatheringCheck }, text) {
  if (!currency || !task) return [];
  const runtime = { ...task, resolutionMode: mode, checkEnabled: gatheringCheck?.enabled === true };
  const blockers = heldCurrencyBlockers(runtime, {
    currencyEnabled: currency.enabled === true,
    units: Array.isArray(currency.units) ? currency.units : [],
    failureAwards: failureResults,
  });
  return blockers.map((blocker, index) => ({
    id: `currency-${index + 1}`,
    copy: blocker.reason === 'currencyDisabled' ? 'currencyOff' : 'currencyUnitMissing',
    group: 'results',
    status: 'warn',
    setName: setNameOf(task, mode, blocker, text, runtime.checkEnabled),
    rowTarget: resultRowTarget(blocker.resultId),
    failureSet: isFailureSet(task, blocker.setId),
  }));
}

/** The currency rows' title and detail pairs; a detail names the set as `{set}`. */
export function currencyCopy(text) {
  return {
    currencyOff: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CurrencyOff',
        'A currency result can’t be paid'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CurrencyOffDetail',
        'The currency row in “{set}” can’t be paid while currency is off for this system, so no attempt can start. Switch Currency back on in System Overview, under Optional features, or remove the row.'
      ),
    ],
    currencyUnitMissing: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CurrencyUnitMissing',
        'A currency result can’t be paid'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CurrencyUnitMissingDetail',
        'The currency row in “{set}” pays a coin this world no longer has, so no attempt can start. Add the coin back under World > Currency, or remove the row.'
      ),
    ],
  };
}
