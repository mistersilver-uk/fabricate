/**
 * The id a new iterative library entry is minted with and the name rule its label keeps, as pure
 * functions: the camelCase id, a label no other entry holds, and the ids of entries sharing a name.
 */
import { isIterativeId } from '../../systems/normalize/iterativeRecord.js';
import { arrayOrEmpty, trimString } from '../../utils/scalars.js';

const ID_FALLBACKS = Object.freeze({
  counter: 'counter',
  action: 'action',
  cost: 'cost',
  effect: 'effect',
  material: 'material',
  actionAdjustment: 'actionAdjustment',
  recipeValue: 'recipeValue',
  startRule: 'startRule',
  circumstance: 'circumstance',
  status: 'status',
  everySession: 'everySession',
});

const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1);
// A word typed in capitals reads as one acronym, so only its first letter keeps its case.
const settle = (word) => (word === word.toUpperCase() ? word.toLowerCase() : word);

function camelCase(label) {
  const words = trimString(label)
    .split(/[^A-Za-z0-9]+/u)
    .filter(Boolean)
    .map(settle);
  if (words.length === 0) return '';
  const [first, ...rest] = words;
  return `${first.charAt(0).toLowerCase()}${first.slice(1)}${rest.map(capitalize).join('')}`;
}

// A camelCase label starting with a letter stands as the id; any other label is prefixed by the kind's fallback.
function baseIdFrom(camel, fallback) {
  if (/^[a-z]/u.test(camel)) return camel;
  if (camel === '') return fallback;
  return `${fallback}${capitalize(camel)}`;
}

/**
 * The id a new entry of an `ID_FALLBACKS` kind is created with: its label in camelCase, or the
 * kind's fallback when the label holds no ASCII letter or digit, with a numeric suffix until it is
 * absent from `takenIds`. It is minted once and never rewritten, so a rename edits no reference.
 */
export function deriveIterativeId(label, kind, takenIds = []) {
  const fallback = ID_FALLBACKS[kind];
  if (!fallback) throw new Error(`no iterative id fallback for "${kind}"`);
  const camel = camelCase(label);
  const base = baseIdFrom(camel, fallback);
  const taken = new Set(takenIds);
  let id = base;
  let suffix = 2;
  while (taken.has(id)) {
    id = `${base}${suffix}`;
    suffix += 1;
  }
  if (!isIterativeId(id)) throw new Error(`derived iterative id "${id}" is not a valid id`);
  return id;
}

const nameKey = (label) => trimString(label).toLowerCase();

/** `'empty'` or `'duplicate'` when `label` may not name entry `id` of `entries` (counters, statuses), else `null`. */
export function libraryNameFault(entries, id, label) {
  const key = nameKey(label);
  if (key === '') return 'empty';
  const clash = arrayOrEmpty(entries).some(
    (entry) => entry.id !== id && nameKey(entry.label) === key
  );
  return clash ? 'duplicate' : null;
}

/** A label no other entry of `entries` holds: `base`, then `base 2`, `base 3` and so on. */
export function uniqueLibraryLabel(entries, base) {
  let label = base;
  let n = 2;
  while (libraryNameFault(entries, '', label)) {
    label = `${base} ${n}`;
    n += 1;
  }
  return label;
}

/** The ids of every entry of `entries` whose persisted name another entry shares. */
export function duplicateLibraryIds(entries) {
  const list = arrayOrEmpty(entries);
  const tally = new Map();
  for (const entry of list)
    tally.set(nameKey(entry.label), (tally.get(nameKey(entry.label)) ?? 0) + 1);
  return new Set(
    list.filter((e) => nameKey(e.label) !== '' && tally.get(nameKey(e.label)) > 1).map((e) => e.id)
  );
}
