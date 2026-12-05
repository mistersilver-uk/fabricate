/**
 * The marks the Crafting Action editor draws beside a field, one `{ code, reason?, field? }` each,
 * where `code` is the readiness code Validation reports for it and `field` names the field a mark
 * is drawn under when it belongs to no single row. Nothing here re-judges: `counterRuleFault` and
 * `analyzeIterativeExpression` do, so a mark and the readiness issue cannot disagree on what
 * parses. `iterativeFaultCopy.js` `faultSentence(fault, text)` words every mark, and
 * `expressionFaults` takes any `ITERATIVE_EXPRESSION_PROFILES` profile, `start` included, so recipe
 * authoring reuses both unchanged.
 */
import { analyzeIterativeExpression } from '../../../../../systems/iterative/expression.js';
import {
  analyzedEffect,
  effectAnalysis,
} from '../../../../../systems/iterative/expressionReadiness.js';
import { unknownMaterialOption } from '../../../../../systems/iterative/materialBasis.js';
import { namesCheckFact } from '../../../../../systems/iterative/stepTerms.js';
import {
  counterRuleFault,
  RULE_COMBINES,
} from '../../../../../systems/normalize/iterativeCounterRule.js';
import {
  ACTION_CHECKS,
  ACTION_MATERIAL_LIMIT,
  iterativeEntryFault,
} from '../../../../../systems/normalize/iterativeLibrary.js';
import { entryFaults } from '../../../../../systems/normalize/iterativeRecord.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';

const WARNING_CODES = new Set([
  'iterativeCheckFactWithoutCheck',
  'iterativeCircumstanceRuleWhileOff',
]);

/** Whether `fault` is a warning rather than a blocking mark. */
export const isWarningFault = (fault) =>
  WARNING_CODES.has(fault?.code) || fault?.severity === 'warning';

/** Whether `fault` belongs under an amount field rather than under its row. */
export const isAmountFault = (fault) =>
  fault?.code === 'iterativeInvalidExpression' ||
  fault?.code === 'iterativeExplodeUnbounded' ||
  fault?.reason === 'expression';

const idsRead = ({ roots }) => [...roots.counter, ...roots.min, ...roots.max, ...roots.target];

/** An amount's `@circumstance` marks; a context with no `circumstanceIds` judges none. */
function circumstanceReadFaults({ roots }, { circumstanceIds, circumstancesOn }) {
  const read = arrayOrEmpty(roots?.circumstance);
  if (!circumstanceIds || read.length === 0) return [];
  return [
    ...(read.some((id) => !circumstanceIds.has(id))
      ? [{ code: 'iterativeUnknownCircumstance', reason: 'expression' }]
      : []),
    ...(circumstancesOn
      ? []
      : [{ code: 'iterativeCircumstanceRuleWhileOff', reason: 'expression' }]),
  ];
}

function analysisFaults(analysis, context) {
  return [
    ...(analysis.ok ? [] : [{ code: 'iterativeInvalidExpression', reason: analysis.reason }]),
    ...(analysis.explodeUnbounded ? [{ code: 'iterativeExplodeUnbounded' }] : []),
    ...(idsRead(analysis).some((id) => !context.counterIds.has(id))
      ? [{ code: 'iterativeUnknownCounter', reason: 'expression' }]
      : []),
    ...circumstanceReadFaults(analysis, context),
  ];
}

/**
 * The marks one amount or formula earns under an `ITERATIVE_EXPRESSION_PROFILES` profile (`cost`, `effect`, `start`): its
 * parse reason, an explosion that cannot stop, and a counter it reads that `counterIds` does not hold.
 * @param {string} text The expression as typed.
 * @param {string} profile A key of `ITERATIVE_EXPRESSION_PROFILES`.
 * @param {{ counterIds: Set<string> }} context The counters the expression may read.
 */
export function expressionFaults(text, profile, context) {
  return analysisFaults(analyzeIterativeExpression(text, profile), context);
}

/** Each entry's `'id'`-aware entry fault, aligned to `entries`; `null` for one that parses. */
export function listEntryFaults(kind, entries) {
  const list = arrayOrEmpty(entries);
  return entryFaults(list, (entry) => iterativeEntryFault(kind, entry)).map(({ fault }) => fault);
}

const entryMark = (fault) => (fault ? [{ code: 'iterativeInvalidEntry', reason: fault }] : []);
const unknownCounter = (id, counterIds) =>
  typeof id === 'string' && !counterIds.has(id) ? [{ code: 'iterativeUnknownCounter' }] : [];

/** The marks on one cost: its entry fault, a counter the library lacks, and its amount. */
export function costFaults(cost, entryFault, context) {
  const parses = iterativeEntryFault('cost', cost) === null;
  return [
    ...entryMark(entryFault),
    ...unknownCounter(cost?.counterId, context.counterIds),
    ...(parses ? expressionFaults(cost.amount, 'cost', context) : []),
  ];
}

/**
 * The marks on one effect: its entry fault, a target the library lacks, its rules, an outcome the
 * routed check lacks, its amount, and a check fact read where `action` rolls no check.
 * @param {object} effect The effect as drafted.
 * @param {object} action The action holding it, for its `check`.
 * @param {string|null} entryFault Its `'id'`-aware entry fault.
 * @param {{ counterIds: Set<string>, actionIds: Set<string>, libraryOutcomeIds: Set<string> }} context
 */
export function effectFaults(effect, action, entryFault, context) {
  const parses = iterativeEntryFault('effect', effect) === null;
  const analysis = parses && analyzedEffect(effect) ? effectAnalysis(effect) : null;
  const readsCheck = parses && (namesCheckFact(effect.when) || analysis?.roots.check);
  return [
    ...entryMark(entryFault),
    ...unknownCounter(effect?.target?.counterId, context.counterIds),
    ...arrayOrEmpty(effect?.when?.rules).flatMap((rule) => {
      const fault = ruleFault(rule, context);
      return fault ? [{ ...fault, field: 'rule' }] : [];
    }),
    ...(arrayOrEmpty(effect?.when?.checkOutcomeIds).some((id) => !context.libraryOutcomeIds.has(id))
      ? [{ code: 'iterativeUnknownCheckOutcome' }]
      : []),
    ...(analysis ? analysisFaults(analysis, context) : []),
    ...(action?.check === 'none' && readsCheck ? [{ code: 'iterativeCheckFactWithoutCheck' }] : []),
  ];
}

/**
 * The marks on one every-session effect: a counter the library lacks, its amount under the
 * `everySession` profile, and each Only when rule. A rule's mark carries `field: 'rule'`.
 * @param {object} entry The effect as stored.
 * @param {{ counterIds: Set<string>, actionIds: Set<string>, statusIds: Set<string> }} context
 */
export function everySessionFaults(entry, context) {
  return [
    ...unknownCounter(entry?.target?.counterId, context.counterIds),
    ...expressionFaults(entry?.amount, 'everySession', context),
    ...arrayOrEmpty(entry?.when?.rules).flatMap((rule) => {
      const fault = ruleFault(rule, context);
      return fault ? [{ ...fault, field: 'rule' }] : [];
    }),
  ];
}

/** A circumstance rule's mark: a circumstance the list lacks, else a warning while they are off. */
function circumstanceRuleFault(rule, { circumstanceIds, circumstancesOn }) {
  if (!circumstanceIds) return null;
  if (rule.circumstanceIds.some((id) => !circumstanceIds.has(id))) {
    return { code: 'iterativeUnknownCircumstance' };
  }
  return circumstancesOn ? null : { code: 'iterativeCircumstanceRuleWhileOff' };
}

/**
 * The mark on one rule: unreadable, naming a counter, or naming an action, status or circumstance
 * the lists lack, or reading circumstances while they are off. A context with no `statusIds` or
 * `circumstanceIds` does not judge that source's rules.
 */
export function ruleFault(rule, context) {
  const { counterIds, actionIds, statusIds } = context;
  const fault = counterRuleFault(rule);
  if (fault) return { code: 'iterativeInvalidRule', reason: fault };
  if (rule.source === 'circumstance') return circumstanceRuleFault(rule, context);
  if (rule.source === 'counter' && !counterIds.has(rule.counterId)) {
    return { code: 'iterativeUnknownCounter' };
  }
  if (rule.source === 'previousAction' && rule.actionIds.some((id) => !actionIds.has(id))) {
    return { code: 'iterativeUnknownAction' };
  }
  const unknownStatus =
    rule.source === 'status' && statusIds && rule.statusIds.some((id) => !statusIds.has(id));
  return unknownStatus ? { code: 'iterativeUnknownStatus' } : null;
}

const parses = (kind, entry) => iterativeEntryFault(kind, entry) === null;
const isCurrency = (option) => option?.match?.type === 'currency';

/** The marks on one option of material `n`: a subject still to choose, or one `basis` lacks. */
function optionMarks(option, fault, basis, material) {
  if (fault === 'componentId' || fault === 'unit') {
    return [{ code: 'iterativeInvalidEntry', reason: fault, material }];
  }
  if (fault) return entryMark(fault);
  if (!unknownMaterialOption(option, basis)) return [];
  const { type, componentId, unit } = option.match;
  return [{ code: 'iterativeUnknownMaterial', reason: type, material, name: componentId ?? unit }];
}

/**
 * The marks under each material, aligned to `materials`, judged as readiness judges them against
 * `basis` (`worldMaterialBasisOf`): its entry fault, `'limit'` past `ACTION_MATERIAL_LIMIT`, an
 * option to name, a component or unit the basis lacks, and currency while it is off, a warning
 * unless every option that parses is currency.
 */
export function materialFaults(materials, basis) {
  const list = arrayOrEmpty(materials);
  const own = listEntryFaults('material', list).map(
    (fault, at) => fault ?? (at < ACTION_MATERIAL_LIMIT ? null : 'limit')
  );
  return list.map((material, index) => {
    if (own[index]) return entryMark(own[index]);
    const options = material.options;
    const optionFaults = listEntryFaults('materialOption', options);
    const marks = options.flatMap((option, at) =>
      optionMarks(option, optionFaults[at], basis, index + 1)
    );
    const parsed = options.filter((option) => parses('materialOption', option));
    if (!basis.currencyEnabled && parsed.some(isCurrency)) {
      const severity = parsed.every(isCurrency) ? 'critical' : 'warning';
      marks.push({ code: 'iterativeMaterialCurrencyOff', material: index + 1, severity });
    }
    return marks;
  });
}

/**
 * The marks that belong to no single row: a `check` or `availability.combine` outside its enum, and
 * a list that is not an array. Each carries the `field` it is drawn under.
 */
export function actionLevelFaults(action) {
  const marks = [];
  if (!ACTION_CHECKS.includes(action?.check)) marks.push({ field: 'check', reason: 'check' });
  if (!RULE_COMBINES.includes(action?.availability?.combine)) {
    marks.push({ field: 'availability', reason: 'combine' });
  }
  const lists = [
    ['availability', action?.availability?.rules],
    ['costs', action?.costs],
    ['effects', action?.effects],
  ];
  for (const [field, list] of lists)
    if (!Array.isArray(list)) marks.push({ field, reason: 'list' });
  const { materials } = action ?? {};
  if (materials !== undefined && !Array.isArray(materials)) {
    marks.push({ field: 'materials', reason: 'list' });
  }
  return marks.map((mark) => ({ code: 'iterativeInvalidEntry', ...mark }));
}
