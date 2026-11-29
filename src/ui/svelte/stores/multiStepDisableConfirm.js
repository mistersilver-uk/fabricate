/**
 * The confirm shown before Multi-step recipes is turned off (`destructive-changes-and-migrations`
 * § Disable Multi-step Feature). In an `iterative` system it lists the recipes with explicit steps,
 * which keep them but can't be started; elsewhere it states the collapse to one combined action.
 */
import { resolveResolutionModeAlias } from '../../../systems/resolutionModeAvailability.js';
import { esc } from '../../presenters/htmlEscape.js';

export const isMultiStepRecipe = (recipe) =>
  Array.isArray(recipe?.steps) && recipe.steps.length > 1;

/**
 * A projected row's summary-tier `explicitStepCount`, which spares building its detail tier
 * (`adminRecipeRowProjection.js`), else a model's own `steps`.
 */
const explicitStepCount = (recipe) => {
  if (Number.isInteger(recipe?.explicitStepCount)) return recipe.explicitStepCount;
  return Array.isArray(recipe?.steps) ? recipe.steps.length : 0;
};

/**
 * The recipes turning Multi-step off affects in `resolutionMode`: any explicit steps in
 * `iterative` (`hasExplicitSteps`), two or more elsewhere (`isMultiStepRecipe`).
 */
export const multiStepDisableAffects = (resolutionMode) => (recipe) =>
  explicitStepCount(recipe) > (resolutionMode === 'iterative' ? 0 : 1);

function iterativeBody(recipes, localized) {
  const rows = recipes.map((recipe) => {
    const count = recipe.steps.length;
    const steps =
      count === 1
        ? localized('FABRICATE.Admin.Manager.DisableMultiStep.StepCountOne', '1 step')
        : localized('FABRICATE.Admin.Manager.DisableMultiStep.StepCount', `${count} steps`, {
            count,
          });
    return `<li><strong>${esc(recipe.name)}</strong> · ${steps}</li>`;
  });
  const intro = localized(
    'FABRICATE.Admin.Manager.DisableMultiStep.BodyIterative',
    'These recipes keep their steps but can’t be started until you turn multi-step recipes back on. Workpieces already in progress keep working. No recipe data is deleted.'
  );
  return `<p>${intro}</p><ul>${rows.join('')}</ul>`;
}

/** Answers `true` when the system has no recipe the disable affects or the GM confirms, else `false`. */
export async function confirmDisableMultiStep({ services, systemId }) {
  const system = services.getCraftingSystemManager?.()?.getSystem?.(systemId);
  const iterative = system?.resolutionMode === 'iterative';
  const affected = multiStepDisableAffects(system?.resolutionMode);
  const recipes = (
    services.getRecipeManager?.()?.getRecipes?.({ craftingSystemId: systemId }) ?? []
  ).filter(affected);
  if (recipes.length === 0) return true;
  const localized = (key, fallback, ...data) => services.localize?.(key, ...data) || fallback;
  const content = iterative
    ? iterativeBody(recipes, localized)
    : `<p>${localized(
        'FABRICATE.Admin.Manager.DisableMultiStep.Body',
        'Existing multi-step recipes will run as one combined action and show only their final results for editing. Their steps are kept and restored if you turn multi-step recipes back on. No recipe data is deleted.'
      )}</p>`;
  const confirmed = await services.confirmDialog?.({
    title: localized(
      'FABRICATE.Admin.Manager.DisableMultiStep.Title',
      'Disable multi-step recipes?'
    ),
    content,
    yes: {
      label: localized('FABRICATE.Admin.Manager.DisableMultiStep.Confirm', 'Disable multi-step'),
      callback: () => true,
    },
    no: {
      label: localized('FABRICATE.Admin.Manager.DisableMultiStep.Cancel', 'Keep on'),
      callback: () => false,
    },
  });
  return confirmed === true;
}

/**
 * Whether `toggleFeature` may write `enabled` for Multi-step: turning it on is refused, with no
 * dialog, while the saved mode is `alchemy` (the normalizer clamps it off there); turning it off
 * asks {@link confirmDisableMultiStep}.
 */
export async function multiStepToggleAllowed({ services, systemId, enabled }) {
  if (enabled !== true) return confirmDisableMultiStep({ services, systemId });
  const system = services.getCraftingSystemManager?.()?.getSystem?.(systemId);
  return resolveResolutionModeAlias(system?.resolutionMode) !== 'alchemy';
}
