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

/**
 * One level in order: each system's own order kept, the smallest label where they leave a choice.
 * A key is taken once it heads every system's queue holding it, or, where two systems' orders
 * contradict each other and no key does, the smallest head is.
 */
function mergeLevel(systems, keys, labels) {
  const byLabel = (a, b) => labels.get(a).localeCompare(labels.get(b));
  const smallest = (list) => list.reduce((a, b) => (byLabel(b, a) < 0 ? b : a));
  const queues = systems.map((placed) => {
    const held = keys.filter((key) => placed.has(key));
    return held.toSorted((a, b) => placed.get(a).rank - placed.get(b).rank || byLabel(a, b));
  });
  // How many queues hold each key behind another; taking a queue's head frees the next.
  const behind = new Map(keys.map((key) => [key, 0]));
  for (const key of queues.flatMap((queue) => queue.slice(1))) behind.set(key, behind.get(key) + 1);
  const at = queues.map(() => 0);
  const merged = [];
  const done = new Set();
  while (merged.length < keys.length) {
    const heads = queues.flatMap((queue, index) => queue.slice(at[index], at[index] + 1));
    const free = heads.filter((key) => behind.get(key) === 0);
    const next = smallest(free.length > 0 ? free : heads);
    done.add(next);
    merged.push(next);
    for (const [index, queue] of queues.entries()) {
      while (done.has(queue[at[index]])) {
        at[index] += 1;
        const head = queue[at[index]];
        if (head !== undefined) behind.set(head, behind.get(head) - 1);
      }
    }
  }
  return merged;
}

/**
 * The filter's entries `{id, name, level, parentName}`: every category a summary is filed under
 * and every parent of one, children under their parent, `general` last.
 */
export function playerCategoryOptions(summaries) {
  const labels = new Map();
  const systems = placementsBySystem(Array.isArray(summaries) ? summaries : [], labels);
  const parents = agreedParents(systems);
  const levels = new Map();
  for (const [key, parentKey] of parents) {
    if (key !== GENERAL) levels.set(parentKey, [...(levels.get(parentKey) ?? []), key]);
  }
  const level = (parentKey) => mergeLevel(systems, levels.get(parentKey) ?? [], labels);
  const entry = (key, parentKey = '') => ({
    id: key,
    name: labels.get(key),
    level: parentKey ? 1 : 0,
    parentName: parentKey ? labels.get(parentKey) : '',
  });
  const options = level('').flatMap((key) => [
    entry(key),
    ...level(key).map((child) => entry(child, key)),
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
