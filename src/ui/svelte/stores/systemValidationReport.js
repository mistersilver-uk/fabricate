/**
 * The GM overview's system validation report for the selected system: the pure aggregator's input
 * assembled from the store's services, its managed components and each environment's composition.
 */
import { evaluateSystemValidation } from '../../../systems/systemValidation.js';

import { gatheringValidationInput } from './gatheringValidationInput.js';

const EMPTY_REPORT = Object.freeze({
  issues: [],
  counts: { critical: 0, warning: 0, info: 0, blockers: 0 },
  blocksSystem: false,
});

/**
 * @param {object} seams `services`, `managedItems(system)` and `compositionOf(environment)`.
 * @param {object | null} selectedSystem
 * @param {object[]} environments The selected system's environments, as just listed.
 */
export function buildSystemValidationReport(
  { services, managedItems, compositionOf },
  selectedSystem,
  environments = []
) {
  if (!selectedSystem) return structuredClone(EMPTY_REPORT);
  const recipeManager = services.getRecipeManager?.();
  const recipes = recipeManager?.getRecipes
    ? recipeManager.getRecipes({ craftingSystemId: selectedSystem.id })
    : [];
  return evaluateSystemValidation(selectedSystem, {
    recipes,
    components: managedItems(selectedSystem),
    environments: (Array.isArray(environments) ? environments : []).map((environment) => ({
      ...environment,
      composition: compositionOf(environment),
    })),
    gathering: gatheringValidationInput(services, selectedSystem.id),
  });
}
