/**
 * The material basis (`recipes-and-steps` § Action Materials on Iterative Attempts): the known
 * component ids, the currency unit ids and the currency switch a material option is judged against.
 * Pure: it judges only what it is given, and a set is `null` when nothing vouches for it.
 */
import { arrayOrEmpty } from '../../utils/scalars.js';

export const isCurrencyOption = (option) => option.match.type === 'currency';

export const idSetOf = (records) => new Set(arrayOrEmpty(records).map((record) => record?.id));

/** A component the basis lacks, or a unit the world ladder lacks; an unknown basis vouches for none. */
export function unknownMaterialOption(option, { componentIds, unitIds }) {
  if (isCurrencyOption(option)) return unitIds !== null && !unitIds.has(option.match.unit);
  return componentIds !== null && !componentIds.has(option.match.componentId);
}

/** Whether an option names what `basis` holds: a known component, or a unit with currency on. */
export const materialAvailable = (basis) => (option) =>
  !unknownMaterialOption(option, basis) && (!isCurrencyOption(option) || basis.currencyEnabled);

/** The basis of the given `components` and `currencyUnits`, with no fallback for either. */
export function materialBasisOf(system, { components, currencyUnits } = {}) {
  return {
    componentIds: components ? idSetOf(components) : null,
    unitIds: currencyUnits ? idSetOf(currencyUnits) : null,
    currencyEnabled: system?.requirements?.currency?.enabled === true,
  };
}
