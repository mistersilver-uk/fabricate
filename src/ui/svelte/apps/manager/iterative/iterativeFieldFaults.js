/**
 * The marks the Crafting Action editor draws beside a field, one `{ code, reason?, field? }` each,
 * where `code` is the readiness code Validation reports for it and `field` names the field a mark
 * is drawn under when it belongs to no single row. Nothing here re-judges: C2's fault helpers and
 * C3's expression analysis do, so a mark and the readiness issue cannot disagree on what parses.
 * `faultSentence(fault, text)` is the one copy for every mark, and `expressionFaults` takes any C3
 * profile, `start` included, so recipe authoring reuses both unchanged.
 */
import { namesCheckFact } from '../../../../../systems/iterative/attemptLibrary.js';
import { counterRuleFault, entryFaults } from '../../../../../systems/iterative/counterRule.js';
import { analyzeIterativeExpression } from '../../../../../systems/iterative/expression.js';
import {
  analyzedEffect,
  effectAnalysis,
} from '../../../../../systems/iterative/expressionReadiness.js';
import { unknownMaterialOption } from '../../../../../systems/iterative/iterativeReadiness.js';
import {
  ACTION_CHECKS,
  ACTION_MATERIAL_LIMIT,
  iterativeEntryFault,
  RULE_COMBINES,
} from '../../../../../systems/normalize/iterativeLibrary.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';
import { interpolate } from '../checks/checksCopy.js';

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
 * The marks one amount or formula earns under a C3 profile (`cost`, `effect`, `start`): its parse
 * reason, an explosion that cannot stop, and a counter it reads that `counterIds` does not hold.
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
 * @param {{ counterIds: Set<string>, actionIds: Set<string>, tierIds: Set<string> }} context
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
    ...(arrayOrEmpty(effect?.when?.checkOutcomeIds).some((id) => !context.tierIds.has(id))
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
 * `basis` (`materialBasisOf`): its entry fault, `'limit'` past `ACTION_MATERIAL_LIMIT`, an option
 * to name, a component or unit the basis lacks, and currency while it is off, a warning unless
 * every option that parses is currency.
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

/** The sentence for one expression reason; every key is a literal for `lang-keys-no-orphans`. */
const REASON_SENTENCES = Object.freeze({
  invalid: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.ReasonInvalid',
      'This is not a formula the action can read. Check the brackets and operators.'
    ),
  dice: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.ReasonDice',
      'Dice cannot be rolled in this field. Use a plain number or a counter.'
    ),
  'forbidden-root': (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.ReasonForbiddenRoot',
      'This field cannot read that value. Pick one from the list under the field.'
    ),
  'unresolved-path': (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.ReasonUnresolvedPath',
      'That value cannot be looked up here.'
    ),
  'non-finite': (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.ReasonNonFinite',
      'This does not come to a finite number.'
    ),
  'explode-limit': (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.ReasonExplodeLimit',
      'This rolls more dice than one term may hold.'
    ),
  'roll-unavailable': (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.ReasonRollUnavailable',
      'The dice for this formula cannot be rolled.'
    ),
});

const CODE_SENTENCES = Object.freeze({
  iterativeUnknownDifficultyTier: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.Difficulty.FaultUnknownTier',
      'This difficulty names a tier the crafting check no longer has. Choose another.'
    ),
  iterativeDifficultyInvalidForKind: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.Difficulty.FaultInvalidForKind',
      'A multiplier must be above zero.'
    ),
  iterativeExplodeUnbounded: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultExplodeUnbounded',
      'An exploding die here can never stop. Raise its threshold.'
    ),
  iterativeUnknownCounter: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultUnknownCounter',
      'This counter is not in the counter library. Choose another counter.'
    ),
  iterativeUnknownAction: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultUnknownAction',
      'This rule names an action that is not in the action library.'
    ),
  iterativeUnknownStatus: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultUnknownStatus',
      'This status isn’t set up in Sessions. Choose another.'
    ),
  iterativeUnknownCircumstance: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultUnknownCircumstance',
      'This names a circumstance that isn’t set up in Sessions. Choose another.'
    ),
  iterativeCircumstanceRuleWhileOff: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultCircumstanceRuleWhileOff',
      'Circumstances are off, so this reads no circumstance until they are turned on.'
    ),
  iterativeStepNoCircumstance: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultStepNoCircumstance',
      'No circumstance is allowed, so players can’t work this step. Tick at least one.'
    ),
  iterativeInvalidRule: (text) =>
    text('FABRICATE.Admin.Manager.Iterative.FaultInvalidRule', 'This rule is incomplete.'),
  iterativeInvalidEntry: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry',
      'This setting cannot be read. Choose it again.'
    ),
  iterativeUnknownCheckOutcome: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultUnknownCheckOutcome',
      'This effect names an outcome the crafting check does not have.'
    ),
  iterativeCheckFactWithoutCheck: (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultCheckFactWithoutCheck',
      'This effect reads the check, but this action rolls no check. It will never apply as written.'
    ),
});

/** A material's marks, by `code:reason`; `{n}` is its place in the action's list. */
const MATERIAL_SENTENCES = Object.freeze({
  'iterativeInvalidEntry:componentId': (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultMaterialChooseComponent',
      'Material {n}: choose a component.'
    ),
  'iterativeInvalidEntry:unit': (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultMaterialChooseCurrency',
      'Material {n}: choose a currency.'
    ),
  'iterativeUnknownMaterial:component': (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultMaterialUnknownComponent',
      'Material {n}: “{name}” isn’t in the component catalogue.'
    ),
  'iterativeUnknownMaterial:currency': (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultMaterialUnknownCurrency',
      'Material {n}: “{name}” isn’t one of this system’s currencies.'
    ),
  'iterativeMaterialCurrencyOff:': (text) =>
    text(
      'FABRICATE.Admin.Manager.Iterative.FaultMaterialCurrencyOff',
      'Material {n}: currency is turned off for this system.'
    ),
});

/**
 * The one sentence a mark reads. An expression fault speaks its `reason`, a material's mark its
 * place and subject; every other code speaks for itself. Unknown faults fall back to the
 * unreadable-setting sentence.
 * @param {{ code: string, reason?: string }} fault
 * @param {(key: string, fallback: string) => string} text The shell's localizer.
 */
export function faultSentence(fault, text) {
  if (fault?.code === 'iterativeInvalidExpression') {
    return (REASON_SENTENCES[fault.reason] ?? REASON_SENTENCES.invalid)(text);
  }
  const material = MATERIAL_SENTENCES[`${fault?.code}:${fault?.reason ?? ''}`];
  if (material && fault.material !== undefined) {
    return interpolate(material(text), { n: fault.material, name: fault.name });
  }
  return (CODE_SENTENCES[fault?.code] ?? CODE_SENTENCES.iterativeInvalidEntry)(text);
}
