/**
 * The library change behind the component editor's Starting counters card, for
 * `adminIterativeLibrarySection.js` to commit: a component's whole rule list replaced, its entry
 * dropped when the list empties. A rule outside the shape's enums, or a cap off `per: 'unit'`, is
 * refused, and so is a `componentRules` held as authored that is not an array.
 */
import { START_RULE_OPS, START_RULE_PERS } from '../../../systems/normalize/iterativeStartRules.js';
import { trimString } from '../../../utils/scalars.js';

import { listOf } from './adminStoreInternals.js';

const writableCap = (rule) =>
  rule.cap === undefined || (rule.per === 'unit' && Number.isFinite(rule.cap) && rule.cap > 0);

const writableRule = (rule) =>
  START_RULE_OPS.includes(rule?.op) &&
  START_RULE_PERS.includes(rule?.per) &&
  typeof rule?.amount === 'string' &&
  writableCap(rule);

/** The library with component `componentId`'s rules set to `rules`, or `null` to refuse. */
export function withComponentRules(library, componentId, rules) {
  const list = listOf(library, 'componentRules');
  const id = trimString(componentId);
  if (!list || !id || !Array.isArray(rules) || !rules.every(writableRule)) return null;
  const index = list.findIndex((entry) => entry?.componentId === id);
  const entry = { componentId: id, rules };
  const next =
    rules.length === 0
      ? list.filter((_, at) => at !== index)
      : index === -1
        ? [...list, entry]
        : list.map((held, at) => (at === index ? entry : held));
  return { library: { ...library, componentRules: next }, value: true };
}

/** The Starting counters writer over the section's `commit`. */
export const componentRulesWriters = (commit) => ({
  setComponentRules: (componentId, rules) =>
    commit((library) => withComponentRules(library, componentId, rules)),
});
