/**
 * A character's recipe lists in `flags.fabricate.fabricate.recipeLists` on the world actor. The
 * data-models spec's Recipe Lists Flag owns the rules; this is the one place that reads,
 * normalizes and writes them.
 */

import { FABRICATE_FLAG_NAMESPACE, getFabricateFlag } from '../config/flags.js';
import { getEssenceIconName, normalizeEssenceIcon } from '../ui/svelte/util/essenceIcons.js';
import {
  MANAGER_COLOR_TOKEN_KEYS,
  normalizeManagerColorToken,
} from '../ui/svelte/util/managerColorTokens.js';
import { randomId } from '../utils/randomId.js';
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

/**
 * Replace the favourites with `recipeIds`, in that order. The caller sends the whole raw list, so a
 * recipe hidden for a while stays in it. Resolves the new list, or `null` with no write when the
 * user may not edit.
 */
export async function writeFavouriteRecipes(actor, { user, recipeIds } = {}) {
  if (!canEditRecipeLists(actor, user)) return null;
  const next = uniqueIds(recipeIds);
  const record = { [`${FLAG_PATH}.favourites`]: next };
  if (offersClientList(actor, user, readLists(actor)))
    record[`${FLAG_PATH}.favouritesSeeded`] = true;
  await actor.update(record);
  return next;
}

export const COLLECTION_NAME_MAX = 40;
export const COLLECTION_NOTE_MAX = 90;
const DEFAULT_COLLECTION_ICON = 'fas fa-bookmark';

const clipped = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const collectionIcon = (icon) =>
  getEssenceIconName(icon) ? normalizeEssenceIcon(icon) : DEFAULT_COLLECTION_ICON;

const hasId = (entry) => isPlainObject(entry) && typeof entry.id === 'string' && entry.id !== '';

/** A display copy of a stored collection, each field safe to read. */
function displayCollection(entry) {
  return {
    id: entry.id,
    name: clipped(entry.name, COLLECTION_NAME_MAX),
    note: clipped(entry.note, COLLECTION_NOTE_MAX),
    icon: collectionIcon(entry.icon),
    colour: normalizeManagerColorToken(entry.colour),
    recipeIds: uniqueIds(entry.recipeIds),
  };
}

function displayCollections(rawCollections) {
  const seen = new Set();
  return rawCollections.filter(hasId).flatMap((entry) => {
    if (seen.has(entry.id)) return [];
    seen.add(entry.id);
    return [displayCollection(entry)];
  });
}

/** The character's collections as display copies, in stored order. Reading never writes. */
export function readCollections(actor) {
  return actor ? displayCollections(readLists(actor).collections) : [];
}

/** The stored array itself, so entries this module cannot use still survive a write. */
function rawCollections(actor) {
  const raw = getFabricateFlag(actor, RECIPE_LISTS_FLAG_KEY);
  return isPlainObject(raw) && Array.isArray(raw.collections) ? raw.collections : [];
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const nameKey = (name) => name.toLowerCase();

/**
 * Every collection write resolves `null` (nothing written) when the user may not edit the
 * character, else `{ ok, reason, changed, collection, collections }`. `reason` is a code, never
 * text: `emptyName`, `duplicateName` or `notFound` (with `ok` false), else `null`. `collections`
 * is the display list after the write and `collection` the display copy of the one written. A
 * delete also gives `removed`, the stored entry as it was, and `removedIndex`, for a restore.
 */
async function writeCollections(actor, user, build) {
  if (!canEditRecipeLists(actor, user)) return null;
  const current = rawCollections(actor);
  const built = build(current);
  const refused = built.reason ?? null;
  const next = refused ? current : built.next;
  const changed = !refused && !sameJson(next, current);
  if (changed) await actor.update({ [`${FLAG_PATH}.collections`]: next });
  const collections = displayCollections(next);
  return {
    ok: !refused,
    reason: refused,
    changed,
    collection: built.entry ? displayCollection(built.entry) : null,
    removed: built.removedIndex === undefined ? null : structuredClone(built.entry),
    removedIndex: built.removedIndex ?? null,
    collections,
  };
}

/** A name problem, or the clipped name. */
function checkName(raw, others) {
  const name = clipped(raw, COLLECTION_NAME_MAX);
  if (!name) return { reason: 'emptyName' };
  if (others.some((entry) => nameKey(clipped(entry.name, COLLECTION_NAME_MAX)) === nameKey(name))) {
    return { reason: 'duplicateName' };
  }
  return { name };
}

const othersOf = (current, id) => current.filter((entry) => hasId(entry) && entry.id !== id);
const indexOfId = (current, id) => current.findIndex((entry) => hasId(entry) && entry.id === id);

/** Apply `change(entry)` to one stored collection, keeping every other entry as stored. */
function editOne(id, change) {
  return (current) => {
    const index = indexOfId(current, id);
    if (index < 0) return { reason: 'notFound' };
    const outcome = change(current[index], othersOf(current, id));
    if (outcome.reason) return outcome;
    const next = current.map((entry, at) => (at === index ? outcome.entry : entry));
    return { next, entry: outcome.entry };
  };
}

/**
 * Create a collection at the end. Without a colour it takes the next one in the palette by the
 * number of collections. `recipeIds` seeds the order.
 */
export function createCollection(actor, { user, name, note, icon, colour, recipeIds } = {}) {
  return writeCollections(actor, user, (current) => {
    const checked = checkName(name, othersOf(current, null));
    if (checked.reason) return checked;
    const entry = {
      id: randomId(),
      name: checked.name,
      note: clipped(note, COLLECTION_NOTE_MAX),
      icon: collectionIcon(icon),
      colour:
        colour === undefined || colour === null
          ? MANAGER_COLOR_TOKEN_KEYS[current.length % MANAGER_COLOR_TOKEN_KEYS.length]
          : normalizeManagerColorToken(colour),
      recipeIds: uniqueIds(recipeIds),
    };
    return { next: [...current, entry], entry };
  });
}

/** Change any of `name`, `note`, `icon` and `colour`; fields left out stay as stored. */
export function updateCollection(actor, { user, id, patch } = {}) {
  return writeCollections(
    actor,
    user,
    editOne(id, (entry, others) => {
      const changes = {};
      if (patch?.name !== undefined) {
        const checked = checkName(patch.name, others);
        if (checked.reason) return checked;
        changes.name = checked.name;
      }
      if (patch?.note !== undefined) changes.note = clipped(patch.note, COLLECTION_NOTE_MAX);
      if (patch?.icon !== undefined) changes.icon = collectionIcon(patch.icon);
      if (patch?.colour !== undefined) changes.colour = normalizeManagerColorToken(patch.colour);
      return { entry: { ...entry, ...changes } };
    })
  );
}

/** Remove a collection. The result's `removed` and `removedIndex` are what a restore needs. */
export function deleteCollection(actor, { user, id } = {}) {
  return writeCollections(actor, user, (current) => {
    const index = indexOfId(current, id);
    if (index < 0) return { reason: 'notFound' };
    return {
      next: current.filter((_, at) => at !== index),
      entry: current[index],
      removedIndex: index,
    };
  });
}

/**
 * Put the named recipes first in the given order, adding any that are missing. The rest keep their
 * relative order after them, so ordering only the recipes on show never loses a hidden one.
 */
export function orderCollectionRecipes(actor, { user, id, recipeIds } = {}) {
  return writeCollections(
    actor,
    user,
    editOne(id, (entry) => ({
      entry: {
        ...entry,
        recipeIds: uniqueIds([...uniqueIds(recipeIds), ...uniqueIds(entry.recipeIds)]),
      },
    }))
  );
}

/** Append `add` ids not already present, then drop `remove` ids, in one write. */
export function changeCollectionRecipes(actor, { user, id, add, remove } = {}) {
  return writeCollections(
    actor,
    user,
    editOne(id, (entry) => {
      const dropped = new Set(uniqueIds(remove));
      const recipeIds = uniqueIds([...uniqueIds(entry.recipeIds), ...uniqueIds(add)]).filter(
        (recipeId) => !dropped.has(recipeId)
      );
      return sameJson(recipeIds, uniqueIds(entry.recipeIds))
        ? { entry }
        : { entry: { ...entry, recipeIds } };
    })
  );
}

/**
 * Put the named collections first in the given order. Any not named, and any stored entry this
 * module cannot use, keep their relative order after them.
 */
export function reorderCollections(actor, { user, ids } = {}) {
  return writeCollections(actor, user, (current) => {
    const order = uniqueIds(ids);
    const named = order.flatMap((id) => {
      const entry = current.find((candidate) => hasId(candidate) && candidate.id === id);
      return entry ? [entry] : [];
    });
    const rest = current.filter((entry) => !named.includes(entry));
    return { next: [...named, ...rest] };
  });
}

/**
 * Put a deleted collection back at `index` with its own id (an Undo). Nothing is written when
 * that id is present again. Its name is kept as it was even when another collection has taken
 * it since, so an Undo never fails.
 */
export function restoreCollection(actor, { user, collection, index } = {}) {
  return writeCollections(actor, user, (current) => {
    if (!hasId(collection) || indexOfId(current, collection.id) >= 0) return { next: current };
    const at = Number.isInteger(index)
      ? Math.min(Math.max(index, 0), current.length)
      : current.length;
    return { next: [...current.slice(0, at), collection, ...current.slice(at)], entry: collection };
  });
}
