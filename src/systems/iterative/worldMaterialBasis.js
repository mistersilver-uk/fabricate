/**
 * The world edge of the material basis: the only reader, on that path, of the world currency
 * ladder and the system's component read seam. Each caller keeps its own call point, so when the
 * world is read is the caller's.
 */
import { resolvedComponentsFor } from '../scopedEntityReads.js';

import { materialBasisOf } from './materialBasis.js';

/** The world currency ladder's units, or `null` when no currency store answers. */
function worldCurrencyUnits() {
  const units = globalThis.game?.fabricate?.getCurrencyConfigStore?.()?.get()?.units;
  return Array.isArray(units) ? units : null;
}

/** The given component records, else the system's read seam, else `null` when none vouches. */
export function componentCatalogue(system, components) {
  const systemHolds = Array.isArray(system?.components); // ratchet-exempt(world-scope): guard
  return components ?? (systemHolds ? resolvedComponentsFor(system) : null);
}

/** The basis of the given `components` and `currencyUnits`, else the read seam and the ladder. */
export function worldMaterialBasisOf(system, { components, currencyUnits } = {}) {
  return materialBasisOf(system, {
    components: componentCatalogue(system, components),
    currencyUnits: currencyUnits ?? worldCurrencyUnits(),
  });
}
