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

import { COMPANION_OUTCOMES } from './companionContract.js';

/** `validateChoiceGroup`'s table; no key interpolates anything. */
export const CHOICE_GROUP_VALIDATION_MESSAGE_KEYS = Object.freeze({
  [COMPANION_OUTCOMES.validated]: 'FABRICATE.ChoiceGroup.Validation.Validated',
  [COMPANION_OUTCOMES.invalidGroup]: 'FABRICATE.ChoiceGroup.Validation.InvalidGroup',
  [COMPANION_OUTCOMES.sideUnsupported]: 'FABRICATE.ChoiceGroup.Validation.SideUnsupported',
  [COMPANION_OUTCOMES.notReady]: 'FABRICATE.ChoiceGroup.Validation.NotReady',
});

/** The one side this member validates, and the declared side it does not serve. */
const RESULT_SIDE = 'result';
const INGREDIENT_SIDE = 'ingredient';

/** The stable codes for `countProblem`'s answers and for each formula's rollability problem. */
const COUNT_CODES = Object.freeze({
  missing: 'countMissing',
  both: 'countAmbiguous',
  notWhole: 'countNotWhole',
});
const formulaCodes = (prefix) =>
  Object.freeze({ unrollable: `${prefix}Unrollable`, neverPositive: `${prefix}NeverPositive` });
const AMOUNT_CODES = formulaCodes('amount');
const SELECTION_CODES = formulaCodes('selection');
const COUNT_FORMULA_CODES = formulaCodes('countFormula');

/** One frozen problem; `memberIndex` is 0-based, and `null` for a group-level code. */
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

/** A plain object: its prototype is `Object.prototype` or `null`. */
const isPlainRecord = (value) => {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/** A dense array of plain objects; a hole reads as `undefined` through the spread. */
const isMemberList = (members) => Array.isArray(members) && [...members].every(isPlainRecord);

/** The refusal a request earns before any problem is read, else `null`. */
function refusalOf(request) {
  if (!isPlainRecord(request)) return COMPANION_OUTCOMES.invalidGroup;
  const { group, side } = request;
  if (side === INGREDIENT_SIDE) return COMPANION_OUTCOMES.sideUnsupported;
  if (side !== undefined && side !== RESULT_SIDE) return COMPANION_OUTCOMES.invalidGroup;
  return isPlainRecord(group) && isMemberList(group.members)
    ? null
    : COMPANION_OUTCOMES.invalidGroup;
}

/** A formula's code from `codes`, else `null`; with no `Roll` nothing is reported. */
const formulaCode = (formula, Roll, codes) =>
  codes[quantityFormulaProblem(normalizeQuantityFormula(formula), Roll)] ?? null;

/** An up-to group's count code: `countProblem`'s, else the count formula's rollability. */
const countCode = (group, Roll) => {
  const count = countProblem(group);
  return count
    ? COUNT_CODES[count]
    : formulaCode(group.awardCountFormula, Roll, COUNT_FORMULA_CODES);
};

/** A rolled group's selection codes: the formula missing or not rolling, then `unranged`. */
const rolledCodes = (group, Roll) => [
  normalizeQuantityFormula(group.selectionFormula) === null
    ? 'selectionMissing'
    : formulaCode(group.selectionFormula, Roll, SELECTION_CODES),
  ladderProblems(group.members).includes('unranged') ? 'unranged' : null,
];

/** Group-level codes, in the order the save reads them. */
function groupProblems(group, Roll) {
  return [
    group.members.length < 2 ? 'tooFew' : null,
    knownSetting(group.chooser, GROUP_CHOOSERS) ? null : 'unknownChooser',
    knownSetting(group.awardStrategy, GROUP_AWARD_STRATEGIES) ? null : 'unknownAwardStrategy',
    group.awardStrategy === 'upTo' ? countCode(group, Roll) : null,
    ...(group.chooser === 'rolled' ? rolledCodes(group, Roll) : []),
  ]
    .filter(Boolean)
    .map((code) => problem(code));
}

/** Member-level codes in member order: a rolled group's range code, then the amount's. */
function memberProblems(members, rolled, Roll) {
  const ranges = rolled ? rangeProblems(members) : [];
  return members.flatMap((member, index) => {
    const amount = formulaCode(member.quantityFormula, Roll, AMOUNT_CODES);
    return [ranges[index]?.code, amount].filter(Boolean).map((code) => problem(code, index));
  });
}

/**
 * Validate `{ group, side }`. Answers `sideUnsupported` for the ingredient side, `invalidGroup`
 * for any other malformed request, and otherwise `validated` with every problem found. `Roll` is
 * injected; with none, no formula is checked. The catch is the last resort for a hostile read.
 */
export function validateChoiceGroup(request, Roll) {
  try {
    const refusal = refusalOf(request);
    if (refusal) return choiceGroupValidationResult(refusal);
    const { group } = request;
    return choiceGroupValidationResult(COMPANION_OUTCOMES.validated, [
      ...groupProblems(group, Roll),
      ...memberProblems(group.members, group.chooser === 'rolled', Roll),
    ]);
  } catch (error) {
    console.error('Fabricate | Could not read the choice group to validate', error);
    return choiceGroupValidationResult(COMPANION_OUTCOMES.invalidGroup);
  }
}
