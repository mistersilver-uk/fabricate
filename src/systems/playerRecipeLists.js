/**
 * A character's recipe lists in `flags.fabricate.fabricate.recipeLists` on the world actor. The
 * data-models spec's Recipe Lists Flag owns the rules; this is the one place that reads,
 * normalizes and writes them.
 */

import { FABRICATE_FLAG_NAMESPACE, getFabricateFlag } from '../config/flags.js';
import { isPlainObject } from '../utils/scalars.js';

/** Never rename it: it names data persisted in worlds. */
export const RECIPE_LISTS_FLAG_KEY = 'recipeLists';

const FLAG_PATH = `flags.${FABRICATE_FLAG_NAMESPACE}.${FABRICATE_FLAG_NAMESPACE}.${RECIPE_LISTS_FLAG_KEY}`;

const uniqueIds = (values) => [
  ...new Set((Array.isArray(values) ? values : []).filter((id) => typeof id === 'string' && id)),
];

/** The stored value as `{ favourites, collections, favouritesSeeded }`, each safe to read. */
export function normalizeRecipeLists(raw) {
  const source = isPlainObject(raw) ? raw : {};
  const collections = Array.isArray(source.collections)
    ? source.collections.filter((entry) => isPlainObject(entry) && typeof entry.id === 'string')
    : [];
  return {
    favourites: uniqueIds(source.favourites),
    collections,
    favouritesSeeded: source.favouritesSeeded === true,
  };
}

const readLists = (actor) => normalizeRecipeLists(getFabricateFlag(actor, RECIPE_LISTS_FLAG_KEY));

const isOwner = (actor, user) => actor?.testUserPermission?.(user, 'OWNER') === true;

/** Whether this user may change the actor's lists: a GM, or an owner of the actor. */
export function canEditRecipeLists(actor, user) {
  return Boolean(actor) && (user?.isGM === true || isOwner(actor, user));
}

/** Only a non-GM owner, before the first change, is offered their own client list. */
function offersClientList(actor, user, lists) {
  return user?.isGM !== true && !lists.favouritesSeeded && isOwner(actor, user);
}

function favouritesWithClientList(actor, user, lists, clientIds) {
  return offersClientList(actor, user, lists)
    ? uniqueIds([...lists.favourites, ...uniqueIds(clientIds)])
    : lists.favourites;
}

/** The favourite ids to show for the actor. Reading never writes. */
export function readFavouriteRecipeIds(actor, { user, clientIds = [] } = {}) {
  if (!actor) return [];
  return [...favouritesWithClientList(actor, user, readLists(actor), clientIds)];
}

/**
 * Set one recipe's favourite state, or toggle it when `favourite` is omitted. Re-reads the flag,
 * applies the change to the raw list and writes only the `favourites` array. Resolves the new
 * list, or `null` with no write when the user may not edit.
 */
export async function setFavouriteRecipe(
  actor,
  { user, clientIds = [], recipeId, favourite } = {}
) {
  if (!recipeId || !canEditRecipeLists(actor, user)) return null;
  const lists = readLists(actor);
  const current = favouritesWithClientList(actor, user, lists, clientIds);
  const wanted = typeof favourite === 'boolean' ? favourite : !current.includes(recipeId);
  const next = wanted ? uniqueIds([...current, recipeId]) : current.filter((id) => id !== recipeId);
  const seeding = offersClientList(actor, user, lists);
  const unchanged =
    next.length === current.length && next.every((id, index) => id === current[index]);
  if (unchanged && !seeding) return next;
  const record = { [`${FLAG_PATH}.favourites`]: next };
  if (seeding) record[`${FLAG_PATH}.favouritesSeeded`] = true;
  await actor.update(record);
  return next;
}
