/**
 * Where a Circumstance is named, for its delete confirmation, as a pure function over the iterative
 * library and the system's recipes: the start, the circumstances it follows, the step lists and the
 * rules that name it.
 */
import { arrayOrEmpty, isPlainObject, trimString } from '../../../../../utils/scalars.js';

import {
  actionRuleLists,
  adjustmentUses,
  everySessionUses,
  stepRuleLists,
  usesOf,
} from './iterativeLibraryModel.js';

const ruleNames = (rule, id) =>
  isPlainObject(rule) &&
  rule.source === 'circumstance' &&
  arrayOrEmpty(rule.circumstanceIds).includes(id);

const rulesName = (rules, id) => arrayOrEmpty(rules).some((rule) => ruleNames(rule, id));

const stepNames = (step, id) =>
  arrayOrEmpty(step.view.iterative?.circumstances?.circumstanceIds).includes(id) ||
  stepRuleLists(step).some((rules) => rulesName(rules, id));

/**
 * Where circumstance `id` is named: the actions whose rules read it, the steps whose list or rules
 * name it, and as `others` the start (`kind: 'circumstanceStart'`), each circumstance it follows
 * (`kind: 'circumstanceFollow'`), and the Action Adjustments and every-session effects whose rules
 * name it.
 * @returns {{ actions: object[], steps: object[], others: {kind: string, id: string, label: string}[] }}
 */
export function circumstanceUses(library, recipes, id) {
  const block = library?.circumstances;
  const list = arrayOrEmpty(block?.list).filter(isPlainObject);
  const named = (entry) => rulesName(entry.when?.rules, id);
  return {
    ...usesOf({
      actions: library?.actions,
      recipes,
      useKind: (action) =>
        actionRuleLists(action).some((rules) => rulesName(rules, id)) ? 'rule' : null,
      stepNames,
      id,
    }),
    others: [
      ...(block?.startId === id ? [{ kind: 'circumstanceStart', id, label: '' }] : []),
      ...list
        .filter((entry) => entry.id !== id && entry.next?.circumstanceId === id)
        .map((entry) => ({
          kind: 'circumstanceFollow',
          id: entry.id,
          label: trimString(entry.label) || entry.id,
        })),
      ...adjustmentUses(library, named),
      ...everySessionUses(library, named),
    ],
  };
}
