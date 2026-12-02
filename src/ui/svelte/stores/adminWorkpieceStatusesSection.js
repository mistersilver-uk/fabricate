/**
 * The library changes behind the Sessions screen's Statuses and Every session sections, for
 * `adminIterativeLibrarySection.js` to commit. Each takes the library clone and answers
 * `{ library, value }`, or `null` to refuse: a duplicate or empty status name, a max stacks that is
 * not a positive integer, a list held as authored that is not an array, or an every-session effect
 * with no counter to change.
 */
import { arrayOrEmpty, trimString } from '../../../utils/scalars.js';
import { reorderListByIndex } from './adminStoreInternals.js';
import {
  deriveIterativeId,
  libraryNameFault,
  uniqueLibraryLabel,
} from '../apps/manager/iterative/iterativeLibraryModel.js';

const STATUS_TEXT_KEYS = Object.freeze(['description']);
const EVERY_SESSION_KEYS = Object.freeze(['description', 'target', 'op', 'amount', 'when']);
const isUnset = (value) => [null, undefined, ''].includes(value);
const idsOf = (list) => list.map((entry) => entry.id);

/** The library with list `key` moved from index `from` to `to`, or `null` for an index it lacks. */
export function reorderedEntries(library, key, from, to) {
  const list = reorderListByIndex(library[key], from, to);
  return list ? { library: { ...library, [key]: list }, value: true } : null;
}

/** The library without entry `id` of list `key`, or `null` for a list or id it lacks. */
export function withoutEntry(library, key, id) {
  if (!Array.isArray(library[key]) || !library[key].some((entry) => entry.id === id)) return null;
  library[key] = library[key].filter((entry) => entry.id !== id);
  return { library, value: true };
}

/** The list `key` of `library` for a write, or `null` when it is held as authored and is not one. */
function listOf(library, key) {
  if (library[key] == null) return [];
  return Array.isArray(library[key]) ? library[key] : null;
}

/** The library with a status named `base` (uniquely) and one stack added; its `value` is its id. */
export function addedStatus(library, base) {
  const statuses = listOf(library, 'statuses');
  if (!statuses) return null;
  const label = uniqueLibraryLabel(statuses, base);
  const id = deriveIterativeId(label, 'status', idsOf(statuses));
  return {
    library: { ...library, statuses: [...statuses, { id, label, maxStacks: 1 }] },
    value: id,
  };
}

/** `status` with the keys `patch` names applied, or `null` when its name or stacks may not be written. */
function patchedStatus(statuses, status, patch) {
  const next = { ...status };
  if ('label' in patch) {
    if (libraryNameFault(statuses, status.id, patch.label)) return null;
    next.label = trimString(patch.label);
  }
  if ('maxStacks' in patch) {
    if (!Number.isInteger(patch.maxStacks) || patch.maxStacks < 1) return null;
    next.maxStacks = patch.maxStacks;
  }
  for (const key of STATUS_TEXT_KEYS) {
    if (!(key in patch)) continue;
    if (isUnset(patch[key])) delete next[key];
    else next[key] = patch[key];
  }
  return next;
}

/** Writes `patch` (`label`, `description`, `maxStacks`) onto status `id`. */
export function updatedStatus(library, id, patch) {
  const statuses = listOf(library, 'statuses');
  const index = statuses?.findIndex((entry) => entry.id === id) ?? -1;
  const next = index < 0 ? null : patchedStatus(statuses, statuses[index], patch);
  if (!next) return null;
  return {
    library: { ...library, statuses: statuses.map((entry, at) => (at === index ? next : entry)) },
    value: true,
  };
}

/** The library with a new `subtract 1` effect on its first counter; its `value` is the effect's id. */
export function addedEverySession(library) {
  const entries = listOf(library, 'everySession');
  const counter = arrayOrEmpty(library.counters)[0];
  if (!entries || !counter) return null;
  const id = deriveIterativeId('', 'everySession', idsOf(entries));
  const entry = {
    id,
    target: { kind: 'counter', counterId: counter.id },
    op: 'subtract',
    amount: '1',
    when: { combine: 'all' },
  };
  return { library: { ...library, everySession: [...entries, entry] }, value: id };
}

/** Writes `patch` (`description`, `target`, `op`, `amount`, `when`) onto every-session effect `id`. */
export function updatedEverySession(library, id, patch) {
  const entries = listOf(library, 'everySession');
  const index = entries?.findIndex((entry) => entry.id === id) ?? -1;
  if (index < 0) return null;
  const next = { ...entries[index] };
  for (const key of EVERY_SESSION_KEYS) {
    if (!(key in patch)) continue;
    if (key === 'description' && isUnset(patch[key])) delete next[key];
    else next[key] = patch[key];
  }
  return {
    library: {
      ...library,
      everySession: entries.map((entry, at) => (at === index ? next : entry)),
    },
    value: true,
  };
}

/** The Sessions screen's writers over the section's `commit`, with `localized(key, fallback)` for a new name. */
export function sessionsLibraryWriters(commit, localized) {
  return {
    /** Adds a Status under a placeholder name, one stack deep; answers its id. */
    addStatus: () =>
      commit((library) =>
        addedStatus(
          library,
          localized('FABRICATE.Admin.Manager.Iterative.NewStatusLabel', 'New status')
        )
      ),
    /** Writes `patch` (`label`, `description`, `maxStacks`); a duplicate or empty name is refused. */
    updateStatus: (id, patch) => commit((library) => updatedStatus(library, id, patch ?? {})),
    reorderStatuses: (from, to) =>
      commit((library) => reorderedEntries(library, 'statuses', from, to)),
    /** Removes the Status and rewrites no reference to it; the caller has confirmed. */
    deleteStatus: (id) => commit((library) => withoutEntry(library, 'statuses', id)),
    /** Adds an Every-session Effect, a decrement of the first counter; answers its id. */
    addEverySession: () => commit(addedEverySession),
    /** Writes `patch` (`description`, `target`, `op`, `amount`, `when`) onto the effect. */
    updateEverySession: (id, patch) =>
      commit((library) => updatedEverySession(library, id, patch ?? {})),
    reorderEverySession: (from, to) =>
      commit((library) => reorderedEntries(library, 'everySession', from, to)),
    deleteEverySession: (id) => commit((library) => withoutEntry(library, 'everySession', id)),
  };
}
