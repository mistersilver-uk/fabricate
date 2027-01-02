/** The recent crafts card's states: a recipe crafted and failed before, one never crafted, and one with a craft under way, a reward to choose and a tier reached. */
import { craftingRun, recentCraftsStateRuns, step } from './labRunStates.js';

const RECIPE_ID = 'sm-r-steel-ingot';
const ROUTED_RECIPE_ID = 'rw-r-blade';
const LAB_USER_ID = 'user-lab-player';
const HOUR = 3600;
const DAY = 24 * HOUR;

export const RECENT_CRAFTS_RESULT_ROW_STATES = Object.freeze({
  'recent-crafts': () => {},
  'recent-crafts-empty': () => {},
  'recent-crafts-states': () => {},
});

const made = (name, quantity) => ({ name, quantity, itemUuid: `Item.lab-${name}` });

/** A finished run of the recipe, its one step having produced `results`. */
function finished({ id, actor, recipe, status, age, now, results }) {
  return craftingRun({
    id,
    actorUuid: actor.uuid,
    userId: LAB_USER_ID,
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
  if (state === 'recent-crafts-states') return seedStates(containers, { actor, recipes });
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

/** The routed recipe's history replaced by one craft under way, one owing a reward and one at a tier. */
function seedStates(containers, { actor, recipes }) {
  const recipe = recipes.find((entry) => entry.id === ROUTED_RECIPE_ID);
  if (!recipe) return;
  const { active, history } = recentCraftsStateRuns(
    { actorUuid: actor.uuid, userId: LAB_USER_ID, recipes },
    recipe
  );
  const { craftingRuns } = containers;
  craftingRuns.history = craftingRuns.history.filter((run) => run.recipeId !== ROUTED_RECIPE_ID);
  craftingRuns.history.unshift(...history);
  for (const run of active) craftingRuns.active[run.id] = run;
}
