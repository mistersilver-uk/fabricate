/**
 * Readiness of Starting Counter Rules (`resolution-modes` § Iterative Validation): a library row
 * for each component whose rules cannot be read, and, on each recipe a component option of which
 * uses rules, their faults, the counters they name, and the amounts of those on a counter the
 * recipe tracks, judged as its start formulas are. A rule naming a counter the library lacks
 * contributes nothing at runtime, so it raises its code as a warning and blocks no start.
 */
import { arrayOrEmpty, isPlainObject } from '../../utils/scalars.js';
import { startRuleFault } from '../normalize/iterativeStartRules.js';

import { bareEntries, recipeExpressionCodes, unknownEntries } from './expressionReadiness.js';
import { recipeComponentOptions } from './iterativeTerms.js';

/** Headless English per code; the manager localizes by `code`. */
export const START_RULE_READINESS_MESSAGES = Object.freeze({
  iterativeInvalidStartRule: 'A starting-counter rule can’t be read.',
});

/** Whether a rule list is not a list, or holds a rule that does not parse. */
const rulesUnreadable = (rules) =>
  !Array.isArray(rules) || rules.some((rule) => startRuleFault(rule) !== null);

/**
 * `{ record, code, entityKind }` for each `componentRules` entry whose rules cannot be read, labelled
 * by the component's name in `namesOf()` (a `Map` by id, read only when a row needs it) and else
 * by its id.
 */
export function startRuleLibraryRows(library, namesOf = () => new Map()) {
  const unreadable = arrayOrEmpty(library?.componentRules).filter(
    (entry) => isPlainObject(entry) && rulesUnreadable(entry.rules)
  );
  const names = unreadable.length > 0 ? namesOf() : new Map();
  return unreadable.map((entry) => ({
    record: { id: entry.componentId, label: names.get(entry.componentId) },
    code: 'iterativeInvalidStartRule',
    entityKind: 'componentRule',
  }));
}

/** The rule list each component option of `recipe` uses: its own override, else its component's. */
function rulesInUse(recipe, library) {
  const byComponent = new Map(
    arrayOrEmpty(library?.componentRules).map((entry) => [entry?.componentId, entry?.rules])
  );
  return recipeComponentOptions(recipe)
    .map(({ componentId, override }) => override ?? byComponent.get(componentId))
    .filter((rules) => rules !== undefined);
}

/**
 * The entries `recipe` raises for the rules its options use: `iterativeInvalidStartRule`, a counter
 * the library lacks, and the start-profile codes of each amount on a counter the recipe tracks.
 */
export function startRuleEntries(recipe, context) {
  const lists = rulesInUse(recipe, context.library);
  const rules = lists
    .filter(Array.isArray)
    .flat()
    .filter((rule) => startRuleFault(rule) === null);
  const instances = arrayOrEmpty(recipe?.iterative?.counters);
  const tracked = new Set(instances.map((instance) => instance?.counterId));
  return [
    ...bareEntries(lists.some(rulesUnreadable) ? ['iterativeInvalidStartRule'] : []),
    ...unknownEntries(
      'iterativeUnknownCounter',
      'counterId',
      rules.map((rule) => rule.counterId),
      context.libraryCounterIds
    ).map((entry) => ({ ...entry, severity: 'warning' })),
    ...recipeExpressionCodes({
      library: context.library,
      instances,
      actions: [],
      formulas: rules.filter((rule) => tracked.has(rule.counterId)).map((rule) => rule.amount),
      recipeValueIds: context.recipeValueIds,
    }),
  ];
}
