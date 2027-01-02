/** The recent crafts card's two states: a recipe crafted and failed before, and one never crafted. */
import { craftingRun, step } from './labRunStates.js';

const RECIPE_ID = 'sm-r-steel-ingot';
const HOUR = 3600;
const DAY = 24 * HOUR;

export const RECENT_CRAFTS_RESULT_ROW_STATES = Object.freeze({
  'recent-crafts': () => {},
  'recent-crafts-empty': () => {},
});

const made = (name, quantity) => ({ name, quantity, itemUuid: `Item.lab-${name}` });

/** A finished run of the recipe, its one step having produced `results`. */
function finished({ id, actor, recipe, status, age, now, results }) {
  return craftingRun({
    id,
    actorUuid: actor.uuid,
    userId: 'user-lab-player',
    systemId: recipe.craftingSystemId,
    recipeId: recipe.id,
    status,
    finishedAt: now - age,
    steps: [step(0, status, { createdResults: results })],
  });
}

/**
 * Replaces the history of the lab recipe in `containers` for the two recent-crafts states, which
 * leaves the other recipes' runs as they were.
 */
export function seedRecentCrafts(containers, { actor, recipes, state, now }) {
  if (!Object.hasOwn(RECENT_CRAFTS_RESULT_ROW_STATES, state ?? '')) return;
  const recipe = recipes.find((entry) => entry.id === RECIPE_ID);
  if (!recipe) return;
  const { history } = containers.craftingRuns;
  const others = history.filter((run) => run.recipeId !== RECIPE_ID);
  history.length = 0;
  history.push(...others);
  if (state === 'recent-crafts-empty') return;
  const run = (id, status, age, results) =>
    finished({ id, actor, recipe, status, age, now, results });
  history.unshift(
    run('lab-recent-made', 'succeeded', 2 * HOUR, [made('Steel Ingot', 2), made('Slag', 1)]),
    run('lab-recent-failed', 'failed', DAY + HOUR, []),
    run('lab-recent-older', 'succeeded', 5 * DAY, [made('Steel Ingot', 1)])
  );
}
