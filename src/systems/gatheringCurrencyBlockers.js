/**
 * The currency rows of a gathering task that no attempt can credit, whoever gathers, for a cause
 * outside the task: read by the editor's Validation, the mode-change grade and system validation,
 * as the start gate refuses them.
 */
import { iterableToArray } from '../utils/scalars.js';

import { findCurrencyUnit } from './currencyProfile.js';
import { gatheringAwardableSets } from './gatheringAwardableSets.js';

export const isCurrencyResult = (result) => result?.kind === 'currency';

/** Every currency result `groups` hold, in award order. */
export const currencyResultsOf = (groups) =>
  iterableToArray(groups)
    .flatMap((group) => iterableToArray(group?.results))
    .filter(isCurrencyResult);

/**
 * Each currency row of `task`'s awardable sets that no attempt can credit, whoever gathers, for a
 * cause outside the task: `{ setId, setName, resultId, reason }`, the reason `currencyDisabled`
 * while the system takes no part in currency, else `unitMissing` for a unit `units` lacks. `task`
 * carries its runtime mode stamp; `failureAwards` is the system's failure-result policy's answer.
 */
export function heldCurrencyBlockers(task, { currencyEnabled, units, failureAwards = true }) {
  return gatheringAwardableSets(task, { failureAwards }).flatMap((set) =>
    currencyResultsOf([set]).flatMap((result) => {
      if (currencyEnabled && findCurrencyUnit(units, result.unit)) return [];
      const reason = currencyEnabled ? 'unitMissing' : 'currencyDisabled';
      return [{ setId: set?.id ?? null, setName: set?.name ?? '', resultId: result.id, reason }];
    })
  );
}
