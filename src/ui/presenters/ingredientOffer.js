/**
 * The consume side's offer (a recipe's ingredients, or a companion's requirements): the kinds a
 * choice group's rows may name, the kinds drawn read-only, and one catalogue per kind, built from a
 * system's records so `ChoiceGroup` reads none of them itself.
 */
import { visibleEssenceOptions } from '../model/essenceValidation.js';
import { offeredIngredientKinds } from '../svelte/components/pickerRowKinds.js';
import { normalizeEssenceIcon } from '../svelte/util/essenceIcons.js';

import { currencyUnitIcon, currencyUnitLabel } from './recipeCurrency.js';

/**
 * `{ kinds, readonlyKinds, catalogue }` for a choice group's rows. `kindsAllowed` intersects the
 * offered kinds, `toolOptions` (even empty) unlocks `tool`, and a disabled currency feature draws
 * currency read-only. The add-new essence offer reaches a row as its catalogue's `offered` flag,
 * while `essenceOptions` itself stays unfiltered, because `hasEssences` gates the whole essence
 * kind on it.
 *
 * @param {object} [records]
 * @returns {{ kinds: string[], readonlyKinds: string[], catalogue: Record<string, object[]> }}
 */
export function ingredientOffer({
  componentOptions = [],
  itemTags = [],
  tagComponentCounts = null,
  currencyUnits = [],
  currencyEnabled = true,
  essenceOptions = [],
  kindsAllowed = null,
  toolOptions = null,
} = {}) {
  const kinds = [
    ...offeredIngredientKinds({ essenceOptions, currencyUnits, currencyEnabled }),
    ...(toolOptions ? ['tool'] : []),
  ].filter((kind) => !kindsAllowed || kindsAllowed.includes(kind));
  const offered = new Set(visibleEssenceOptions(essenceOptions).map((essence) => essence.id));
  const units = currencyUnits || [];
  return {
    kinds,
    readonlyKinds: currencyEnabled ? [] : ['currency'],
    catalogue: {
      component: (componentOptions || []).map((item) => ({
        id: item.id,
        label: item.name,
        img: item.img,
        icon: 'fas fa-cube',
      })),
      tags: (itemTags || []).map((tag) => ({
        id: tag,
        label: tag,
        icon: 'fas fa-tag',
        ...(tagComponentCounts && {
          count: Object.hasOwn(tagComponentCounts, tag) ? tagComponentCounts[tag] : 0,
        }),
      })),
      essence: (essenceOptions || []).map((essence) => ({
        id: essence.id,
        label: essence.name,
        icon: normalizeEssenceIcon(essence.icon || 'fas fa-flask-vial'),
        offered: offered.has(essence.id),
      })),
      tool: (toolOptions || []).map((tool) => ({
        id: tool.id,
        label: tool.name,
        img: tool.img,
        icon: 'fas fa-screwdriver-wrench',
        offered: tool.offered !== false,
      })),
      currency: units.map((unit) => ({
        id: unit.id,
        label: currencyUnitLabel(units, unit.id),
        icon: currencyUnitIcon(units, unit.id),
        unit: unit.abbreviation || '',
      })),
    },
  };
}
