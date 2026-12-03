/**
 * Where a Circumstance is named, for its delete confirmation, as a pure function over the iterative
 * library and the system's recipes: the start, the circumstances it follows, the step lists, the
 * rules that name it and the expressions that read `@circumstance.<id>`.
 */
import { analyzeIterativeExpression } from '../../../../../systems/iterative/expression.js';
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

/** Whether `text`, read under `profile`, names `@circumstance.<id>`. */
const readsCircumstance = (text, profile, id) =>
  analyzeIterativeExpression(text, profile).roots.circumstance.includes(id);

/** An effect's amount is a status duration for a status target, else an effect amount. */
const effectProfile = (effect) => (effect?.target?.kind === 'status' ? 'duration' : 'effect');

/** How `action` names circumstance `id`: `'costEffect'`, `'cost'`, `'effect'` or `'rule'`, else `null`. */
function useKind(action, id) {
  const cost = arrayOrEmpty(action?.costs).some((entry) =>
    readsCircumstance(entry?.amount, 'cost', id)
  );
  const effect = arrayOrEmpty(action?.effects).some((entry) =>
    readsCircumstance(entry?.amount, effectProfile(entry), id)
  );
  if (cost && effect) return 'costEffect';
  if (cost || effect) return cost ? 'cost' : 'effect';
  return actionRuleLists(action).some((rules) => rulesName(rules, id)) ? 'rule' : null;
}

const stepNames = (step, id) =>
  arrayOrEmpty(step.view.iterative?.circumstances?.circumstanceIds).includes(id) ||
  stepRuleLists(step).some((rules) => rulesName(rules, id));

const adjustmentProfile = (entry) => (entry.target === 'cost' ? 'cost' : 'actionAdjustment');

/** The block's own uses: the start, each circumstance it follows, the roll and each follower's roll. */
function blockUses(block, id) {
  const list = arrayOrEmpty(block?.list).filter(isPlainObject);
  const named = (entry) => trimString(entry.label) || entry.id;
  const others = list.filter((entry) => entry.id !== id && isPlainObject(entry.next));
  return [
    ...(block?.startId === id ? [{ kind: 'circumstanceStart', id, label: '' }] : []),
    ...others
      .filter((entry) => entry.next.circumstanceId === id)
      .map((entry) => ({ kind: 'circumstanceFollow', id: entry.id, label: named(entry) })),
    ...(readsCircumstance(block?.roll, 'circumstanceRoll', id)
      ? [{ kind: 'circumstanceRoll', id: '', label: '' }]
      : []),
    ...others
      .filter((entry) => entry.next.always === false)
      .filter((entry) => readsCircumstance(entry.next.roll, 'circumstanceRoll', id))
      .map((entry) => ({ kind: 'circumstanceFollowRoll', id: entry.id, label: named(entry) })),
  ];
}

/**
 * Where circumstance `id` is named: the actions whose costs, effects or rules read it, the steps
 * whose list or rules name it, and as `others` the block's uses (`kind` `circumstanceStart`,
 * `circumstanceFollow`, `circumstanceRoll`, `circumstanceFollowRoll`) and the Action Adjustments
 * and every-session effects whose rules or amounts name it.
 * @returns {{ actions: object[], steps: object[], others: {kind: string, id: string, label: string}[] }}
 */
export function circumstanceUses(library, recipes, id) {
  const named = (entry) => rulesName(entry.when?.rules, id);
  return {
    ...usesOf({ actions: library?.actions, recipes, useKind, stepNames, id }),
    others: [
      ...blockUses(library?.circumstances, id),
      ...adjustmentUses(
        library,
        (entry) => named(entry) || readsCircumstance(entry.amount, adjustmentProfile(entry), id)
      ),
      ...everySessionUses(
        library,
        (entry) => named(entry) || readsCircumstance(entry.amount, 'everySession', id)
      ),
    ],
  };
}
