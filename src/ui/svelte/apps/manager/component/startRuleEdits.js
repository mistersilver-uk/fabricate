/**
 * Starting Counter Rule edits shared by the component editor's card and a recipe ingredient's
 * override: a new rule, a patch that keeps `cap` only under `per: 'unit'`, a removal, the one-line
 * summary, where a system's recipes name a component, and what a recipe's ingredient rows read.
 */
import { recipeComponentOptions } from '../../../../../systems/iterative/iterativeTerms.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';
import { interpolate } from '../checks/checksCopy.js';
import { deriveIterativeId } from '../iterative/iterativeLibraryModel.js';

const idsOf = (rules) => rules.map((rule) => rule?.id).filter(Boolean);

/** `rules` with a rule adding 1 per unit to the first counter, or `null` with no counter. */
export function addedStartRule(rules, counters) {
  const list = arrayOrEmpty(rules);
  const counterId = arrayOrEmpty(counters)[0]?.id;
  if (!counterId) return null;
  const id = deriveIterativeId('', 'startRule', idsOf(list));
  return [...list, { id, counterId, op: 'add', amount: '1', per: 'unit' }];
}

/** The cap "Up to" starts at: the amount when it is a positive number, else 1. */
export function capSeed(rule) {
  const amount = Number(rule?.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : 1;
}

/** Rule `id` with `patch` applied; a `cap` of `null`, or any cap under `once`, is dropped. */
export function patchedStartRule(rules, id, patch) {
  return arrayOrEmpty(rules).map((rule) => {
    if (rule?.id !== id) return rule;
    const next = { ...rule, ...patch };
    if (next.per === 'once' || next.cap == null) delete next.cap;
    return next;
  });
}

export const withoutStartRule = (rules, id) =>
  arrayOrEmpty(rules).filter((rule) => rule?.id !== id);

/** One rule as "Heat +2 each", "Quality −1" or "Heat +2 each, up to 6". */
export function startRuleClause(rule, counters, text) {
  const counter = counters.find((entry) => entry.id === rule.counterId)?.label || rule.counterId;
  const sign = rule.op === 'subtract' ? '−' : '+';
  const params = { counter, amount: `${sign}${rule.amount}`, cap: rule.cap };
  const [key, fallback] =
    rule.per === 'once'
      ? ['FABRICATE.Admin.Manager.Component.StartRules.ClauseOnce', '{counter} {amount}']
      : rule.cap
        ? [
            'FABRICATE.Admin.Manager.Component.StartRules.ClauseEachCapped',
            '{counter} {amount} each, up to {cap}',
          ]
        : ['FABRICATE.Admin.Manager.Component.StartRules.ClauseEach', '{counter} {amount} each'];
  return interpolate(text(key, fallback), params);
}

/** The rules as one line, clauses joined by " · ", or "No change" for none. */
export function startRulesSummary(rules, counters, text) {
  const list = arrayOrEmpty(rules);
  if (list.length === 0) {
    return text('FABRICATE.Admin.Manager.Component.StartRules.NoChange', 'No change');
  }
  return list.map((rule) => startRuleClause(rule, arrayOrEmpty(counters), text)).join(' · ');
}

/**
 * Where `recipes` name component `componentId` as a component option: how many recipes, how many
 * options, and how many of those use the component's rules or hold their own override.
 */
export function startRuleUses(recipes, componentId) {
  const counts = { recipes: 0, options: 0, componentRules: 0, overrides: 0 };
  for (const recipe of arrayOrEmpty(recipes)) {
    const named = recipeComponentOptions(recipe).filter(
      (entry) => entry.componentId === componentId
    );
    if (named.length === 0) continue;
    counts.recipes += 1;
    counts.options += named.length;
    counts.overrides += named.filter((entry) => entry.override !== null).length;
  }
  counts.componentRules = counts.options - counts.overrides;
  return counts;
}

/** `{ id, label }` per entry, an unlabelled one named by its id. */
export const labelled = (list) =>
  arrayOrEmpty(list).map(({ id, label }) => ({ id, label: label || id }));

/**
 * What a recipe's ingredient rows read to draw their Starting counters, or `null` outside an
 * iterative system: the library's counters, component rules and recipe values, the counters the
 * recipe tracks, the system's component ids, and the route's component opener.
 */
export function ingredientStartRulesContext(iterative, recipe, componentOptions) {
  if (!iterative) return null;
  return {
    counters: labelled(iterative.counters),
    componentRules: arrayOrEmpty(iterative.library?.componentRules),
    recipeValues: labelled(iterative.recipeValues),
    tracked: new Set(arrayOrEmpty(recipe?.iterative?.counters).map((entry) => entry?.counterId)),
    componentIds: new Set(arrayOrEmpty(componentOptions).map((entry) => entry?.id)),
    openComponent: iterative.openComponent ?? null,
  };
}
