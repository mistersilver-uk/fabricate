/**
 * How an All-of Alternative reads in the display states: one card whose `parts` are its rows'
 * cards, `have` the parts met and `need` the parts total. Pure: callers inject the per-part card.
 */
import { allOfName, allOfSpokenName } from '../ui/presenters/allOfLabel.js';
import { isAllOfOption } from '../utils/ingredientOptionLeaves.js';

/** The card for an All-of option whose `parts` are already built. */
export function allOfCard(parts) {
  const met = parts.filter((part) => part.satisfied).length;
  return {
    name: allOfName(parts.map((part) => part.name)),
    spokenName: allOfSpokenName(parts.map((part) => part.name)),
    img: null,
    isAllOf: true,
    parts,
    have: met,
    need: parts.length,
    satisfied: met === parts.length,
  };
}

/**
 * The parts of a chosen All-of: all met when the group is satisfied, else each part's verdict from
 * the resolver's `missingEntry.parts` report, never re-derived from the held items.
 */
export function chosenAllOfParts(option, missingEntry, cardOf) {
  const report = Array.isArray(missingEntry?.parts) ? missingEntry.parts : [];
  return option.allOf.map((part, index) => {
    const card = cardOf(part, index);
    if (!missingEntry) return { ...card, satisfied: true };
    const entry = report.find((row) => row.ingredient === part);
    if (!entry) return card;
    const satisfied = entry.have >= entry.need;
    return card.isCurrency
      ? { ...card, satisfied, affordable: satisfied }
      : { ...card, have: entry.have, need: entry.need, satisfied };
  });
}

/**
 * One missing group as the `{ ingredient, have, need, groupName }` the craft refusal names, with
 * the `claimedSpends` a joint currency shortfall carries. An All-of reports its first short part, which
 * is what the resolver's top-level `have` and `need` describe.
 */
export function missingIngredientEntry(groupMissing) {
  const ingredient = groupMissing?.ingredient || groupMissing?.group?.options?.[0] || null;
  if (!ingredient) return null;
  const shortPart = (groupMissing.parts ?? []).find((part) => part.have < part.need);
  const named =
    shortPart?.ingredient ?? (isAllOfOption(ingredient) ? ingredient.allOf[0] : ingredient);
  return {
    ingredient: named,
    have: Number(groupMissing.have || 0),
    need: Number(groupMissing.need || named?.quantity || 1),
    ...(groupMissing.group?.name && { groupName: String(groupMissing.group.name) }),
    ...(Array.isArray(groupMissing.claimedSpends) && { claimedSpends: groupMissing.claimedSpends }),
  };
}
