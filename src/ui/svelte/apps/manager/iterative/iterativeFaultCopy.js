/**
 * The words for every iterative fault and issue code, in two registers that stay distinct: the
 * field register (`faultSentence`) under an editor field, and the issue register
 * (`iterativeIssueSentence`) in Validation. Every lang key is a literal for `lang-keys-no-orphans`.
 */
import { interpolate } from '../checks/checksCopy.js';

/** Each iterative readiness code's `SystemOverview` lang key; its English equals the headless message. */
export const ITERATIVE_ISSUE_KEYS = Object.freeze({
  iterativeNoCounters: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeNoCounters',
  iterativeNoSuccessRule: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeNoSuccessRule',
  iterativeUnknownCounter: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownCounter',
  iterativeUnknownAction: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownAction',
  iterativeNoAllowedActions:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeNoAllowedActions',
  iterativeInvalidNumber: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeInvalidNumber',
  iterativeBoundsInverted: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeBoundsInverted',
  iterativeInvalidRule: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeInvalidRule',
  iterativeInvalidEntry: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeInvalidEntry',
  iterativeCheckUnavailable:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCheckUnavailable',
  iterativeActionCheckUnavailable:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeActionCheckUnavailable',
  iterativeMultiStepOff: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeMultiStepOff',
  iterativeSuccessLineOnFailureGroup:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeSuccessLineOnFailureGroup',
  iterativeFinalStepProducesNothing:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeFinalStepProducesNothing',
  iterativeUnknownCheckOutcome:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownCheckOutcome',
  iterativeVersionUnsupported:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeVersionUnsupported',
  iterativeInvalidExpression:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeInvalidExpression',
  iterativeExplodeUnbounded:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeExplodeUnbounded',
  iterativeExpressionBoundUnset:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeExpressionBoundUnset',
  iterativeCheckFactWithoutCheck:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCheckFactWithoutCheck',
  iterativeStartOutOfBounds:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeStartOutOfBounds',
  iterativeUnknownMaterial: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownMaterial',
  iterativeMaterialCurrencyOff:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeMaterialCurrencyOff',
  iterativeSessionSupplyInvalid:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeSessionSupplyInvalid',
  iterativeCheckLandingUnknown:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCheckLandingUnknown',
  iterativeUnknownDifficultyTier:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownDifficultyTier',
  iterativeDifficultyInvalidForKind:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeDifficultyInvalidForKind',
  iterativeUnknownPrerequisite:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownPrerequisite',
  iterativeInvalidAdjustment:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeInvalidAdjustment',
  iterativeAdjustmentMatchesNothing:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeAdjustmentMatchesNothing',
  iterativeInvalidRecipeValue:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeInvalidRecipeValue',
  iterativeUnknownRecipeValue:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownRecipeValue',
  iterativeStepValueUnused: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeStepValueUnused',
  iterativeInvalidStartRule:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeInvalidStartRule',
  iterativeUnknownStatus: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownStatus',
  iterativeStatusNameInvalid:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeStatusNameInvalid',
  iterativeCircumstancesInvalid:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstancesInvalid',
  iterativeCircumstancesEmpty:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstancesEmpty',
  iterativeCircumstanceStartMissing:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstanceStartMissing',
  iterativeCircumstanceUnnamed:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstanceUnnamed',
  iterativeCircumstanceNameRepeated:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstanceNameRepeated',
  iterativeCircumstanceRollInvalid:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstanceRollInvalid',
  iterativeCircumstanceRangeInverted:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstanceRangeInverted',
  iterativeCircumstanceRangesOverlap:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstanceRangesOverlap',
  iterativeCircumstanceFollowerMissing:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstanceFollowerMissing',
  iterativeCircumstanceRollGaps:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstanceRollGaps',
  iterativeCircumstanceUnreachable:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstanceUnreachable',
  iterativeCircumstanceNeverChanges:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstanceNeverChanges',
  iterativeUnknownCircumstance:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownCircumstance',
  iterativeStepNoCircumstance:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeStepNoCircumstance',
  iterativeCircumstanceRuleWhileOff:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCircumstanceRuleWhileOff',
});

/** The codes whose sentence names the issue's counter (`{counter}`) or action (`{action}`), by `SystemOverview` lang key. */
export const ITERATIVE_ISSUE_NAMED_KEYS = Object.freeze({
  iterativeUnknownCounter:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownCounterNamed',
  iterativeInvalidNumber: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeInvalidNumberNamed',
  iterativeBoundsInverted:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeBoundsInvertedNamed',
  iterativeStartOutOfBounds:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeStartOutOfBoundsNamed',
  iterativeExpressionBoundUnset:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeExpressionBoundUnsetNamed',
  iterativeUnknownAction: 'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeUnknownActionNamed',
  iterativeCheckUnavailable:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeCheckUnavailableNamed',
  iterativeActionCheckUnavailable:
    'FABRICATE.Admin.Manager.SystemOverview.IssueIterativeActionCheckUnavailableNamed',
});

const ACTION_NAMED_CODES = new Set([
  'iterativeUnknownAction',
  'iterativeCheckUnavailable',
  'iterativeActionCheckUnavailable',
]);

/** A library issue names its action as `entityName`; a recipe issue's `entityName` is the recipe. */
const libraryActionName = (issue) =>
  issue.code === 'iterativeActionCheckUnavailable' ? issue.entityName : undefined;

/** The named sentence of `issue`, or `''` when it has no named key, no name, or the key does not resolve. */
function namedSentence(issue, text) {
  if (!Object.hasOwn(ITERATIVE_ISSUE_NAMED_KEYS, issue.code)) return '';
  const action = ACTION_NAMED_CODES.has(issue.code);
  const name = action ? (issue.actionName ?? libraryActionName(issue)) : issue.counterName;
  if (typeof name !== 'string' || name === '') return '';
  const template = text(ITERATIVE_ISSUE_NAMED_KEYS[issue.code], '');
  const placeholder = action ? '{action}' : '{counter}';
  return typeof template === 'string' ? template.split(placeholder).join(name) : '';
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

/** The sentence each library-name fault reads, by kind then fault; `{system}` and `{label}` fill in. */
const NAME_SENTENCES = Object.freeze({
  counter: {
    empty: (text) =>
      text('FABRICATE.Admin.Manager.Iterative.NameEmpty', 'Give this counter a name.'),
    duplicate: (text) =>
      text(
        'FABRICATE.Admin.Manager.Iterative.NameDuplicate',
        'Another counter in {system} is already called {label}. Names must be unique so GMs can tell them apart in pickers.'
      ),
  },
  status: {
    empty: (text) =>
      text('FABRICATE.Admin.Manager.Iterative.StatusNameEmpty', 'Give this status a name.'),
    duplicate: (text) =>
      text(
        'FABRICATE.Admin.Manager.Iterative.StatusNameDuplicate',
        'Another status in {system} is already called {label}. Names must be unique so GMs can tell them apart in pickers.'
      ),
  },
  circumstance: {
    empty: (text) =>
      text(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.NameEmpty',
        'Give this circumstance a name.'
      ),
    duplicate: (text) =>
      text(
        'FABRICATE.Admin.Manager.Iterative.Circumstances.NameDuplicate',
        'Another circumstance already has this name.'
      ),
  },
  recipeValue: {
    empty: (text) =>
      text('FABRICATE.Admin.Manager.Iterative.RecipeValues.NameEmpty', 'Give this value a name.'),
    duplicate: (text) =>
      text(
        'FABRICATE.Admin.Manager.Iterative.RecipeValues.NameDuplicate',
        'Another recipe value already has this name.'
      ),
  },
});

const lookup = (table, code) => (Object.hasOwn(table, code) ? table[code] : undefined);

/** The localized sentence for an iterative `issue`, or `''` when its code is not an iterative one. */
export function iterativeIssueSentence(issue, text) {
  const key = lookup(ITERATIVE_ISSUE_KEYS, issue?.code);
  if (!key) return '';
  return namedSentence(issue, text) || text(key, issue.message || issue.code);
}

/**
 * The one sentence a field mark reads. An expression fault speaks its `reason`, a material's mark
 * its place and subject; every other code speaks for itself. Unknown faults fall back to the
 * unreadable-setting sentence.
 * @param {{ code: string, reason?: string }} fault
 * @param {(key: string, fallback: string) => string} text The shell's localizer.
 */
export function faultSentence(fault, text) {
  if (fault?.code === 'iterativeInvalidExpression') {
    return (lookup(REASON_SENTENCES, fault.reason) ?? REASON_SENTENCES.invalid)(text);
  }
  const material = lookup(MATERIAL_SENTENCES, `${fault?.code}:${fault?.reason ?? ''}`);
  if (material && fault.material !== undefined) {
    return interpolate(material(text), { n: fault.material, name: fault.name });
  }
  return (lookup(CODE_SENTENCES, fault?.code) ?? CODE_SENTENCES.iterativeInvalidEntry)(text);
}

/**
 * The sentence for a library-name `fault` (`'empty'` or `'duplicate'`) of one entry `kind`, or `''`
 * with no fault. `systemName` and `label` fill the duplicate sentences that name them.
 * @param {'counter'|'status'|'circumstance'|'recipeValue'} kind
 * @param {'empty'|'duplicate'|null} fault
 * @param {{ systemName?: string, label?: string }} names
 */
export function libraryNameFaultSentence(kind, fault, { systemName, label } = {}, text) {
  const words = fault ? NAME_SENTENCES[kind]?.[fault] : undefined;
  return words ? interpolate(words(text), { system: systemName, label }) : '';
}

/** The step-scope sentence for a rule whose `counter` (its name) is not a source of the step. */
export const untrackedCounterSentence = (counter, text) =>
  interpolate(
    text(
      'FABRICATE.Admin.Manager.Iterative.RuleCounterUntracked',
      "{counter} isn't tracked in this step."
    ),
    { counter }
  );

/** A result set's name, or the "Set {n}" placeholder for a blank one. */
const resultSetName = ({ name, setIndex }, text) =>
  name ||
  interpolate(
    text('FABRICATE.Admin.Manager.Component.SalvageEditor.GroupNamePlaceholder', 'Set {n}'),
    { n: setIndex + 1 }
  );

/** "step {n} route {m}", or "route {m}" in a recipe without explicit steps. */
const routeSource = ({ step, route }, text) =>
  step === null
    ? interpolate(
        text('FABRICATE.Admin.Manager.Recipe.Validation.CheckIterativeResultSetRoute', 'route {m}'),
        { m: route }
      )
    : interpolate(
        text(
          'FABRICATE.Admin.Manager.Recipe.Validation.CheckIterativeResultSetStepRoute',
          'step {n} route {m}'
        ),
        { n: step + 1, m: route }
      );

function resultSetSentence(set, text) {
  const name = resultSetName(set, text);
  if (set.routes.length === 0) {
    return interpolate(
      text(
        'FABRICATE.Admin.Manager.Recipe.Validation.CheckIterativeResultSetNeverProduced',
        '{name} is never produced'
      ),
      { name }
    );
  }
  const sources = set.routes.map((route) => routeSource(route, text)).join(', ');
  return interpolate(
    text(
      'FABRICATE.Admin.Manager.Recipe.Validation.CheckIterativeResultSetProduced',
      '{name}: produced by {sources}'
    ),
    { name, sources }
  );
}

/** The Validation row words for an `iterativeRequirements` or `iterativeResultSet:*` check, else `''`. */
export function iterativeProvenanceLabel(check, text) {
  if (check?.id === 'iterativeRequirements') {
    const names = check.prerequisiteNames ?? [];
    return names.length > 0
      ? interpolate(
          text(
            'FABRICATE.Admin.Manager.Recipe.Validation.CheckIterativeRequires',
            'Requires {names}'
          ),
          { names: names.join(', ') }
        )
      : text(
          'FABRICATE.Admin.Manager.Recipe.Validation.CheckIterativeAnyCharacter',
          'Any character can attempt it'
        );
  }
  const isSet = String(check?.id ?? '').startsWith('iterativeResultSet:');
  return isSet && check.resultSet ? resultSetSentence(check.resultSet, text) : '';
}
