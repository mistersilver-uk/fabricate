/**
 * Starting Counter Rule edits shared by the component editor's card and a recipe ingredient's
 * override: a new rule, a patch that keeps `cap` only under `per: 'unit'` and `floorAtZero` only
 * while set, a removal, the one-line
 * summary, where a system's recipes name a component, and what a recipe's ingredient rows read.
 */
import { recipeComponentOptions } from '../../../../../systems/iterative/iterativeTerms.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';
import { deriveIterativeId } from '../../../../model/iterativeLibraryNames.js';
import { interpolate } from '../checks/checksCopy.js';
import { labelled } from '../iterative/counterRuleSources.js';

const idsOf = (rules) => rules.map((rule) => rule?.id).filter(Boolean);

/**
 * `rules` with a rule adding 1 per unit, on the first counter `tracked` holds when given, else the
 * first counter; `null` with no counter.
 */
export function addedStartRule(rules, counters, tracked = null) {
  const list = arrayOrEmpty(rules);
  const library = arrayOrEmpty(counters);
  const counterId = (library.find((entry) => tracked?.has(entry.id)) ?? library[0])?.id;
  if (!counterId) return null;
  const id = deriveIterativeId('', 'startRule', idsOf(list));
  return [...list, { id, counterId, op: 'add', amount: '1', per: 'unit' }];
}

/** The cap "Up to" starts at: the amount when it is a positive number, else 1. */
export function capSeed(rule) {
  const amount = Number(rule?.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : 1;
}

/**
 * Rule `id` with `patch` applied; a `cap` of `null`, or any cap under `once`, is dropped, and so is
 * a `floorAtZero` that is not set.
 */
export function patchedStartRule(rules, id, patch) {
  return arrayOrEmpty(rules).map((rule) => {
    if (rule?.id !== id) return rule;
    const next = { ...rule, ...patch };
    if (next.per === 'once' || next.cap == null) delete next.cap;
    if (next.floorAtZero !== true) delete next.floorAtZero;
    return next;
  });
}

export const withoutStartRule = (rules, id) =>
  arrayOrEmpty(rules).filter((rule) => rule?.id !== id);

/** An amount as a clause writes it: "?" when blank, and in parentheses when it carries a sign. */
function clauseAmount(amount) {
  const written = String(amount ?? '').trim();
  if (written === '') return '?';
  return /^[+-]/u.test(written) ? `(${written})` : written;
}

/** The clause's lang key and fallback for the rule's `per` and cap. */
function clauseTemplate(rule) {
  if (rule.per === 'once') {
    return ['FABRICATE.Admin.Manager.Component.StartRules.ClauseOnce', '{counter} {amount}'];
  }
  if (rule.cap) {
    return [
      'FABRICATE.Admin.Manager.Component.StartRules.ClauseEachCapped',
      '{counter} {amount} each, up to {cap}',
    ];
  }
  return ['FABRICATE.Admin.Manager.Component.StartRules.ClauseEach', '{counter} {amount} each'];
}

/**
 * One rule as "Heat +2 each", "Quality −1", "Heat +(-1) each" or "Heat +2 each, up to 6", and
 * ", floor at 0" (", ceiling at 0" under subtract) after one that holds a negative amount at 0.
 */
export function startRuleClause(rule, counters, text) {
  const counter = counters.find((entry) => entry.id === rule.counterId)?.label || rule.counterId;
  const sign = rule.op === 'subtract' ? '−' : '+';
  const params = { counter, amount: `${sign}${clauseAmount(rule.amount)}`, cap: rule.cap };
  const [key, fallback] = clauseTemplate(rule);
  const clause = interpolate(text(key, fallback), params);
  if (rule.floorAtZero !== true) return clause;
  return rule.op === 'subtract'
    ? interpolate(
        text(
          'FABRICATE.Admin.Manager.Component.StartRules.ClauseCeilinged',
          '{clause}, ceiling at 0'
        ),
        { clause }
      )
    : interpolate(
        text('FABRICATE.Admin.Manager.Component.StartRules.ClauseFloored', '{clause}, floor at 0'),
        { clause }
      );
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

/**
 * What a recipe's ingredient rows read to draw their Starting counters, or `null` outside an
 * iterative system or over a library newer than this build: the library's counters, component
 * rules and recipe values, the counters the recipe tracks, the system's components by id, and the
 * route's component and Counters openers.
 */
export function ingredientStartRulesContext(iterative, recipe, componentOptions) {
  if (!iterative || iterative.unsupported) return null;
  const components = arrayOrEmpty(componentOptions);
  return {
    counters: labelled(iterative.counters),
    componentRules: arrayOrEmpty(iterative.library?.componentRules),
    recipeValues: labelled(iterative.recipeValues),
    tracked: new Set(arrayOrEmpty(recipe?.iterative?.counters).map((entry) => entry?.counterId)),
    componentIds: new Set(components.map((entry) => entry?.id)),
    names: new Map(components.map((entry) => [entry?.id, entry?.name || entry?.id])),
    openComponent: iterative.openComponent ?? null,
    openCounters: iterative.openCounters ?? null,
  };
}
