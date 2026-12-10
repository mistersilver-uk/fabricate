/**
 * The Character Prerequisite library as the action and recipe editors pick from it: `SetPicker`
 * options whose meta is each entry's preview, and a holder's ids split into the ones the library
 * knows and the ones it no longer holds, which the editors draw as danger notices, never tokens.
 */
import { prerequisitePreview } from '../../../../../systems/characterPrerequisites.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';

/** An entry's display name, else its id. */
export const prerequisiteName = (entry) => entry?.name || entry?.label || entry?.id || '';

/** The library's entries as `SetPicker` options. */
export const prerequisiteOptions = (entries) =>
  arrayOrEmpty(entries)
    .filter((entry) => typeof entry?.id === 'string' && entry.id !== '')
    .map((entry) => ({
      id: entry.id,
      label: prerequisiteName(entry),
      meta: prerequisitePreview(entry),
      dataId: entry.id,
    }));

/** Whether an id list is present but not a list, which readiness keeps as authored and blocks. */
export const prerequisiteListInvalid = (ids) => ids != null && !Array.isArray(ids);

/** `{ known, missing }`: the ids of `ids` that `entries` holds, then the ones it lacks, in order. */
export function splitPrerequisiteIds(ids, entries) {
  const held = new Set(arrayOrEmpty(entries).map((entry) => entry?.id));
  const list = arrayOrEmpty(ids);
  return {
    known: list.filter((id) => held.has(id)),
    missing: list.filter((id) => !held.has(id)),
  };
}

/**
 * The names of `ids` in order, or `null` when the list is not a list or any id is not in `entries`
 * (including when no library array was passed); an absent or empty list names nobody.
 */
export function prerequisiteNamesOf(ids, entries) {
  if (prerequisiteListInvalid(ids)) return null;
  const list = arrayOrEmpty(ids);
  if (list.length === 0) return [];
  const known = Array.isArray(entries) && splitPrerequisiteIds(list, entries).missing.length === 0;
  return known
    ? list.map((id) => prerequisiteName(entries.find((entry) => entry?.id === id)))
    : null;
}

/** `{ prerequisiteIds }` for a non-empty list, else `{}`, since the key is emitted only when non-empty. */
export const prerequisiteIdsPatch = (ids) => (ids.length > 0 ? { prerequisiteIds: [...ids] } : {});
