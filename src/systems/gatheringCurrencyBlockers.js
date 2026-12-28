/** Currency rows no attempt can credit: read by task Validation, mode change and system checks. */
import { resultLeaves } from '../utils/choiceGroupShape.js';
import { iterableToArray } from '../utils/scalars.js';

import { findCurrencyUnit } from './currencyProfile.js';
import { gatheringAwardableSets } from './gatheringAwardableSets.js';

export const isCurrencyResult = (result) => result?.kind === 'currency';

/** Every currency result `groups` hold or a choice group in them can award, in award order. */
export const currencyResultsOf = (groups) =>
  iterableToArray(groups)
    .flatMap((group) => iterableToArray(group?.results).flatMap(resultLeaves))
    .filter(isCurrencyResult);

/**
 * `{ setId, setName, resultId, reason }` per unpayable currency row of `task` (mode-stamped):
 * `currencyDisabled` while currency is off, else `unitMissing` for a unit `units` lacks.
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
