/**
 * `validateChoiceGroup`, the companion member that checks a result-side Choice Group in the
 * published mapped shape against the predicates `Result.validate` refuses a save on. A Foundry-free
 * leaf beside `companionContract.js`, which declares its row and tokens; its key table and answer
 * live here. It writes nothing, reads no actor and is not GM-gated.
 */

import {
  countProblem,
  GROUP_AWARD_STRATEGIES,
  GROUP_CHOOSERS,
  knownSetting,
  ladderProblems,
  rangeProblems,
} from '../utils/choiceGroupShape.js';
import {
  normalizeQuantityFormula,
  quantityFormulaProblem,
} from '../utils/rollFormulaRollability.js';
import { isPlainObject } from '../utils/scalars.js';

import { COMPANION_OUTCOMES } from './companionContract.js';

/** `validateChoiceGroup`'s table; no key interpolates anything. */
export const CHOICE_GROUP_VALIDATION_MESSAGE_KEYS = Object.freeze({
  [COMPANION_OUTCOMES.validated]: 'FABRICATE.ChoiceGroup.Validation.Validated',
  [COMPANION_OUTCOMES.invalidGroup]: 'FABRICATE.ChoiceGroup.Validation.InvalidGroup',
  [COMPANION_OUTCOMES.notReady]: 'FABRICATE.ChoiceGroup.Validation.NotReady',
});

/** The one side this member validates; an absent `side` reads as it. */
const RESULT_SIDE = 'result';

/** One frozen problem; `memberIndex` is `null` for a group-level code. */
const problem = (code, memberIndex = null) => Object.freeze({ code, memberIndex });

/** Build the answer: `success` is `true` for `validated` alone, and a refusal holds no problems. */
export function choiceGroupValidationResult(outcome, problems = []) {
  const validated = outcome === COMPANION_OUTCOMES.validated;
  return Object.freeze({
    success: validated,
    problems: Object.freeze(validated ? [...problems] : []),
    outcome,
    message:
      CHOICE_GROUP_VALIDATION_MESSAGE_KEYS[outcome] ??
      CHOICE_GROUP_VALIDATION_MESSAGE_KEYS[COMPANION_OUTCOMES.invalidGroup],
  });
}

/** The request's group when it is the mapped result-side shape, else `null`. */
function requestedGroup(request) {
  if (!isPlainObject(request)) return null;
  const { group, side = RESULT_SIDE } = request;
  if (side !== RESULT_SIDE || !isPlainObject(group) || !Array.isArray(group.members)) return null;
  return group.members.every(isPlainObject) ? group : null;
}

/** Group-level codes: an unknown setting, an up-to group's count, a rolled group's `unranged`. */
function groupProblems(group) {
  const codes = [];
  if (!knownSetting(group.chooser, GROUP_CHOOSERS)) codes.push('unknownChooser');
  if (!knownSetting(group.awardStrategy, GROUP_AWARD_STRATEGIES)) {
    codes.push('unknownAwardStrategy');
  }
  const count = group.awardStrategy === 'upTo' ? countProblem(group) : null;
  if (count) codes.push(count);
  if (group.chooser === 'rolled' && ladderProblems(group.members).includes('unranged')) {
    codes.push('unranged');
  }
  return codes.map((code) => problem(code));
}

/** Member-level codes in member order: a rolled group's range code, then the amount's. */
function memberProblems(members, rolled, Roll) {
  const ranges = rolled ? rangeProblems(members) : [];
  return members.flatMap((member, index) => {
    const amount = quantityFormulaProblem(normalizeQuantityFormula(member.quantityFormula), Roll);
    return [ranges[index]?.code, amount].filter(Boolean).map((code) => problem(code, index));
  });
}

/**
 * Validate `{ group, side }`. Answers `invalidGroup` for a request, group or member that is not a
 * plain object, `members` that is not an array, or a `side` other than `'result'`; otherwise
 * `validated` with every problem found. `Roll` is injected; with none, amounts are not checked.
 */
export function validateChoiceGroup(request, Roll) {
  try {
    const group = requestedGroup(request);
    if (!group) return choiceGroupValidationResult(COMPANION_OUTCOMES.invalidGroup);
    return choiceGroupValidationResult(COMPANION_OUTCOMES.validated, [
      ...groupProblems(group),
      ...memberProblems(group.members, group.chooser === 'rolled', Roll),
    ]);
  } catch (error) {
    console.error('Fabricate | Could not read the choice group to validate', error);
    return choiceGroupValidationResult(COMPANION_OUTCOMES.invalidGroup);
  }
}
