/**
 * Simple gathering's optional pass/fail check: its roll against the task's target, and the outcome
 * a roll gives. The outcome reads `success` alone, never `outcome`, forced outcomes included. A
 * pass awards the success set; a failure carries the Failure set, which the failure-result policy
 * decides on.
 */
import { buildInteractiveRollOptions } from '../ui/svelte/apps/crafting/rollPrompt.js';

import { authoredOfferOptions } from './checkAdvantage.js';
import { runFormulaPassFail } from './checkRoll.js';
import {
  activeCheckEvaluation,
  actorRollData,
  attributeTargetBasis,
  checkTargetRefusal,
} from './checkTarget.js';
import { checkRequestOptions } from './countCheckRoll.js';
import { gatheringCheckTarget, gatheringTaskOverrides } from './gatheringCheckTarget.js';
import { failureSets, successSets } from './gatheringEngineInternals.js';

/** Rolls `check` through the shared pass/fail runner; a target refusal answers before any roll. */
export async function rollSimpleCheck({
  check,
  rollFormula,
  actor,
  task,
  interactive,
  craftingModifier,
}) {
  const target = gatheringCheckTarget(check, task, actor);
  if (!target.ok) return checkTargetRefusal(target.reason, 'Gathering', target);
  const evaluation = activeCheckEvaluation(check);
  return runFormulaPassFail({
    formula: rollFormula,
    dc: target.target,
    targetTerms: target.terms,
    thresholdMode: check?.thresholdMode,
    triggers: check?.checkBreakage?.triggers,
    actor,
    label: 'Gathering',
    craftingModifier,
    evaluation,
    rollOptions: {
      ...buildInteractiveRollOptions({
        interactive,
        actor,
        name: task?.name,
        activity: 'Gathering',
        img: task?.img,
        dc: target.target,
        targetBasis: attributeTargetBasis(check, {
          override: gatheringTaskOverrides(check, task).adjustmentOverride,
          label: '',
          readRollData: () => actorRollData(actor),
        }),
        evaluation,
      }),
      ...authoredOfferOptions(check),
      ...checkRequestOptions(interactive),
    },
  });
}

/** The terminal outcome of a rolled Simple check, from its `success` alone. A failure with no roll
 * evidence (the roll threw) carries nothing under any policy, as Routed's null outcome does. */
export function simpleCheckOutcome(task, rolled) {
  const success = rolled?.success === true;
  const unrolled = !success && (rolled?.value ?? null) === null;
  const checkResult = {
    value: rolled?.value ?? null,
    success,
    data: rolled?.data ?? {},
    // Only engine-evaluated checks may honour `data.breakTools` and `checkBreakage`.
    engineEvaluated: true,
  };
  return success
    ? { status: 'succeeded', resultGroups: successSets(task), checkResult }
    : { status: 'failed', resultGroups: unrolled ? [] : failureSets(task), checkResult };
}
