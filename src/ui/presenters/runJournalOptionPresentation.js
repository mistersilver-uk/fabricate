/**
 * How the Journal presents one authored ingredient option: its kind, name, art, need and the held
 * stacks that could fund it. An All-of Alternative presents its parts beside one joined name.
 */
import {
  currencyUnitDisplayName,
  findCurrencyUnit,
  formatCurrencyRequirement,
} from '../../systems/currencyProfile.js';
import {
  idOf,
  plainObjectOrNull,
  stringOrEmpty,
  stringOrNull,
} from '../../systems/gatheringEngineInternals.js';
import { readStackQuantity } from '../../systems/itemStackQuantity.js';
import { resolvedEssencesFor } from '../../systems/scopedEntityReads.js';
import { ingredientKind } from '../../systems/stageReadiness.js';
import { isAllOfOption } from '../../utils/ingredientOptionLeaves.js';
import { essenceIconOrNull } from '../svelte/util/essenceIcons.js';

import { ALL_OF_GLYPH, allOfName } from './allOfLabel.js';
import { ingredientNeed, ingredientOptionName } from './runJournalIngredientOptions.js';

/** The held stacks matching a component, tag or item option; `matchItem(recipe, option, item)`. */
function ingredientCandidates({ matchItem, option, recipe, items }) {
  if (!['component', 'tag', 'item'].includes(ingredientKind(option))) return [];
  if (typeof matchItem !== 'function') return [];
  const need = ingredientNeed(option);
  return items
    .filter((item) => matchItem(recipe, option, item))
    .map((item) => {
      const held = readStackQuantity(item);
      return {
        itemId: stringOrNull(item?.uuid) || stringOrNull(idOf(item)),
        name: stringOrEmpty(item?.name),
        img: stringOrNull(item?.img),
        held,
        available: held >= need,
      };
    });
}

function presentAllOf(seams, args) {
  const { group, option, index, available } = args;
  const parts = option.allOf.map((part, partIndex) =>
    presentIngredientOption(seams, { ...args, option: part, index: partIndex })
  );
  return {
    index,
    id: `${stringOrEmpty(group?.id)}:${index}`,
    kind: 'allOf',
    name: allOfName(parts.map((part) => part.name)),
    img: null,
    icon: ALL_OF_GLYPH,
    colorToken: null,
    need: parts.length,
    available: available === true,
    candidates: [],
    parts,
  };
}

/**
 * `seams` is `{ getComponent(systemId, componentId), matchItem(recipe, option, item),
 * currencyUnits?(recipe) }`. A currency option is named by its cost in its unit's display name,
 * never the unit's raw id, and carries that name as `unitLabel`.
 */
export function presentIngredientOption(seams, args) {
  const { group, option, index, available, recipe, items, system } = args;
  if (isAllOfOption(option)) return presentAllOf(seams, args);
  const match = plainObjectOrNull(option?.match);
  const kind = ingredientKind(option);
  const definition =
    kind === 'essence'
      ? (resolvedEssencesFor(system).find((entry) => entry?.id === match?.essenceId) ?? null)
      : null;
  const componentId = kind === 'component' ? stringOrNull(match?.componentId) : null;
  const component = componentId
    ? seams.getComponent(stringOrNull(recipe?.craftingSystemId), componentId)
    : null;
  const candidates = ingredientCandidates({ matchItem: seams.matchItem, option, recipe, items });
  const unit = kind === 'currency' ? stringOrEmpty(match?.unit) : '';
  const units = unit ? (seams.currencyUnits?.(recipe) ?? []) : [];
  const name = unit
    ? formatCurrencyRequirement({ unit, amount: ingredientNeed(option) }, units)
    : ingredientOptionName({ group, option, kind, match, definition, component });
  return {
    index,
    id: stringOrNull(option?.id) || `${stringOrEmpty(group?.id)}:${index}`,
    kind,
    name,
    img:
      stringOrNull(component?.img) ||
      (kind === 'item' ? stringOrNull(candidates[0]?.img) : null) ||
      (kind === 'tag' ? stringOrNull(candidates[0]?.img) : null),
    icon: essenceIconOrNull(definition?.icon),
    colorToken: stringOrNull(definition?.colorToken),
    need: ingredientNeed(option),
    available: available === true,
    candidates,
    ...(kind === 'currency' && {
      unitLabel: currencyUnitDisplayName(findCurrencyUnit(units, unit)) || unit,
    }),
  };
}
