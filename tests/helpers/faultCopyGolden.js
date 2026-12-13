/** The `{slot}` names a sentence or template carries, sorted. */
export const slotNames = (text) =>
  [...new Set(String(text).match(/\{\w+\}/g))].sort((a, b) => a.localeCompare(b));

/** The slots a material mark fills: its place in the list and the subject it names. */
export const materialSlots = ({ material, name }) =>
  Object.fromEntries(
    Object.entries({ n: material, name }).filter(([, value]) => value !== undefined)
  );

/** The field register's lang key per fault. */
export const FIELD_GOLDEN = Object.freeze([
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'invalid' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonInvalid',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'dice' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonDice',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'forbidden-root' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonForbiddenRoot',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'unresolved-path' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonUnresolvedPath',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'non-finite' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonNonFinite',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'explode-limit' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonExplodeLimit',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'roll-unavailable' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonRollUnavailable',
  },
  {
    fault: { code: 'iterativeUnknownDifficultyTier' },
    key: 'FABRICATE.Admin.Manager.Iterative.Difficulty.FaultUnknownTier',
  },
  {
    fault: { code: 'iterativeDifficultyInvalidForKind' },
    key: 'FABRICATE.Admin.Manager.Iterative.Difficulty.FaultInvalidForKind',
  },
  {
    fault: { code: 'iterativeExplodeUnbounded' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultExplodeUnbounded',
  },
  {
    fault: { code: 'iterativeUnknownCounter' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultUnknownCounter',
  },
  {
    fault: { code: 'iterativeUnknownAction' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultUnknownAction',
  },
  {
    fault: { code: 'iterativeUnknownStatus' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultUnknownStatus',
  },
  {
    fault: { code: 'iterativeUnknownCircumstance' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultUnknownCircumstance',
  },
  {
    fault: { code: 'iterativeCircumstanceRuleWhileOff' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultCircumstanceRuleWhileOff',
  },
  {
    fault: { code: 'iterativeStepNoCircumstance' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultStepNoCircumstance',
  },
  {
    fault: { code: 'iterativeInvalidRule' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultInvalidRule',
  },
  {
    fault: { code: 'iterativeInvalidEntry' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry',
  },
  {
    fault: { code: 'iterativeUnknownCheckOutcome' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultUnknownCheckOutcome',
  },
  {
    fault: { code: 'iterativeCheckFactWithoutCheck' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultCheckFactWithoutCheck',
  },
  {
    fault: { code: 'iterativeInvalidEntry', reason: 'componentId', material: 2 },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultMaterialChooseComponent',
  },
  {
    fault: { code: 'iterativeInvalidEntry', reason: 'unit', material: 2 },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultMaterialChooseCurrency',
  },
  {
    fault: { code: 'iterativeUnknownMaterial', reason: 'component', material: 2, name: 'Oak' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultMaterialUnknownComponent',
  },
  {
    fault: { code: 'iterativeUnknownMaterial', reason: 'currency', material: 2, name: 'Gold' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultMaterialUnknownCurrency',
  },
  {
    fault: { code: 'iterativeMaterialCurrencyOff', material: 2 },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultMaterialCurrencyOff',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'mystery' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonInvalid',
  },
  {
    fault: { code: 'iterativeInvalidEntry', reason: 'componentId' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry',
  },
  {
    fault: { code: 'iterativeNoCounters' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry',
  },
  {
    fault: { code: 'nonsense' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry',
  },
]);

/** The library-name lang key by kind and fault, as the three name fields draw them. */
export const NAME_GOLDEN = Object.freeze([
  {
    kind: 'counter',
    fault: 'empty',
    key: 'FABRICATE.Admin.Manager.Iterative.NameEmpty',
  },
  {
    kind: 'counter',
    fault: 'duplicate',
    key: 'FABRICATE.Admin.Manager.Iterative.NameDuplicate',
  },
  {
    kind: 'status',
    fault: 'empty',
    key: 'FABRICATE.Admin.Manager.Iterative.StatusNameEmpty',
  },
  {
    kind: 'status',
    fault: 'duplicate',
    key: 'FABRICATE.Admin.Manager.Iterative.StatusNameDuplicate',
  },
  {
    kind: 'circumstance',
    fault: 'empty',
    key: 'FABRICATE.Admin.Manager.Iterative.Circumstances.NameEmpty',
  },
  {
    kind: 'circumstance',
    fault: 'duplicate',
    key: 'FABRICATE.Admin.Manager.Iterative.Circumstances.NameDuplicate',
  },
]);
