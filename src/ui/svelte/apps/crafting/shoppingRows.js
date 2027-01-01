// Turns a shopping aggregate into the rows the page draws: components still to find, components in
// hand, and tools to get or repair. A row keeps the aggregator's stamped key, and a hand-built
// aggregate without one gets a positional `row:` key that cannot collide with any stamped one.

import { essenceNameLabel } from '../../../../systems/essenceAmountLabel.js';
import { craftingRowStatus, craftingRowStatusLabel } from '../../util/craftingRecipeStatus.js';
import { localize } from '../../util/foundryBridge.js';
import { statusChipTone } from '../../util/statusChipTone.js';

function displayName(value, fallback) {
  return typeof value === 'string' && value.trim() ? value : (fallback ?? '');
}

// A currency row states which of three things is true, never a balance or a price: the world's
// setup cannot resolve it, the queue spends it more than once (only one craft was checked), or it
// is a checked shortfall.
function currencyChip(ing) {
  if (ing.issue) {
    return {
      mode: 'currency-unavailable',
      tone: 'warning',
      label: localize('FABRICATE.App.Crafting.Shopping.CurrencyUnavailable'),
      title: ing.issue,
    };
  }
  if (ing.affordabilityChecked === false) {
    const count = ing.costRepeats ?? 1;
    return {
      mode: 'currency-unchecked',
      tone: 'neutral',
      label: localize('FABRICATE.App.Crafting.Shopping.CurrencyRepeats', { count }),
      title: localize('FABRICATE.App.Crafting.Shopping.CurrencyRepeatsHint', { count }),
    };
  }
  return {
    mode: 'currency',
    tone: 'danger',
    label: localize('FABRICATE.App.Crafting.Shopping.CurrencyShort'),
    title: null,
  };
}

// The two verdict-less currency states are not shortfalls a player can go and fix.
function assertsShortfall(ing) {
  return ing.isCurrency !== true || (!ing.issue && ing.affordabilityChecked !== false);
}

function quantityRow(source, name) {
  const have = source.have ?? 0;
  const need = source.totalNeed ?? 0;
  return {
    key: source.key ?? null,
    name,
    img: source.img ?? null,
    icon: source.icon ?? null,
    isEssence: source.isEssence === true,
    isCurrency: false,
    have,
    need,
    missing: Math.max(0, need - have),
    chip: null,
    asserted: true,
    satisfied: source.satisfied === true,
  };
}

function ingredientRow(ing) {
  const row = quantityRow(ing, displayName(ing.name, ing.description));
  if (ing.isCurrency !== true) return row;
  return { ...row, isCurrency: true, chip: currencyChip(ing), asserted: assertsShortfall(ing) };
}

function essenceRow(ess) {
  const name = essenceNameLabel(displayName(ess.name, ess.type));
  return quantityRow({ ...ess, isEssence: true }, name);
}

function keyed(row, index) {
  return row.key ? row : { ...row, key: `row:${index}` };
}

export function buildShoppingPlan(aggregate) {
  const list = (value) => (Array.isArray(value) ? value : []);
  const components = [
    ...list(aggregate?.ingredients).map(ingredientRow),
    ...list(aggregate?.essences).map(essenceRow),
  ].map((row, index) => keyed(row, index));
  // An affordable cost is paid, not shopped for, so it appears in neither list.
  const still = components.filter((row) => !row.satisfied);
  const inHand = components.filter((row) => row.satisfied && !row.isCurrency);
  const tools = list(aggregate?.tools)
    .filter((tool) => tool?.available !== true)
    .map((tool) => ({
      key: tool.key ?? null,
      name: tool.name ?? '',
      img: tool.img ?? null,
      needsRepair: tool.needsRepair === true,
    }))
    .map((row, index) => keyed(row, index));
  return {
    still,
    inHand,
    tools,
    toFindCount: still.filter((row) => row.asserted).length,
  };
}

// What one craft of a queued recipe needs, worded as the library row words it. A quantity above
// one says the wording is per craft, because the list's totals already carry the whole queue.
export function recipeStatusChip(entry) {
  const recipe = { browseStatus: entry.status, requirementGap: entry.requirementGap };
  const descriptor = craftingRowStatus(recipe);
  const wording = craftingRowStatusLabel(recipe);
  const label = localize(wording.key, wording.data);
  return {
    tone: statusChipTone(descriptor.tone),
    icon: descriptor.icon,
    status: entry.status,
    kind: descriptor.kind,
    label:
      entry.quantity > 1
        ? localize('FABRICATE.App.Crafting.Shopping.StatusPerCraft', { status: label })
        : label,
  };
}
