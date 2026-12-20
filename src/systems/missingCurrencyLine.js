/**
 * The craft refusal's line for a short currency requirement: its cost with the unit resolved, and
 * the currency the craft already claims beside it when the shortfall is joint.
 */
import {
  CURRENCY_SETUP_INCOMPLETE_MESSAGE,
  aggregateCurrencySpends,
} from './currencyAffordance.js';
import { formatCurrencyRequirement, validateCurrencyProfile } from './currencyProfile.js';

/** The claimed spends aggregated per terminal base unit, as the gate charges them. */
function claimedText(claimedSpends, units) {
  if (!Array.isArray(claimedSpends) || claimedSpends.length === 0) return '';
  const profile = validateCurrencyProfile(units);
  return aggregateCurrencySpends(claimedSpends, profile)
    .map((group) => formatCurrencyRequirement({ unit: group.unit.id, amount: group.amount }, units))
    .join(', ');
}

/**
 * A configuration `reason` replaces the shortfall framing, and `: have N, need N` is dropped, since
 * those count occurrences rather than coins.
 */
export function missingCurrencyLine(match, { units = [], reason = null, claimedSpends = [] } = {}) {
  const cost = formatCurrencyRequirement(match, units);
  if (reason) {
    console.warn('Fabricate | Currency requirement could not be priced:', reason);
    return `Requires ${cost}. ${CURRENCY_SETUP_INCOMPLETE_MESSAGE}`;
  }
  const claimed = claimedText(claimedSpends, units);
  return claimed
    ? `Insufficient currency. Requires ${cost} beside ${claimed} the craft already spends.`
    : `Insufficient currency. Requires ${cost}.`;
}
