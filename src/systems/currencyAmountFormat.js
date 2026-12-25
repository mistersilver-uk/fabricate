/**
 * `game.fabricate.formatCurrencyAmounts`: coin amounts as one display string, each part spelled by
 * `formatCurrencyRequirement`, largest coin first, joined by the locale's list formatter. Writes
 * nothing and reads no actor. A Foundry-free leaf: the world ladder and the locale arrive as seams.
 */

import { COMPANION_OUTCOMES } from './companionContract.js';
import { FORMAT_AMOUNTS_MAX, currencyAmountsFormatResult } from './companionPartyContract.js';
import {
  currencyUnitDisplayName,
  findCurrencyUnit,
  formatCurrencyRequirement,
  validateCurrencyProfile,
} from './currencyProfile.js';

/** One amount's closed key set. */
const AMOUNT_KEYS = Object.freeze(['unitId', 'amount']);

/** Own keys only, exactly `unitId` and `amount`, with a whole non-negative amount. */
function isAmountEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  const keys = Object.keys(entry);
  if (keys.length !== AMOUNT_KEYS.length || AMOUNT_KEYS.some((key) => !Object.hasOwn(entry, key)))
    return false;
  return (
    typeof entry.unitId === 'string' && Number.isSafeInteger(entry.amount) && entry.amount >= 0
  );
}

/** The list, or `null`: empty, over the bound, malformed or naming one unit twice. */
function validateAmounts(amounts) {
  if (!Array.isArray(amounts) || amounts.length === 0 || amounts.length > FORMAT_AMOUNTS_MAX)
    return null;
  if (!amounts.every(isAmountEntry)) return null;
  return new Set(amounts.map((entry) => entry.unitId.trim())).size === amounts.length
    ? amounts
    : null;
}

/** The locale's unit-list joiner, or the runtime default's for a tag `Intl` refuses. */
function listJoiner(locale) {
  const options = { type: 'unit', style: 'short' };
  try {
    return new Intl.ListFormat(locale || undefined, options);
  } catch {
    return new Intl.ListFormat(undefined, options);
  }
}

/**
 * How money is written: the largest coin first by the ladder's own worths, since a ladder may be
 * stored smallest first. Coins of separate ladders keep each ladder together, in stored order, and
 * a coin whose worth can't be told comes last.
 */
function byWorth(ladder) {
  const { metadata } = validateCurrencyProfile(ladder);
  const index = new Map(ladder.map((unit, at) => [unit, at]));
  const bases = [...new Set(ladder.map((unit) => metadata?.get(unit?.id)?.baseUnitId))];
  const rank = ({ unit }) => {
    const meta = metadata?.get(unit.id);
    return meta?.baseUnitId && meta.baseValue > 0
      ? [bases.indexOf(meta.baseUnitId), -meta.baseValue]
      : [bases.length, 0];
  };
  return (left, right) => {
    const [leftBase, leftValue] = rank(left);
    const [rightBase, rightValue] = rank(right);
    return (
      leftBase - rightBase || leftValue - rightValue || index.get(left.unit) - index.get(right.unit)
    );
  };
}

/**
 * Format `amounts` against the world ladder `units`, the largest coin first. An unknown unit
 * answers `unitNotFound` naming it; a malformed list `invalidAmount`.
 */
export function formatCurrencyAmounts({ amounts = null } = {}, { units = [], locale = null } = {}) {
  const entries = validateAmounts(amounts);
  if (!entries) {
    return currencyAmountsFormatResult(COMPANION_OUTCOMES.invalidAmount, {
      max: FORMAT_AMOUNTS_MAX,
    });
  }
  const ladder = Array.isArray(units) ? units : [];
  const resolved = entries.map((entry) => ({
    entry,
    unit: findCurrencyUnit(ladder, entry.unitId),
  }));
  const missing = resolved.find(({ unit }) => !unit);
  if (missing) {
    return currencyAmountsFormatResult(COMPANION_OUTCOMES.unitNotFound, {
      unit: missing.entry.unitId,
    });
  }
  const parts = resolved.sort(byWorth(ladder)).map(({ entry: { amount }, unit }) => ({
    unitId: unit.id,
    amount,
    label: currencyUnitDisplayName(unit),
    text: formatCurrencyRequirement({ unit: unit.id, amount }, ladder),
  }));
  const written = listJoiner(locale).format(parts.map((part) => part.text));
  return currencyAmountsFormatResult(COMPANION_OUTCOMES.read, null, { text: written, parts });
}
