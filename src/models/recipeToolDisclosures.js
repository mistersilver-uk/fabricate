/**
 * A recipe's `toolDisclosures: { [toolId]: Disclosure }`: one disclosure per Tool the recipe names,
 * however many of its scopes name it (`data-models` § Disclosure).
 */
import { normalizeDisclosure } from './disclosure.js';
import { allToolIdsOf } from './toolAlternatives.js';

const listOf = (value) => (Array.isArray(value) ? value : []);

/** Every Tool id `recipe` names: its own, each step's and each ingredient set's, groups included. */
export function recipeToolIds(recipe) {
  const scopes = [
    recipe,
    ...listOf(recipe?.ingredientSets),
    ...listOf(recipe?.steps).flatMap((step) => [step, ...listOf(step?.ingredientSets)]),
  ];
  return new Set(scopes.flatMap(allToolIdsOf));
}

/** `raw` kept for the Tools `recipe` names, each normalized and never hideable; `null` when none. */
export function normalizeToolDisclosures(raw, recipe) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const named = recipeToolIds(recipe);
  const kept = Object.entries(raw)
    .filter(([toolId]) => named.has(toolId))
    .map(([toolId, entry]) => [toolId, normalizeDisclosure(entry)])
    .filter(([, disclosure]) => disclosure);
  return kept.length > 0 ? Object.fromEntries(kept) : null;
}
