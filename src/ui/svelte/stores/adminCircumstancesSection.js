/**
 * The library changes behind the Sessions screen's Circumstances card, for
 * `adminIterativeLibrarySection.js` to commit. Each takes the library clone and answers
 * `{ library, value }`, or `null` to refuse: a block kept as authored, an unknown entry or index, or
 * a name that is empty or another circumstance's. Every change ends in {@link writeCircumstances}.
 */
import {
  CIRCUMSTANCE_ROLL_DEFAULT,
  circumstancesFault,
  normalizeCircumstances,
} from '../../../systems/normalize/iterativeCircumstances.js';
import { trimString } from '../../../utils/scalars.js';
import {
  deriveIterativeId,
  libraryNameFault,
  uniqueLibraryLabel,
} from '../apps/manager/iterative/iterativeLibraryModel.js';

import { idsOf, isUnset, reorderListByIndex } from './adminStoreInternals.js';

const ENTRY_KEYS = Object.freeze(['tint', 'next', 'checkBonus']);
const BLANK = Object.freeze({ enabled: false, startId: null, roll: CIRCUMSTANCE_ROLL_DEFAULT });

/** The block a write edits: a normalized copy, the blank one when none is authored, or `null` when it is kept as authored. */
function blockOf(library) {
  const raw = library.circumstances;
  if (raw == null) return { ...BLANK, list: [] };
  return circumstancesFault(raw) === null ? normalizeCircumstances(raw) : null;
}

/** The library with `next` as its circumstances block; `value` is what the write answers. */
export const writeCircumstances = (library, next, value = true) => ({
  library: { ...library, circumstances: next },
  value,
});

const entryOf = (list, label, extra) => ({
  id: deriveIterativeId(label, 'circumstance', idsOf(list)),
  label,
  tint: null,
  range: null,
  next: null,
  checkBonus: 0,
  ...extra,
});

/** The two circumstances turning on with none seeds: Normal 1–75, then Good 76–100 at +2, which Normal always follows. */
function seeded({ normal, good }) {
  const first = entryOf([], normal, { tint: 'mist', range: { min: 1, max: 75 } });
  const second = entryOf([first], good, {
    tint: 'sage',
    range: { min: 76, max: 100 },
    checkBonus: 2,
    next: {
      circumstanceId: first.id,
      always: true,
      roll: CIRCUMSTANCE_ROLL_DEFAULT,
      range: { min: 1, max: 100 },
    },
  });
  return { startId: first.id, list: [first, second] };
}

/** Turns the block on or off; on with an empty list seeds it with `labels`. */
export function switchedCircumstances(library, enabled, labels) {
  const block = blockOf(library);
  if (!block) return null;
  const seed = enabled && block.list.length === 0 ? seeded(labels) : {};
  return writeCircumstances(library, { ...block, ...seed, enabled: enabled === true });
}

/** Writes the block's `startId` or `roll`. */
export function patchedCircumstances(library, patch) {
  const block = blockOf(library);
  if (!block) return null;
  const next = { ...block };
  if ('startId' in patch) next.startId = patch.startId || null;
  if ('roll' in patch) next.roll = String(patch.roll ?? '');
  return writeCircumstances(library, next);
}

/** Appends a lavender, unranged circumstance named `base` (uniquely), the start when none is; `value` is its id. */
export function addedCircumstance(library, base) {
  const block = blockOf(library);
  if (!block) return null;
  const entry = entryOf(block.list, uniqueLibraryLabel(block.list, base), { tint: 'lavender' });
  const startHeld = block.list.some((item) => item.id === block.startId);
  return writeCircumstances(
    library,
    { ...block, startId: startHeld ? block.startId : entry.id, list: [...block.list, entry] },
    entry.id
  );
}

/** A range with both ends blank is no range; a blank end stays `null`, never `0`. */
const rangeOf = (range) => {
  const min = range?.min ?? null;
  const max = range?.max ?? null;
  return min === null && max === null ? null : { min, max };
};

function patchedEntry(list, entry, patch) {
  const next = { ...entry };
  if ('label' in patch) {
    if (libraryNameFault(list, entry.id, patch.label)) return null;
    next.label = trimString(patch.label);
  }
  if ('description' in patch) {
    if (isUnset(trimString(patch.description))) delete next.description;
    else next.description = patch.description;
  }
  for (const key of ENTRY_KEYS) if (key in patch) next[key] = patch[key];
  if ('range' in patch) next.range = rangeOf(patch.range);
  if ('checkBonus' in patch && !Number.isSafeInteger(patch.checkBonus)) return null;
  return next;
}

/** Writes `patch` (`label`, `description`, `tint`, `range`, `next`, `checkBonus`) onto circumstance `id`; its id never changes. */
export function updatedCircumstance(library, id, patch) {
  const block = blockOf(library);
  const index = block ? block.list.findIndex((entry) => entry.id === id) : -1;
  const next = index < 0 ? null : patchedEntry(block.list, block.list[index], patch);
  if (!next) return null;
  return writeCircumstances(library, {
    ...block,
    list: block.list.map((entry, at) => (at === index ? next : entry)),
  });
}

export function reorderedCircumstances(library, from, to) {
  const block = blockOf(library);
  const list = block && reorderListByIndex(block.list, from, to);
  return list ? writeCircumstances(library, { ...block, list }) : null;
}

/** Removes circumstance `id` and rewrites no reference to it; the caller has confirmed. */
export function withoutCircumstance(library, id) {
  const block = blockOf(library);
  if (!block || block.list.every((entry) => entry.id !== id)) return null;
  return writeCircumstances(library, {
    ...block,
    list: block.list.filter((entry) => entry.id !== id),
  });
}

/** The Circumstances card's writers over the section's `commit`, with `localized(key, fallback)` for a new name. */
export function circumstancesWriters(commit, localized) {
  const labels = () => ({
    normal: localized('FABRICATE.Admin.Manager.Iterative.Circumstances.SeedNormal', 'Normal'),
    good: localized('FABRICATE.Admin.Manager.Iterative.Circumstances.SeedGood', 'Good'),
  });
  return {
    /** Turns circumstances on or off at once; on with none seeds Normal and Good. */
    setCircumstancesEnabled: (enabled) =>
      commit((library) => switchedCircumstances(library, enabled, labels())),
    /** Writes `patch` (`startId`, `roll`). */
    updateCircumstances: (patch) => commit((library) => patchedCircumstances(library, patch ?? {})),
    /** Appends a "New circumstance"; answers its id. */
    addCircumstance: () =>
      commit((library) =>
        addedCircumstance(
          library,
          localized('FABRICATE.Admin.Manager.Iterative.Circumstances.NewLabel', 'New circumstance')
        )
      ),
    updateCircumstance: (id, patch) =>
      commit((library) => updatedCircumstance(library, id, patch ?? {})),
    reorderCircumstances: (from, to) =>
      commit((library) => reorderedCircumstances(library, from, to)),
    deleteCircumstance: (id) => commit((library) => withoutCircumstance(library, id)),
  };
}
