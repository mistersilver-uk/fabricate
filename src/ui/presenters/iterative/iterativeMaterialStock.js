/**
 * What a run's Action Materials are judged against on its cards (issue 3070, D-6): the stock its
 * sources hold, how the viewer names a component or unit, and the authority's own two questions,
 * whether an option names something that exists and whether it is covered beside the other picks.
 */
import { chooseMaterialOptions } from '../../../systems/iterative/attemptMaterials.js';
import {
  materialBasisOf,
  unknownMaterialOption,
} from '../../../systems/iterative/iterativeReadiness.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';
import { currencyUnitIcon, currencyUnitLabel } from '../../svelte/util/recipeCurrency.js';

const UNKNOWN_COMPONENT = 'FABRICATE.Labels.UnknownComponent';

const isCurrency = (option) => option?.match?.type === 'currency';

/**
 * `{ held(componentId), affords(spends) }` over the run's sources: `snapshot` (or a function
 * answering it, read once) tallies the components, and the currency `spends` are affordable when
 * each is alone (`affords(match)`) and all are together (`affordsTogether(spends)`).
 */
export function materialStock({ snapshot, system, affords, affordsTogether }) {
  let quantities = null;
  const tallies = () => {
    quantities ??=
      (typeof snapshot === 'function' ? snapshot() : snapshot)?.componentTallies?.(system)
        ?.quantityByComponentId ?? new Map();
    return quantities;
  };
  return {
    held: (componentId) => Math.max(0, Number(tallies().get(String(componentId))) || 0),
    affords: (spends) =>
      spends.every((match) => affords?.(match) === true) &&
      (spends.length === 0 || affordsTogether?.(spends) !== false),
  };
}

/** How a viewer names a material: a component through `mapResult`, a unit through the ladder. */
export function materialNames({ mapResult, currencyUnits, localize }) {
  let units = null;
  const ladder = () => (units ??= arrayOrEmpty(currencyUnits?.()));
  return {
    component: (componentId) => {
      const mapped = mapResult?.({ componentId }) ?? {};
      return { name: mapped.name || localize(UNKNOWN_COMPONENT), img: mapped.img || '' };
    },
    unit: (unitId) => currencyUnitLabel(ladder(), unitId),
    unitIcon: (unitId) => currencyUnitIcon(ladder(), unitId),
    units: ladder,
  };
}

/** Whether an option names what `basis` holds: a known component, or a unit with currency on. */
export const materialAvailable = (basis) => (option) =>
  !unknownMaterialOption(option, basis) && (!isCurrency(option) || basis.currencyEnabled);

/**
 * The authority's two questions over `stock`: whether an option names something that exists,
 * and whether it is covered once the `picks` beside it have taken theirs (`{ covers, held }`).
 */
export function materialJudge(stock, basis) {
  const available = materialAvailable(basis);
  const cover = (material, option, picks) => {
    const others = picks.map((pick) => pick.option);
    if (isCurrency(option)) {
      const spends = [...others.filter(isCurrency), option].map((entry) => entry.match);
      const covers = available(option) && stock.affords(spends);
      return { covers, held: covers ? option.match.amount : 0 };
    }
    const componentId = option.match.componentId;
    const taken = others
      .filter((entry) => !isCurrency(entry) && entry.match.componentId === componentId)
      .reduce((total, entry) => total + entry.quantity, 0);
    const held = Math.max(0, stock.held(componentId) - taken);
    return { covers: available(option) && held >= option.quantity, held };
  };
  return { available, cover };
}

/** The judge of a run's cards: `basis` from the system and its currency units. */
export function cardMaterialJudge({ stock, system, currencyUnits }) {
  return materialJudge(stock, materialBasisOf(system, { currencyUnits }));
}

/** The card's verdict on its materials with nothing picked: `{ ok }` or the authority's refusal. */
export function materialVerdict(action, judge) {
  return chooseMaterialOptions(action, [], judge);
}
