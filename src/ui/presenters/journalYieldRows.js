/**
 * The Journal's yield presentation leaves: the compacted row shape every yield entry projects, and
 * the one `describeYield` an authored result is read through, so a veiled result carries its
 * stand-in alone (`resultIdentity`).
 */
import { currencyUnitDisplayName } from '../../systems/currencyProfile.js';
import { isChoiceGroup } from '../../utils/choiceGroupShape.js';
import {
  iterableToArray,
  laxNumberOrNull,
  stringOrEmpty,
  stringOrNull,
} from '../../utils/scalars.js';

import { currencyUnitIcon, currencyUnitLabel, findCurrencyUnit } from './recipeCurrency.js';
import { failClosedVeil, hiddenIdentity, VEILED_GLYPH } from './resultIdentity.js';
import { GROUP_GLYPH, groupCaption } from './resultOutputRows.js';

/** A component the world left nameless, named by its kind. */
const UNKNOWN_COMPONENT = 'FABRICATE.Labels.UnknownComponent';

/** `value` without its null, undefined and empty-string fields. */
export function compactPresentation(value) {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, entry]) => entry !== null && entry !== undefined && entry !== ''
    )
  );
}

/**
 * The yield row `present(result)` builds for an authored result, or, where `veiled(result)`
 * answers true, the same row's `keep` fields with the stand-in name and the question glyph.
 */
export function describeYield(result, { veiled = failClosedVeil, localize, keep = {} }, present) {
  if (!veiled(result)) return present(result);
  const { name } = hiddenIdentity(result, localize);
  return compactPresentation({ ...keep, name, icon: VEILED_GLYPH, veiled: true });
}

/** The authored results a progressive stage list reads, by id: the step's groups, then the recipe's. */
export function authoredResultsById(recipe, recipeStep) {
  const groups = [recipeStep?.resultGroups, recipe?.resultGroups].flatMap((entry) =>
    Array.isArray(entry) ? entry : []
  );
  const byId = new Map();
  for (const result of groups.flatMap((group) => group?.results ?? [])) {
    if (result?.id && !byId.has(result.id)) byId.set(result.id, result);
  }
  return byId;
}

/**
 * `builder`'s yield read of `result` in `systemId`: `{ veiled, localize, mapped(), units() }`,
 * `units` the world's currency units a currency result is named by, and `memberRead(member)` the
 * same read of a choice group's alternative.
 */
export function yieldRead(builder, result, systemId, veiled) {
  const manager = builder._recipeManager;
  return {
    veiled,
    localize: builder.localize,
    mapped: () => builder._mapResult(result, systemId),
    units: () => manager?._resolveNormalizedCurrencyUnits?.({ craftingSystemId: systemId }) ?? [],
    memberRead: (member) => yieldRead(builder, member, systemId, veiled),
  };
}

/**
 * A choice group as one yield, as crafting's player rows read one: the caption naming who chooses
 * and how many, its alternatives' names as `detail`, and each as `members`, named and pictured
 * without its amount, each read through `memberRead`. How it draws, a member's selection range and
 * a repeat are mechanics a player never reads.
 */
export function groupYield(group, index, { localize, memberRead }) {
  const members = iterableToArray(group?.alternatives).map((member, memberIndex) => {
    const { name, art, icon, tint } = tierYield(member, memberIndex, memberRead(member));
    return compactPresentation({ name: name || localize(UNKNOWN_COMPONENT), art, icon, tint });
  });
  return compactPresentation({
    id: stringOrNull(group?.id) || `result-${index + 1}`,
    kind: 'group',
    name: groupCaption(group, localize),
    icon: GROUP_GLYPH,
    detail: members.map(({ name }) => name).join(' · '),
    members,
  });
}

/** Whether `read` can draw `result` as one choice group. */
const asGroup = (result, read) => isChoiceGroup(result) && typeof read?.memberRead === 'function';

/** A currency result's display fields: its label, else its unit's name, and the unit's glyph. */
function currencyFields(result, units, fallbackId) {
  const unit = stringOrEmpty(result?.unit);
  return {
    id: stringOrNull(result?.id) || fallbackId,
    name: stringOrEmpty(result?.label) || currencyUnitLabel(units, unit),
    icon: currencyUnitIcon(units, unit),
  };
}

/** A mapped result's display fields: `mapped` is `_mapResult`'s row, read only when not veiled. */
function shownFields(result, mapped, fallbackId, units = () => []) {
  if (result?.kind === 'currency') return currencyFields(result, units(), fallbackId);
  return {
    id:
      stringOrNull(result?.id) ||
      stringOrNull(mapped.componentId) ||
      stringOrNull(mapped.itemUuid) ||
      fallbackId,
    name: stringOrEmpty(mapped.name) || stringOrEmpty(result?.name),
    art: stringOrNull(mapped.img),
    icon: stringOrNull(result?.icon),
    tint: stringOrNull(result?.tint ?? result?.colorToken),
  };
}

/** A direct or d100 yield entry; `read` is `{ veiled, localize, mapped() }`, and a choice group,
 *  given `memberRead`, `groupYield`'s one entry at its chance. */
export function yieldEntry(result, index, chance, read) {
  if (asGroup(result, read)) return { ...groupYield(result, index, read), chance };
  const { veiled, localize, mapped, units } = read;
  // The expression rides BESIDE the number: an absent `qty` reads as "not recorded" instead.
  const amounts = { qty: laxNumberOrNull(result?.quantity) ?? 1, chance };
  const keep = { id: stringOrNull(result?.id) || `yield-${index + 1}`, ...amounts };
  return describeYield(result, { veiled, localize, keep }, () => {
    const row = mapped();
    const shown = shownFields(result, row, `yield-${index + 1}`, units);
    return compactPresentation({ ...shown, ...amounts, amountLabel: row.amountLabel ?? null });
  });
}

/** An outcome tier's yield; `read` is `{ veiled, localize, mapped() }`, and a choice group, given
 *  `memberRead`, `groupYield`'s one yield. */
export function tierYield(result, index, read) {
  if (asGroup(result, read)) return groupYield(result, index, read);
  const { veiled, localize, mapped, units = () => [] } = read;
  const keep = {
    id: stringOrNull(result?.id) || `result-${index + 1}`,
    quantity: `×${laxNumberOrNull(result?.quantity) ?? 1}`,
  };
  return describeYield(result, { veiled, localize, keep }, () => {
    const row = mapped();
    const quantity = row.amountLabel ?? laxNumberOrNull(result?.quantity) ?? 1;
    return compactPresentation({
      ...shownFields(result, row, `result-${index + 1}`, units),
      quantity: amountText(result, quantity, units),
    });
  });
}

/** A yield's amount as crafting's reward rows write it: a credit amount first with its unit's
 *  short name ("25 gp"), an item as its count ("×2"). */
function amountText(result, quantity, units) {
  if (result?.kind !== 'currency') return `×${quantity}`;
  const unit = stringOrEmpty(result?.unit);
  return `${quantity} ${currencyUnitDisplayName(findCurrencyUnit(units(), unit)) || unit}`.trim();
}

/** A progressive preview stage; a veiled one keeps its id, quantity and cost alone. */
export function progressiveStageYield(occurrence, index, result, { veiled, localize, component }) {
  const componentId = stringOrNull(occurrence?.componentId);
  const resultId = stringOrNull(occurrence?.resultId);
  const keep = {
    id: resultId || `stage-${index + 1}`,
    quantity: '×1',
    cost: laxNumberOrNull(component?.difficulty),
  };
  return describeYield(result, { veiled, localize, keep }, () =>
    compactPresentation({
      ...keep,
      id: resultId || componentId || keep.id,
      name: stringOrEmpty(component?.name) || stringOrEmpty(componentId),
      art: stringOrNull(component?.img),
      icon: stringOrNull(component?.icon),
      tint: stringOrNull(component?.tint ?? component?.colorToken),
    })
  );
}
