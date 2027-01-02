/**
 * The three-way compare a draft editor saves through (#3847): what the editor opened with
 * (`baseline`), what the GM has now (`draft`) and what storage holds now (`stored`), all three
 * passed through the same read and clone by the caller. A plain object compares by its top-level
 * keys, each list or object under one of them as one key; any other value is one key, named
 * {@link WHOLE_VALUE}.
 *
 * A key the GM did not edit takes the stored value. An edited key takes the draft, unless storage
 * moved it to a third value since the baseline: that key is a conflict, and it keeps the stored
 * value. An edit that equals the stored value is neither a change nor a conflict, so a GM's own
 * save echoing back raises nothing.
 */

/** The one key a value that is not a plain object is compared under. */
export const WHOLE_VALUE = '';

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** How one key settles: `kept` (stored), `changed` (the draft's) or `conflict` (stored, held). */
function settle(baseline, draft, stored) {
  if (same(draft, baseline) || same(draft, stored)) return 'kept';
  return same(stored, baseline) ? 'changed' : 'conflict';
}

/**
 * `{ merged, changed, removed, conflicts }`: the whole value to write, the keys the draft
 * changed, the keys it removed, and each conflict as `{ key, baseline, draft, stored }`, where an
 * absent side is `undefined`. A value with no change writes nothing new: `merged` equals `stored`.
 */
export function stagedChanges({ baseline, draft, stored }) {
  if (![baseline, draft, stored].every(isRecord)) {
    const kind = settle(baseline, draft, stored);
    return {
      merged: kind === 'changed' ? draft : stored,
      changed: kind === 'changed' ? [WHOLE_VALUE] : [],
      removed: [],
      conflicts: kind === 'conflict' ? [{ key: WHOLE_VALUE, baseline, draft, stored }] : [],
    };
  }
  const merged = {};
  const changed = [];
  const removed = [];
  const conflicts = [];
  const keys = new Set([...Object.keys(draft), ...Object.keys(stored), ...Object.keys(baseline)]);
  for (const key of keys) {
    const sides = { baseline: baseline[key], draft: draft[key], stored: stored[key] };
    const kind = settle(sides.baseline, sides.draft, sides.stored);
    if (kind === 'conflict') conflicts.push({ key, ...sides });
    if (kind === 'changed') (Object.hasOwn(draft, key) ? changed : removed).push(key);
    const value = kind === 'changed' ? sides.draft : sides.stored;
    if (value !== undefined) merged[key] = value;
  }
  return { merged, changed, removed, conflicts };
}

/** Whether a compare's `merged` holds anything the stored value does not. */
export const writesSomething = ({ changed, removed }) => changed.length + removed.length > 0;
