/**
 * How a band group's option cards carry the band report: each card gains `parts`, one per row it
 * spends, with `{ have, need, claimedAbove }`, and a `satisfied` read against the stock spare.
 * The chosen card keeps the resolver's own verdict, so the band never disagrees with the craft.
 */
import { optionParts } from '../utils/ingredientOptionLeaves.js';

import { createBandReporter } from './choiceBandReport.js';
import { currencyUnitDisplayName, findCurrencyUnit } from './currencyProfile.js';
import { readStackQuantity } from './itemStackQuantity.js';
import { allOfCard } from './recipeAllOfDisplay.js';

const toCount = (value) => Math.max(0, Number(value) || 0);
const spareOf = (part) => Math.max(0, part.have - part.claimedAbove);

/** A currency part's balance and claims in its own unit; an unreadable balance reads as the
 * affordance verdict, its need when affordable and none otherwise. */
function currencyStock(part, prior, { currencyBalance, affordCurrency }) {
  const { unit, amount } = part.match;
  const balance = currencyBalance?.balanceIn(unit) ?? null;
  if (balance === null) {
    const affords = typeof affordCurrency === 'function' && Boolean(affordCurrency(part.match));
    return { have: affords ? toCount(amount) : 0, claimedAbove: 0 };
  }
  const worth = currencyBalance.worth(unit);
  const claimed = prior.reduce(
    (sum, spend) => sum + toCount(spend.amount) * currencyBalance.worth(spend.unit),
    0
  );
  return { have: balance, claimedAbove: Math.min(balance, Math.ceil(claimed / worth)) };
}

/** The reporter for one selection over the set's `groups`. */
export function bandReporterFor({ recipe, deps, groups, selection, availableItems, currency }) {
  return createBandReporter({
    groups,
    plan: selection?.plan ?? [],
    spends: selection?.currencySpends ?? [],
    stacksOf: (part) =>
      availableItems
        .filter((item) => deps.matchesItem(recipe, part, item))
        .map((item) => ({ key: item.uuid || item.id, held: readStackQuantity(item) })),
    currencyOf: (part, prior) => currencyStock(part, prior, currency),
  });
}

function partCardOf(card) {
  const { name, img, isCurrency, costLabel, componentId = null } = card;
  return { name, img, isCurrency, costLabel, componentId };
}

/** One band option's card. `verdict` is the resolver's for the chosen option, else null. */
export function bandOptionCard(card, option, reports, { verdict = null, currencyUnits = [] }) {
  const rows = optionParts(option);
  const parts = rows.map((row, index) => {
    const report = reports[index] ?? { have: 0, need: 0, claimedAbove: 0 };
    const base = card.isAllOf ? card.parts[index] : partCardOf(card);
    const unit = row?.match?.type === 'currency' ? row.match.unit : null;
    return {
      ...base,
      ...report,
      satisfied: spareOf(report) >= report.need,
      unitLabel: unit ? currencyUnitDisplayName(findCurrencyUnit(currencyUnits, unit)) || unit : '',
    };
  });
  const read = card.isAllOf ? { ...card, ...allOfCard(parts) } : { ...card, parts };
  const ready = parts.every((part) => part.satisfied);
  return { ...read, satisfied: verdict ?? ready };
}
