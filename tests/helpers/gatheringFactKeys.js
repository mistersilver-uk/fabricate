/**
 * The keys the Journal's gathering facts added to a run record and its projection, removed by
 * name before a gathering golden digests either, so the golden files stay byte-identical and so
 * prove nothing else moved:
 * - `resolutionMeta.steps`, wherever a check result carries its award report;
 * - `startNode` on an economy effect's receipt and plan;
 * - `gatheringFacts` on the Journal projection.
 *
 * Each removal is counted, so a test can show the keys were there before they were removed, and
 * the removal cannot hide a missing field.
 */

const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/** Removes each named key wherever `match(key, parentKey, holder)` says, counting each. */
function strip(value, match, counts, parentKey = null) {
  if (Array.isArray(value)) {
    for (const entry of value) strip(entry, match, counts, parentKey);
    return value;
  }
  if (!value || typeof value !== 'object') return value;
  for (const key of Object.keys(value)) {
    if (match(key, parentKey, value)) {
      counts[key] = (counts[key] ?? 0) + 1;
      delete value[key];
      continue;
    }
    strip(value[key], match, counts, key);
  }
  return value;
}

const inEconomyEffect = (effect) => effect?.kind === 'commitGatheringEconomy';

/** A copy of a stored run without `resolutionMeta.steps` and an economy effect's `startNode`. */
export function withoutGatheringFactRecordKeys(record, counts = {}) {
  const copy = clone(record);
  // Mark each economy effect's receipt and plan, so only their `startNode` is removed.
  for (const effect of copy?.executionJournal?.effects ?? []) {
    if (!inEconomyEffect(effect)) continue;
    for (const part of [effect.receipt, effect.planned]) {
      if (part && typeof part === 'object' && Object.hasOwn(part, 'startNode')) {
        counts.startNode = (counts.startNode ?? 0) + 1;
        delete part.startNode;
      }
    }
  }
  return strip(copy, (key, parentKey) => key === 'steps' && parentKey === 'resolutionMeta', counts);
}

/** A copy of a Journal projection without its `gatheringFacts`. */
export function withoutGatheringFactProjectionKeys(projection, counts = {}) {
  const copy = clone(projection);
  if (copy && typeof copy === 'object' && Object.hasOwn(copy, 'gatheringFacts')) {
    counts.gatheringFacts = (counts.gatheringFacts ?? 0) + 1;
    delete copy.gatheringFacts;
  }
  return copy;
}

/** A copy of an award report without its `steps`. */
export function withoutStepsKey(meta, counts = {}) {
  const copy = clone(meta);
  if (copy && typeof copy === 'object' && Object.hasOwn(copy, 'steps')) {
    counts.steps = (counts.steps ?? 0) + 1;
    delete copy.steps;
  }
  return copy ?? null;
}
