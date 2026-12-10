/**
 * The library change behind the component editor's Starting counters card, for
 * `adminIterativeLibrarySection.js` to commit: a component's whole rule list replaced, its entry
 * dropped when the list empties. A changed rule outside the shape's enums, or with a cap off
 * `per: 'unit'`, or a `floorAtZero` that is not `true`, is refused, and so is a `componentRules` held as authored that is not an array.
 */
import { START_RULE_OPS, START_RULE_PERS } from '../../../systems/normalize/iterativeStartRules.js';
import { trimString } from '../../../utils/scalars.js';

import { listOf } from './adminStoreInternals.js';

const writableCap = (rule) =>
  rule.cap === undefined || (rule.per === 'unit' && Number.isFinite(rule.cap) && rule.cap > 0);

const writableFloor = (rule) => rule.floorAtZero === undefined || rule.floorAtZero === true;

const writableRule = (rule) =>
  START_RULE_OPS.includes(rule?.op) &&
  START_RULE_PERS.includes(rule?.per) &&
  typeof rule?.amount === 'string' &&
  writableCap(rule) &&
  writableFloor(rule);

/**
 * The rules of `next` that differ from the held list's rule of the same id; an untouched rule kept
 * as authored passes through unjudged.
 */
function changedRules(held, next) {
  const before = new Map(
    (Array.isArray(held) ? held : []).map((rule) => [rule?.id, JSON.stringify(rule)])
  );
  return next.filter((rule) => before.get(rule?.id) !== JSON.stringify(rule));
}

/** `list` with entry `index` replaced by `entry`, appended when `index` is -1, or dropped for none. */
function withEntry(list, index, entry) {
  if (!entry) return list.filter((_, at) => at !== index);
  if (index === -1) return [...list, entry];
  return list.map((held, at) => (at === index ? entry : held));
}

/** The library with component `componentId`'s rules set to `rules`, or `null` to refuse. */
export function withComponentRules(library, componentId, rules) {
  const list = listOf(library, 'componentRules');
  const id = trimString(componentId);
  if (!list || !id || !Array.isArray(rules)) return null;
  const index = list.findIndex((entry) => entry?.componentId === id);
  if (!changedRules(list[index]?.rules, rules).every(writableRule)) return null;
  const entry = rules.length > 0 ? { componentId: id, rules } : null;
  return { library: { ...library, componentRules: withEntry(list, index, entry) }, value: true };
}

/** The Starting counters writer over the section's `commit`. */
export const componentRulesWriters = (commit) => ({
  setComponentRules: (componentId, rules) =>
    commit((library) => withComponentRules(library, componentId, rules)),
});
