/**
 * Where a Workpiece Status is used, for its usage line and its delete confirmation, as pure
 * functions over the iterative library.
 */
import { analyzeIterativeExpression } from '../../../../../systems/iterative/expression.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';

import {
  adjustmentUses,
  anyRule,
  everySessionUses,
  stepRuleLists,
  usesOf,
} from './iterativeLibraryModel.js';

/** Whether `text`, read under `profile`, names `@status.<id>`; a build that holds the root back reads none. */
function readsStatus(text, profile, id) {
  const { roots } = analyzeIterativeExpression(text, profile);
  return Array.isArray(roots.status) && roots.status.includes(id);
}

const effectTargets = (effect, id) => effect?.target?.statusId === id;

/** How `action` uses status `id`: `'effect'` for an effect that applies or removes it or an amount that reads it, `'rule'`, else `null`. */
function statusUseKind(action, id) {
  const effects = arrayOrEmpty(action?.effects);
  const reads =
    effects.some((entry) => effectTargets(entry, id) || readsStatus(entry?.amount, 'effect', id)) ||
    arrayOrEmpty(action?.costs).some((entry) => readsStatus(entry?.amount, 'cost', id));
  if (reads) return 'effect';
  const ruleLists = [action?.availability?.rules, ...effects.map((entry) => entry?.when?.rules)];
  return ruleLists.some((rules) => anyRule(rules, 'status', id)) ? 'rule' : null;
}

/** The number of actions that apply or remove status `id`, for the row's usage line. */
export const statusAppliedCount = (library, id) =>
  arrayOrEmpty(library?.actions).filter((action) =>
    arrayOrEmpty(action?.effects).some((effect) => effectTargets(effect, id))
  ).length;

/**
 * Where status `id` is used: the Crafting Actions that apply or remove it, are gated by it or read
 * it, the recipe steps whose rules name it, and as `others` the Action Adjustments and every-session
 * effects whose rules or amounts name it.
 * @returns {{ actions: object[], steps: object[], others: {kind: string, id: string, label: string}[] }}
 */
export function statusUses(library, recipes, id) {
  const ruleNames = (entry) => anyRule(entry.when?.rules, 'status', id);
  return {
    ...usesOf({
      actions: library?.actions,
      recipes,
      useKind: statusUseKind,
      stepNames: (step) => stepRuleLists(step).some((rules) => anyRule(rules, 'status', id)),
      id,
    }),
    others: [
      ...adjustmentUses(
        library,
        (entry) =>
          ruleNames(entry) ||
          readsStatus(entry.amount, entry.target === 'cost' ? 'cost' : 'actionAdjustment', id)
      ),
      ...everySessionUses(
        library,
        (entry) => ruleNames(entry) || readsStatus(entry.amount, 'everySession', id)
      ),
    ],
  };
}
