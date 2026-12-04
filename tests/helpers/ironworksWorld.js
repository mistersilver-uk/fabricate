/**
 * The lab's Ironworks, built fresh on every call: the content seeded with `library` (and with
 * `recipes` only when given), the persisted system by reference, that system with its library
 * normalized, and the raw recipes it owns.
 */
import { normalizeIterativeLibrary } from '../../src/systems/normalize/iterativeLibrary.js';
import { buildLabContent, LAB_SYSTEM_IDS } from '../view-lab/world/labContent.js';
import { seedIterativeRecipes, seedIterativeState } from '../view-lab/world/labIterative.js';

export function ironworksWorld({ library = 'populated', recipes: recipeState } = {}) {
  const content = buildLabContent();
  seedIterativeState(content, library);
  if (recipeState !== undefined) seedIterativeRecipes(content, [], recipeState);
  const persisted = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.IRONWORKS);
  const system = { ...persisted, iterative: normalizeIterativeLibrary(persisted.iterative) };
  const recipes = content.recipes.filter((entry) => entry.craftingSystemId === persisted.id);
  return { content, persisted, system, recipes };
}
