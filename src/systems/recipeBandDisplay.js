/**
 * How a band group's option cards carry the band report: each card gains `parts`, one per row it
 * spends, with `{ have, need, claimedAbove }`. A card given the resolver's verdict for its option
 * agrees with it part by part, so the band never disagrees with the craft.
 */
import { optionParts } from '../utils/ingredientOptionLeaves.js';

import { createBandReporter, metPart } from './choiceBandReport.js';
import { currencyUnitDisplayName, findCurrencyUnit } from './currencyProfile.js';
import { allOfCard } from './recipeAllOfDisplay.js';

const toCount = (value) => Math.max(0, Number(value) || 0);
const spareOf = (part) => Math.max(0, part.have - part.claimedAbove);

/**
 * A currency part's balance and claims in its own unit, given the `prior` spends above it. An
 * unreadable balance reads as the affordance verdict, its need when affordable alone and none
 * otherwise, and all of it used above when `affordsTogether` refuses it beside `prior`.
 */
export function currencyStock(part, prior, { currencyBalance, affordCurrency, affordsTogether }) {
  const { unit, amount } = part.match;
  const balance = currencyBalance?.balanceIn(unit) ?? null;
  if (balance === null) {
    const affords = typeof affordCurrency === 'function' && Boolean(affordCurrency(part.match));
    const have = affords ? toCount(amount) : 0;
    const fits =
      typeof affordsTogether !== 'function' || affordsTogether([...prior, { unit, amount }]);
    return { have, claimedAbove: fits ? 0 : have };
  }
  const worth = currencyBalance.worth(unit);
  const claimed = prior.reduce(
    (sum, spend) => sum + toCount(spend.amount) * currencyBalance.worth(spend.unit),
    0
  );
  return { have: balance, claimedAbove: Math.min(balance, Math.ceil(claimed / worth)) };
}

/** The reporter for one selection over the set's `groups`. */
export function bandReporterFor({
  recipe,
  matchesItem,
  groups,
  selection,
  availableItems,
  currency,
  heldOf,
}) {
  return createBandReporter({
    groups,
    plan: selection?.plan ?? [],
    spends: selection?.currencySpends ?? [],
    stacksOf: (part) =>
      availableItems
        .filter((item) => matchesItem(recipe, part, item))
        .map((item) => ({ key: item.uuid || item.id, held: heldOf(item) })),
    currencyOf: (part, prior) => currencyStock(part, prior, currency),
  });
}

function partCardOf(card) {
  const { name, img, isCurrency, costLabel, componentId = null } = card;
  return { name, img, isCurrency, costLabel, componentId };
}

/** The resolver's `{ ingredient, have, need }` rows for a group's missing entry. */
const missingRows = (missing) => (Array.isArray(missing?.parts) ? missing.parts : [missing]);

/** A part read as the resolver reads it: its missing row's spare and need, and met unless short. */
function agreeingPart(part, entry, short) {
  let read = part;
  if (entry && !part.isCurrency) {
    const have = Math.max(part.have, toCount(entry.have));
    read = { ...part, have, claimedAbove: have - toCount(entry.have) };
  }
  const satisfied = entry ? toCount(entry.have) >= toCount(entry.need) : !short;
  return satisfied ? metPart(read) : { ...read, satisfied };
}

/**
 * One band option's card. `verdict` is `{ missing }`, the resolver's missing entry for the group
 * with this option chosen (null when met), or null when unprobed, which reads the stock spare.
 */
export function bandOptionCard(card, option, reports, { verdict = null, currencyUnits = [] }) {
  const rows = optionParts(option);
  const missing = verdict?.missing ?? null;
  const entries = missing ? missingRows(missing) : [];
  const parts = rows.map((row, index) => {
    const report = reports[index] ?? { have: 0, need: 0, claimedAbove: 0 };
    const base = card.isAllOf ? card.parts[index] : partCardOf(card);
    const unit = row?.match?.type === 'currency' ? row.match.unit : null;
    const part = {
      ...base,
      ...report,
      satisfied: spareOf(report) >= report.need,
      unitLabel: unit ? currencyUnitDisplayName(findCurrencyUnit(currencyUnits, unit)) || unit : '',
    };
    if (!verdict) return part;
    const entry = entries.find((candidate) => candidate?.ingredient === row);
    return agreeingPart(part, entry, Boolean(missing) && !part.satisfied);
  });
  const read = card.isAllOf ? { ...card, ...allOfCard(parts) } : { ...card, parts };
  const ready = parts.every((part) => part.satisfied);
  return { ...read, satisfied: verdict ? !missing : ready };
}

/**
 * A band group's option cards: the chosen one judged by `chosenMissing`, the selection's missing
 * entry for the group, and each other by `missingWith(optionIndex)`, the entry with that option
 * as the group's override; an option reads its stock spare when no verdict is given.
 */
export function bandOptionCards(group, cards, reports, context) {
  const { selectedOptionIndex, chosenMissing = null, missingWith = null, currencyUnits } = context;
  const verdictOf = (optionIndex) => {
    if (optionIndex === selectedOptionIndex) return { missing: chosenMissing };
    return typeof missingWith === 'function' ? { missing: missingWith(optionIndex) } : null;
  };
  return cards.map((card, index) =>
    bandOptionCard(card, group.options[index], reports[index], {
      verdict: verdictOf(index),
      currencyUnits,
    })
  );
}
