/**
 * Where a Workpiece Status is used, for its usage line and its delete confirmation, as pure
 * functions over the iterative library.
 */
import { statusReads } from '../../../../../systems/iterative/workpieceStatusPhase.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';

import {
  actionRuleLists,
  adjustmentUses,
  anyRule,
  everySessionUses,
  stepRuleLists,
  usesOf,
} from './iterativeLibraryModel.js';

/** Whether `text`, read under `profile`, names `@status.<id>`; a build that holds the root back reads none. */
const readsStatus = (text, profile, id) => statusReads(text, profile).includes(id);

const effectTargets = (effect, id) => effect?.target?.statusId === id;

/** How `action` uses status `id`: `'effect'` for an effect that applies or removes it or an amount that reads it, `'cost'` for a cost that reads it, `'rule'`, else `null`. */
function statusUseKind(action, id) {
  const effects = arrayOrEmpty(action?.effects);
  if (
    effects.some((entry) => effectTargets(entry, id) || readsStatus(entry?.amount, 'effect', id))
  ) {
    return 'effect';
  }
  if (arrayOrEmpty(action?.costs).some((entry) => readsStatus(entry?.amount, 'cost', id))) {
    return 'cost';
  }
  return actionRuleLists(action).some((rules) => anyRule(rules, 'status', id)) ? 'rule' : null;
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

/** Whether `entry`'s While rules say Status `id` is active, which is what ties an Action Adjustment to it. */
const appliesWhileActive = (entry, id) =>
  arrayOrEmpty(entry?.when?.rules).some(
    (rule) =>
      rule?.source === 'status' && rule.op !== 'notIn' && arrayOrEmpty(rule.statusIds).includes(id)
  );

/**
 * The Action Adjustments split by the Status they belong to: `byStatus` maps a Status id to the
 * adjustments whose While rules say it is active, each in library order and under the FIRST such
 * status in the Statuses' order, so none is drawn twice; `rest` holds every other adjustment.
 * @returns {{ byStatus: Map<string, object[]>, rest: object[] }}
 */
export function adjustmentsByStatus(statuses, adjustments) {
  const byStatus = new Map(arrayOrEmpty(statuses).map((status) => [status.id, []]));
  const rest = [];
  for (const entry of arrayOrEmpty(adjustments)) {
    const owner = arrayOrEmpty(statuses).find((status) => appliesWhileActive(entry, status.id));
    if (owner) byStatus.get(owner.id).push(entry);
    else rest.push(entry);
  }
  return { byStatus, rest };
}
