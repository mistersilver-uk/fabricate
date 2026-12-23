import {
  GROUP_AWARD_STRATEGIES,
  GROUP_CHOOSERS,
  countProblem,
  groupClaimedIds,
  isAllOfAlternative,
  isChoiceGroup,
  knownSetting,
  ladderProblems,
} from '../utils/choiceGroupShape.js';
import {
  QUANTITY_FORMULA_PROBLEMS,
  normalizeQuantityFormula,
  quantityFormulaProblem,
} from '../utils/rollFormulaRollability.js';

import { normalizeDisclosure } from './disclosure.js';
import { isNull, omitReconstructibleDefaults } from './reconstructibleDefaults.js';

/** What a result awards; an absent `kind` is `component`. */
export const RESULT_KINDS = Object.freeze(['component', 'currency', 'knowledge']);

export {
  GROUP_AWARD_STRATEGIES,
  GROUP_CHOOSERS,
  isAllOfAlternative,
  isChoiceGroup,
} from '../utils/choiceGroupShape.js';
export {
  normalizeQuantityFormula,
  quantityFormulaErrors,
} from '../utils/rollFormulaRollability.js';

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
  disclosure: isNull,
};

/** A stored property macro uuid: a string trimmed, blank as `null`; any other falsy value is
 *  `null`, and a truthy non-string is kept so `validate` still refuses it (`data-models` Result). */
export function normalizePropertyMacroUuid(value) {
  return typeof value === 'string' ? value.trim() || null : value || null;
}

const textOrNull = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** Stable `code`s on the issues `Result.validate` returns; an alternative's issue keeps its own
 *  code and adds its 1-based `params.alternative`, and an All-of row's its 1-based `params.row`. */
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
  ALL_OF_AT_ROOT: 'RESULT_ALL_OF_AT_ROOT',
  ALL_OF_TOO_FEW: 'RESULT_ALL_OF_TOO_FEW',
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
  [CODES.ALL_OF_AT_ROOT]: () => 'An all-of alternative belongs inside a choice group',
  [CODES.ALL_OF_TOO_FEW]: () => 'An all-of alternative needs two or more rows',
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

/** One coded issue; an alternative's message leads with its 1-based position, and a row's too. */
export function resultIssue(code, params = {}) {
  const at = (alternative) =>
    `Alternative ${alternative}${params.row ? `, row ${params.row}` : ''}: `;
  const lead = params.alternative ? at(params.alternative) : '';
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

const NESTED = Object.freeze({ code: CODES.ALTERNATIVE_NESTED, params: {} });

/** An All-of Alternative's own issues: two or more rows, each a plain result valid in its own right. */
function allOfIssues(allOf, Roll) {
  const issues = allOf.length < 2 ? [{ code: CODES.ALL_OF_TOO_FEW, params: {} }] : [];
  for (const [index, row] of allOf.entries()) {
    const own = row.alternatives || row.allOf ? [NESTED] : row.validate({ Roll }).issues;
    issues.push(
      ...own.map((inner) => ({ code: inner.code, params: { ...inner.params, row: index + 1 } }))
    );
  }
  return issues;
}

/** A member's own issues: a nested group refused, an All-of's rows, else its own as a result. */
function memberOwnIssues(member, Roll) {
  if (member.alternatives) return [NESTED];
  return member.allOf ? allOfIssues(member.allOf, Roll) : member.validate({ Roll }).issues;
}

/** Two or more members, distinct with their All-of rows, each valid in its own right. */
function memberIssues(members, Roll) {
  const issues = members.length < 2 ? [resultIssue(CODES.GROUP_TOO_FEW)] : [];
  const ids = groupClaimedIds(members);
  if (new Set(ids).size !== ids.length) issues.push(resultIssue(CODES.GROUP_DUPLICATE_IDS));
  for (const [index, member] of members.entries()) {
    const alternative = index + 1;
    const own = memberOwnIssues(member, Roll);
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

/** A choice-group member as stored: a one-row All-of Alternative is its row, which takes the
 *  All-of's range, and a range is kept only under a roll. */
function memberData(entry, rolled) {
  const lone = isAllOfAlternative(entry) && entry.allOf.length === 1;
  const data = lone ? { ...entry.allOf[0], selectionRange: entry.selectionRange } : entry;
  return rolled ? data : { ...data, selectionRange: null };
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
    const member = (entry) => new Result(memberData(entry, rolled));
    this.alternatives = group ? data.alternatives.map(member) : null;
    this.awardCount = upTo ? (data.awardCount ?? null) : null;
    this.awardCountFormula = upTo ? normalizeQuantityFormula(data.awardCountFormula) : null;
    this.selectionFormula = rolled ? normalizeQuantityFormula(data.selectionFormula) : null;
    this.withReplacement = rolled && upTo && data.withReplacement === true ? true : null;

    this.selectionRange = rangeOrNull(data.selectionRange);

    // Present makes this an All-of Alternative, valid only as a group member; its rows are
    // plain results and never ranged.
    this.allOf = isAllOfAlternative(data)
      ? data.allOf.map((row) => new Result({ ...row, selectionRange: null }))
      : null;

    // Only a component leaf holds one: a group or All-of carrier's members hold their own.
    const leaf = this.kind === 'component' && !group && !this.allOf;
    this.disclosure = leaf ? normalizeDisclosure(data.disclosure, { hideable: true }) : null;
  }

  /** `Roll` is INJECTED: with none, nothing is reported about `quantityFormula`, because a missing
   *  dice engine can decide no formula and no actor-free reading can decide a path-bearing one. */
  validate({ Roll } = {}) {
    if (this.allOf) return fromIssues([resultIssue(CODES.ALL_OF_AT_ROOT)]);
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
    if (this.allOf) {
      const allOf = this.allOf.map((row) => row.toJSON());
      return omitReconstructibleDefaults(
        { id: this.id, allOf, selectionRange: this.selectionRange },
        RESULT_OMITTED_WHEN_DEFAULT
      );
    }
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
        disclosure: this.disclosure && { ...this.disclosure },
      },
      RESULT_OMITTED_WHEN_DEFAULT
    );
  }

  static fromJSON(data) {
    return new Result(data);
  }
}
