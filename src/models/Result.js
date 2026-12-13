import {
  GROUP_AWARD_STRATEGIES,
  GROUP_CHOOSERS,
  countProblem,
  isChoiceGroup,
  knownSetting,
  ladderProblems,
} from '../utils/choiceGroupShape.js';
import {
  QUANTITY_FORMULA_PROBLEMS,
  quantityFormulaProblem,
} from '../utils/rollFormulaRollability.js';

import { isNull, omitReconstructibleDefaults } from './reconstructibleDefaults.js';

/** What a result awards; an absent `kind` is `component`. */
export const RESULT_KINDS = Object.freeze(['component', 'currency', 'knowledge']);

export {
  GROUP_AWARD_STRATEGIES,
  GROUP_CHOOSERS,
  isChoiceGroup,
} from '../utils/choiceGroupShape.js';
export { quantityFormulaErrors } from '../utils/rollFormulaRollability.js';

/** Fields the constructor rebuilds exactly from absence. */
export const RESULT_OMITTED_WHEN_DEFAULT = {
  kind: (value) => value === 'component',
  unit: isNull,
  recipeId: isNull,
  label: isNull,
  reason: isNull,
  quantityFormula: isNull,
  alternatives: isNull,
  chooser: (value) => value === null || value === GROUP_CHOOSERS[0],
  awardStrategy: (value) => value === null || value === GROUP_AWARD_STRATEGIES[0],
  awardCount: isNull,
  awardCountFormula: isNull,
  withReplacement: isNull,
  selectionFormula: isNull,
  selectionRange: isNull,
};

/** The persisted form of an amount formula: a trimmed non-empty string, or `null` for absent. */
export function normalizeQuantityFormula(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text.length > 0 ? text : null;
}

/** A stored property macro uuid: a string trimmed, blank as `null`; any other falsy value is
 *  `null`, and a truthy non-string is kept so `validate` still refuses it (`data-models` Result). */
export function normalizePropertyMacroUuid(value) {
  return typeof value === 'string' ? value.trim() || null : value || null;
}

const textOrNull = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** Stable `code`s on the issues `Result.validate` returns; an alternative's issue keeps its own
 *  code and adds its 1-based `params.alternative`. */
export const RESULT_ISSUE_CODES = Object.freeze({
  KIND_UNKNOWN: 'RESULT_KIND_UNKNOWN',
  COMPONENT_MISSING: 'RESULT_COMPONENT_MISSING',
  CURRENCY_UNIT_MISSING: 'RESULT_CURRENCY_UNIT_MISSING',
  KNOWLEDGE_RECIPE_MISSING: 'RESULT_KNOWLEDGE_RECIPE_MISSING',
  KNOWLEDGE_AMOUNT_ROLLED: 'RESULT_KNOWLEDGE_AMOUNT_ROLLED',
  LABEL_NOT_CURRENCY: 'RESULT_LABEL_NOT_CURRENCY',
  MACRO_NOT_COMPONENT: 'RESULT_MACRO_NOT_COMPONENT',
  QUANTITY_NOT_POSITIVE: 'RESULT_QUANTITY_NOT_POSITIVE',
  FORMULA_UNROLLABLE: 'RESULT_FORMULA_UNROLLABLE',
  FORMULA_NEVER_POSITIVE: 'RESULT_FORMULA_NEVER_POSITIVE',
  MACRO_UUID_INVALID: 'RESULT_MACRO_UUID_INVALID',
  GROUP_TOO_FEW: 'RESULT_GROUP_TOO_FEW',
  GROUP_DUPLICATE_IDS: 'RESULT_GROUP_DUPLICATE_IDS',
  ALTERNATIVE_NESTED: 'RESULT_ALTERNATIVE_NESTED',
  CHOOSER_UNKNOWN: 'RESULT_CHOOSER_UNKNOWN',
  AWARD_STRATEGY_UNKNOWN: 'RESULT_AWARD_STRATEGY_UNKNOWN',
  COUNT_NOT_WHOLE: 'RESULT_COUNT_NOT_WHOLE',
  COUNT_AMBIGUOUS: 'RESULT_COUNT_AMBIGUOUS',
  SELECTION_FORMULA_MISSING: 'RESULT_SELECTION_FORMULA_MISSING',
  LADDER_UNRANGED: 'RESULT_LADDER_UNRANGED',
  LADDER_FRACTION: 'RESULT_LADDER_FRACTION',
  LADDER_INVERTED: 'RESULT_LADDER_INVERTED',
  LADDER_OVERLAP: 'RESULT_LADDER_OVERLAP',
});

const CODES = RESULT_ISSUE_CODES;

/** The field a formula issue names, as its message's lead. */
const FORMULA_FIELDS = Object.freeze({
  quantity: 'Result',
  awardCount: 'Award count',
  selection: 'Selection',
});

const FORMULA_CODES = Object.freeze({
  unrollable: CODES.FORMULA_UNROLLABLE,
  neverPositive: CODES.FORMULA_NEVER_POSITIVE,
});

const formulaMessage = (problem) => (p) =>
  `${FORMULA_FIELDS[p.field]} ${QUANTITY_FORMULA_PROBLEMS[problem]}`;

/** The English rendering of each code; the one place its wording lives. */
const MESSAGES = Object.freeze({
  [CODES.KIND_UNKNOWN]: (p) => `Result kind "${p.kind}" is not recognised`,
  [CODES.COMPONENT_MISSING]: () => 'Result must have componentId or itemUuid',
  [CODES.CURRENCY_UNIT_MISSING]: () => 'Currency result must name a unit',
  [CODES.KNOWLEDGE_RECIPE_MISSING]: () => 'Knowledge result must name a recipe',
  [CODES.KNOWLEDGE_AMOUNT_ROLLED]: () => 'Knowledge result cannot roll an amount',
  [CODES.LABEL_NOT_CURRENCY]: () => 'Only a currency result carries a label or reason',
  [CODES.MACRO_NOT_COMPONENT]: () => 'Only a component result runs a property macro',
  [CODES.QUANTITY_NOT_POSITIVE]: () => 'Result quantity must be a positive number',
  [CODES.FORMULA_UNROLLABLE]: formulaMessage('unrollable'),
  [CODES.FORMULA_NEVER_POSITIVE]: formulaMessage('neverPositive'),
  [CODES.MACRO_UUID_INVALID]: () => 'Property macro UUID must be a string or null',
  [CODES.GROUP_TOO_FEW]: () => 'A choice group needs two or more alternatives',
  [CODES.GROUP_DUPLICATE_IDS]: () => 'Choice group alternatives need distinct ids',
  [CODES.ALTERNATIVE_NESTED]: () => 'cannot be a choice group',
  [CODES.CHOOSER_UNKNOWN]: (p) => `Chooser "${p.chooser}" is not recognised`,
  [CODES.AWARD_STRATEGY_UNKNOWN]: (p) => `Award strategy "${p.awardStrategy}" is not recognised`,
  [CODES.COUNT_NOT_WHOLE]: () => 'The award count must be a positive whole number',
  [CODES.COUNT_AMBIGUOUS]: () => 'Up to N needs exactly one of a count or a count formula',
  [CODES.SELECTION_FORMULA_MISSING]: () => 'A rolled choice group needs a selection formula',
  [CODES.LADDER_UNRANGED]: () =>
    'Every alternative of a rolled choice group needs a selecting range',
  [CODES.LADDER_FRACTION]: () => 'A selecting range must run between whole numbers',
  [CODES.LADDER_INVERTED]: () => 'A selecting range cannot start above its end',
  [CODES.LADDER_OVERLAP]: () => 'Selecting ranges cannot overlap',
});

/** One coded issue; an alternative's message leads with its 1-based position. */
export function resultIssue(code, params = {}) {
  const lead = params.alternative ? `Alternative ${params.alternative}: ` : '';
  return { code, params, message: lead + MESSAGES[code](params) };
}

/** An amount expression's floor problem as an issue naming `field`. */
function formulaIssues(formula, Roll, field) {
  const problem = quantityFormulaProblem(formula, Roll);
  return problem ? [resultIssue(FORMULA_CODES[problem], { field })] : [];
}

/** The kind-specific half of `Result.validate`. */
function kindIssues(result) {
  const { kind } = result;
  if (!RESULT_KINDS.includes(kind)) return [resultIssue(CODES.KIND_UNKNOWN, { kind })];
  const codes = [];
  if (kind === 'component' && !result.itemUuid && !result.componentId) {
    codes.push(CODES.COMPONENT_MISSING);
  }
  if (kind === 'currency' && !result.unit) codes.push(CODES.CURRENCY_UNIT_MISSING);
  if (kind === 'knowledge' && !result.recipeId) codes.push(CODES.KNOWLEDGE_RECIPE_MISSING);
  if (kind === 'knowledge' && result.quantityFormula) codes.push(CODES.KNOWLEDGE_AMOUNT_ROLLED);
  if (kind !== 'currency' && (result.label || result.reason)) codes.push(CODES.LABEL_NOT_CURRENCY);
  if (kind !== 'component' && result.propertyMacroUuid) codes.push(CODES.MACRO_NOT_COMPONENT);
  return codes.map((code) => resultIssue(code));
}

const LADDER_CODES = Object.freeze({
  unranged: CODES.LADDER_UNRANGED,
  fraction: CODES.LADDER_FRACTION,
  inverted: CODES.LADDER_INVERTED,
  overlap: CODES.LADDER_OVERLAP,
});

/** A rolled group's ladder: every member ranged in whole numbers, `from <= to`, none overlapping. */
function ladderIssues(members) {
  const problems = ladderProblems(members);
  return (problems.includes('unranged') ? ['unranged'] : problems).map((problem) =>
    resultIssue(LADDER_CODES[problem])
  );
}

/** Two or more distinct, un-nested members, each valid as a result in its own right. */
function memberIssues(members, Roll) {
  const issues = members.length < 2 ? [resultIssue(CODES.GROUP_TOO_FEW)] : [];
  if (new Set(members.map((member) => member.id)).size !== members.length) {
    issues.push(resultIssue(CODES.GROUP_DUPLICATE_IDS));
  }
  for (const [index, member] of members.entries()) {
    const alternative = index + 1;
    const own = member.alternatives
      ? [{ code: CODES.ALTERNATIVE_NESTED, params: {} }]
      : member.validate({ Roll }).issues;
    issues.push(...own.map((inner) => resultIssue(inner.code, { ...inner.params, alternative })));
  }
  return issues;
}

/** `upTo` takes exactly one of a positive whole count and a count formula. */
function countIssues(group, Roll) {
  const problem = countProblem(group);
  if (problem === 'notWhole') return [resultIssue(CODES.COUNT_NOT_WHOLE)];
  if (problem) return [resultIssue(CODES.COUNT_AMBIGUOUS)];
  return formulaIssues(group.awardCountFormula, Roll, 'awardCount');
}

/** A rolled group needs its selection formula and a ladder of ranges. */
function rolledIssues(group, Roll) {
  const issues = group.selectionFormula
    ? formulaIssues(group.selectionFormula, Roll, 'selection')
    : [resultIssue(CODES.SELECTION_FORMULA_MISSING)];
  return [...issues, ...ladderIssues(group.alternatives)];
}

/** The choice-group half of `Result.validate`: members, settings and the ladder. */
function groupIssues(group, Roll) {
  const issues = memberIssues(group.alternatives, Roll);
  if (!knownSetting(group.chooser, GROUP_CHOOSERS)) {
    issues.push(resultIssue(CODES.CHOOSER_UNKNOWN, { chooser: group.chooser }));
  }
  if (!knownSetting(group.awardStrategy, GROUP_AWARD_STRATEGIES)) {
    issues.push(resultIssue(CODES.AWARD_STRATEGY_UNKNOWN, { awardStrategy: group.awardStrategy }));
  }
  if (group.awardStrategy === 'upTo') issues.push(...countIssues(group, Roll));
  if (group.chooser === 'rolled') issues.push(...rolledIssues(group, Roll));
  return issues;
}

/** Result-shaped validity from coded issues; `errors` renders them. */
function fromIssues(issues) {
  return { valid: issues.length === 0, errors: issues.map((each) => each.message), issues };
}

/** A selecting range as authored, or `null`; its bounds are checked by `ladderIssues`. */
function rangeOrNull(range) {
  return range && typeof range === 'object' ? { from: range.from, to: range.to } : null;
}

/** One thing a recipe produces: a component, an amount of a currency, or a recipe's knowledge. */
export class Result {
  constructor(data = {}) {
    this.id = data.id || foundry.utils.randomID();

    // An unrecognised kind is kept verbatim so validation can report it as a misconfiguration.
    this.kind = data.kind ?? 'component';

    this.componentId = data.componentId || data.systemItemId || null;

    this.unit = textOrNull(data.unit);

    this.recipeId = textOrNull(data.recipeId);

    this.label = textOrNull(data.label);

    this.reason = textOrNull(data.reason);

    this.itemUuid = data.itemUuid || null;

    this.quantity = this.kind === 'knowledge' ? 1 : data.quantity || 1;

    // Presence is the mode: a non-empty formula ROLLS the amount and `quantity` becomes the authored
    // amount it falls back to. `''` and whitespace ARE absence, so the two on-disk states are one.
    this.quantityFormula = normalizeQuantityFormula(data.quantityFormula);

    this.propertyMacroUuid = normalizePropertyMacroUuid(data.propertyMacroUuid);

    // Present makes this result a choice group; each setting is kept only in the cell that reads
    // it, so a group unwrapped or switched to another cell drops it (Result requirement 11).
    const group = isChoiceGroup(data);
    this.chooser = group ? (data.chooser ?? GROUP_CHOOSERS[0]) : null;
    this.awardStrategy = group ? (data.awardStrategy ?? GROUP_AWARD_STRATEGIES[0]) : null;
    const upTo = this.awardStrategy === 'upTo';
    const rolled = this.chooser === 'rolled';
    // A member's range is read only under a roll, so a draft's hidden ranges are not saved.
    const member = (entry) => new Result(rolled ? entry : { ...entry, selectionRange: null });
    this.alternatives = group ? data.alternatives.map(member) : null;
    this.awardCount = upTo ? (data.awardCount ?? null) : null;
    this.awardCountFormula = upTo ? normalizeQuantityFormula(data.awardCountFormula) : null;
    this.selectionFormula = rolled ? normalizeQuantityFormula(data.selectionFormula) : null;
    this.withReplacement = rolled && upTo && data.withReplacement === true ? true : null;

    this.selectionRange = rangeOrNull(data.selectionRange);
  }

  /** `Roll` is INJECTED: with none, nothing is reported about `quantityFormula`, because a missing
   *  dice engine can decide no formula and no actor-free reading can decide a path-bearing one. */
  validate({ Roll } = {}) {
    // A carrier's own kind, subject and amount are not read while it is a group.
    if (this.alternatives) return fromIssues(groupIssues(this, Roll));
    const issues = kindIssues(this);

    if (typeof this.quantity !== 'number' || this.quantity <= 0) {
      issues.push(resultIssue(CODES.QUANTITY_NOT_POSITIVE));
    }

    issues.push(...formulaIssues(this.quantityFormula, Roll, 'quantity'));

    if (this.propertyMacroUuid !== null && typeof this.propertyMacroUuid !== 'string') {
      issues.push(resultIssue(CODES.MACRO_UUID_INVALID));
    }

    return fromIssues(issues);
  }

  /** The authored amount: a rolled result states its expression, never a number. */
  getDescription() {
    return `${this.quantityFormula ?? this.quantity}x item`;
  }

  toJSON() {
    return omitReconstructibleDefaults(
      {
        id: this.id,
        kind: this.kind,
        componentId: this.componentId,
        systemItemId: this.componentId,
        unit: this.unit,
        recipeId: this.recipeId,
        label: this.label,
        reason: this.reason,
        itemUuid: this.itemUuid,
        quantity: this.quantity,
        quantityFormula: this.quantityFormula,
        propertyMacroUuid: this.propertyMacroUuid,
        alternatives: this.alternatives?.map((member) => member.toJSON()) ?? null,
        chooser: this.chooser,
        awardStrategy: this.awardStrategy,
        awardCount: this.awardCount,
        awardCountFormula: this.awardCountFormula,
        withReplacement: this.withReplacement,
        selectionFormula: this.selectionFormula,
        selectionRange: this.selectionRange,
      },
      RESULT_OMITTED_WHEN_DEFAULT
    );
  }

  static fromJSON(data) {
    return new Result(data);
  }
}
