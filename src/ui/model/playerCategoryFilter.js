/**
 * The player crafting browser's category filter over listing summaries that span systems, each
 * carrying `category`, `categoryLabel`, `categoryParent` and `categoryRank`. Keys are folded names.
 */
import { GENERAL_RECIPE_CATEGORY as GENERAL } from '../../utils/recipeCategories.js';
import { normalizeTag } from '../../utils/scalars.js';

const rankOf = (value) => (Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER);

/** Per system, every key it files or names as a parent, with its parent key and rank there. */
function placementsBySystem(summaries, labels) {
  const systems = new Map();
  for (const summary of summaries) {
    const key = normalizeTag(summary?.category);
    if (!key) continue;
    const parentKey = key === GENERAL ? '' : normalizeTag(summary.categoryParent);
    const rank = rankOf(summary.categoryRank);
    if (!labels.has(key)) labels.set(key, String(summary.categoryLabel || summary.category));
    const placed = systems.get(summary.systemId) ?? new Map();
    systems.set(summary.systemId, placed);
    placed.set(key, { parentKey, rank, own: true });
    if (!parentKey || placed.get(parentKey)?.own) continue;
    // A parent filing no recipe here stands just before its first child.
    const before = Math.min(placed.get(parentKey)?.rank ?? rank, rank - 0.5);
    placed.set(parentKey, { parentKey: '', rank: before, own: false });
    if (!labels.has(parentKey)) labels.set(parentKey, String(summary.categoryParent));
  }
  return [...systems.values()];
}

/** A key's parent: the one every system placing it agrees on, else the top level. */
function agreedParents(systems) {
  const seen = new Map();
  for (const placed of systems) {
    for (const [key, { parentKey }] of placed) {
      seen.set(key, seen.has(key) && seen.get(key) !== parentKey ? '' : parentKey);
    }
  }
  return seen;
}

/** One level in order: each system's own order kept, ties between systems broken by label. */
function mergeLevel(systems, keys, labels) {
  const byLabel = (a, b) => labels.get(a).localeCompare(labels.get(b));
  const queues = systems.map((placed) =>
    [...placed]
      .filter(([key]) => keys.has(key))
      .toSorted(([a, at], [b, bt]) => at.rank - bt.rank || byLabel(a, b))
      .map(([key]) => key)
  );
  const merged = [];
  const done = new Set();
  for (;;) {
    for (const queue of queues) while (done.has(queue[0])) queue.shift();
    const heads = queues.filter((queue) => queue.length > 0).map((queue) => queue[0]);
    if (heads.length === 0) return merged;
    const next = heads.reduce((a, b) => (byLabel(b, a) < 0 ? b : a));
    done.add(next);
    merged.push(next);
  }
}

/**
 * The filter's entries `{id, name, level, parentName}`: every category a summary is filed under
 * and every parent of one, children under their parent, `general` last.
 */
export function playerCategoryOptions(summaries) {
  const labels = new Map();
  const systems = placementsBySystem(Array.isArray(summaries) ? summaries : [], labels);
  const parents = agreedParents(systems);
  const level = (parentKey) =>
    new Set(
      [...parents].filter(([key, at]) => at === parentKey && key !== GENERAL).map(([k]) => k)
    );
  const entry = (key, parentKey = '') => ({
    id: key,
    name: labels.get(key),
    level: parentKey ? 1 : 0,
    parentName: parentKey ? labels.get(parentKey) : '',
  });
  const options = mergeLevel(systems, level(''), labels).flatMap((key) => [
    entry(key),
    ...mergeLevel(systems, level(key), labels).map((child) => entry(child, key)),
  ]);
  return parents.has(GENERAL) ? [...options, entry(GENERAL)] : options;
}

/** The offered key a stored filter names, or `null`: a filter no longer offered reads as none. */
export function offeredCategory(options, filter) {
  const key = normalizeTag(filter);
  return key && options.some((option) => option.id === key) ? key : null;
}

/** Whether a summary is filed under the category `key` or under a child of it. */
export function matchesCategory(summary, key) {
  return normalizeTag(summary?.category) === key || normalizeTag(summary?.categoryParent) === key;
}
