/** The field register's wording per fault: the `text` call it makes and the sentence it reads. */
export const FIELD_GOLDEN = Object.freeze([
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'invalid' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonInvalid',
    fallback: 'This is not a formula the action can read. Check the brackets and operators.',
    output: 'This is not a formula the action can read. Check the brackets and operators.',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'dice' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonDice',
    fallback: 'Dice cannot be rolled in this field. Use a plain number or a counter.',
    output: 'Dice cannot be rolled in this field. Use a plain number or a counter.',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'forbidden-root' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonForbiddenRoot',
    fallback: 'This field cannot read that value. Pick one from the list under the field.',
    output: 'This field cannot read that value. Pick one from the list under the field.',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'unresolved-path' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonUnresolvedPath',
    fallback: 'That value cannot be looked up here.',
    output: 'That value cannot be looked up here.',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'non-finite' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonNonFinite',
    fallback: 'This does not come to a finite number.',
    output: 'This does not come to a finite number.',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'explode-limit' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonExplodeLimit',
    fallback: 'This rolls more dice than one term may hold.',
    output: 'This rolls more dice than one term may hold.',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'roll-unavailable' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonRollUnavailable',
    fallback: 'The dice for this formula cannot be rolled.',
    output: 'The dice for this formula cannot be rolled.',
  },
  {
    fault: { code: 'iterativeUnknownDifficultyTier' },
    key: 'FABRICATE.Admin.Manager.Iterative.Difficulty.FaultUnknownTier',
    fallback: 'This difficulty names a tier the crafting check no longer has. Choose another.',
    output: 'This difficulty names a tier the crafting check no longer has. Choose another.',
  },
  {
    fault: { code: 'iterativeDifficultyInvalidForKind' },
    key: 'FABRICATE.Admin.Manager.Iterative.Difficulty.FaultInvalidForKind',
    fallback: 'A multiplier must be above zero.',
    output: 'A multiplier must be above zero.',
  },
  {
    fault: { code: 'iterativeExplodeUnbounded' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultExplodeUnbounded',
    fallback: 'An exploding die here can never stop. Raise its threshold.',
    output: 'An exploding die here can never stop. Raise its threshold.',
  },
  {
    fault: { code: 'iterativeUnknownCounter' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultUnknownCounter',
    fallback: 'This counter is not in the counter library. Choose another counter.',
    output: 'This counter is not in the counter library. Choose another counter.',
  },
  {
    fault: { code: 'iterativeUnknownAction' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultUnknownAction',
    fallback: 'This rule names an action that is not in the action library.',
    output: 'This rule names an action that is not in the action library.',
  },
  {
    fault: { code: 'iterativeUnknownStatus' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultUnknownStatus',
    fallback: 'This status isn’t set up in Sessions. Choose another.',
    output: 'This status isn’t set up in Sessions. Choose another.',
  },
  {
    fault: { code: 'iterativeUnknownCircumstance' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultUnknownCircumstance',
    fallback: 'This names a circumstance that isn’t set up in Sessions. Choose another.',
    output: 'This names a circumstance that isn’t set up in Sessions. Choose another.',
  },
  {
    fault: { code: 'iterativeCircumstanceRuleWhileOff' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultCircumstanceRuleWhileOff',
    fallback: 'Circumstances are off, so this reads no circumstance until they are turned on.',
    output: 'Circumstances are off, so this reads no circumstance until they are turned on.',
  },
  {
    fault: { code: 'iterativeStepNoCircumstance' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultStepNoCircumstance',
    fallback: 'No circumstance is allowed, so players can’t work this step. Tick at least one.',
    output: 'No circumstance is allowed, so players can’t work this step. Tick at least one.',
  },
  {
    fault: { code: 'iterativeInvalidRule' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultInvalidRule',
    fallback: 'This rule is incomplete.',
    output: 'This rule is incomplete.',
  },
  {
    fault: { code: 'iterativeInvalidEntry' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry',
    fallback: 'This setting cannot be read. Choose it again.',
    output: 'This setting cannot be read. Choose it again.',
  },
  {
    fault: { code: 'iterativeUnknownCheckOutcome' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultUnknownCheckOutcome',
    fallback: 'This effect names an outcome the crafting check does not have.',
    output: 'This effect names an outcome the crafting check does not have.',
  },
  {
    fault: { code: 'iterativeCheckFactWithoutCheck' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultCheckFactWithoutCheck',
    fallback:
      'This effect reads the check, but this action rolls no check. It will never apply as written.',
    output:
      'This effect reads the check, but this action rolls no check. It will never apply as written.',
  },
  {
    fault: { code: 'iterativeInvalidEntry', reason: 'componentId', material: 2 },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultMaterialChooseComponent',
    fallback: 'Material {n}: choose a component.',
    output: 'Material 2: choose a component.',
  },
  {
    fault: { code: 'iterativeInvalidEntry', reason: 'unit', material: 2 },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultMaterialChooseCurrency',
    fallback: 'Material {n}: choose a currency.',
    output: 'Material 2: choose a currency.',
  },
  {
    fault: { code: 'iterativeUnknownMaterial', reason: 'component', material: 2, name: 'Oak' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultMaterialUnknownComponent',
    fallback: 'Material {n}: “{name}” isn’t in the component catalogue.',
    output: 'Material 2: “Oak” isn’t in the component catalogue.',
  },
  {
    fault: { code: 'iterativeUnknownMaterial', reason: 'currency', material: 2, name: 'Gold' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultMaterialUnknownCurrency',
    fallback: 'Material {n}: “{name}” isn’t one of this system’s currencies.',
    output: 'Material 2: “Gold” isn’t one of this system’s currencies.',
  },
  {
    fault: { code: 'iterativeMaterialCurrencyOff', material: 2 },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultMaterialCurrencyOff',
    fallback: 'Material {n}: currency is turned off for this system.',
    output: 'Material 2: currency is turned off for this system.',
  },
  {
    fault: { code: 'iterativeInvalidExpression', reason: 'mystery' },
    key: 'FABRICATE.Admin.Manager.Iterative.ReasonInvalid',
    fallback: 'This is not a formula the action can read. Check the brackets and operators.',
    output: 'This is not a formula the action can read. Check the brackets and operators.',
  },
  {
    fault: { code: 'iterativeInvalidEntry', reason: 'componentId' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry',
    fallback: 'This setting cannot be read. Choose it again.',
    output: 'This setting cannot be read. Choose it again.',
  },
  {
    fault: { code: 'iterativeNoCounters' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry',
    fallback: 'This setting cannot be read. Choose it again.',
    output: 'This setting cannot be read. Choose it again.',
  },
  {
    fault: { code: 'nonsense' },
    key: 'FABRICATE.Admin.Manager.Iterative.FaultInvalidEntry',
    fallback: 'This setting cannot be read. Choose it again.',
    output: 'This setting cannot be read. Choose it again.',
  },
]);

/** The library-name sentences by kind and fault, as the four name fields draw them. */
export const NAME_GOLDEN = Object.freeze([
  {
    kind: 'counter',
    fault: 'empty',
    key: 'FABRICATE.Admin.Manager.Iterative.NameEmpty',
    fallback: 'Give this counter a name.',
    output: 'Give this counter a name.',
  },
  {
    kind: 'counter',
    fault: 'duplicate',
    key: 'FABRICATE.Admin.Manager.Iterative.NameDuplicate',
    fallback:
      'Another counter in {system} is already called {label}. Names must be unique so GMs can tell them apart in pickers.',
    output:
      'Another counter in Ironworks is already called Heat. Names must be unique so GMs can tell them apart in pickers.',
  },
  {
    kind: 'status',
    fault: 'empty',
    key: 'FABRICATE.Admin.Manager.Iterative.StatusNameEmpty',
    fallback: 'Give this status a name.',
    output: 'Give this status a name.',
  },
  {
    kind: 'status',
    fault: 'duplicate',
    key: 'FABRICATE.Admin.Manager.Iterative.StatusNameDuplicate',
    fallback:
      'Another status in {system} is already called {label}. Names must be unique so GMs can tell them apart in pickers.',
    output:
      'Another status in Ironworks is already called Heat. Names must be unique so GMs can tell them apart in pickers.',
  },
  {
    kind: 'circumstance',
    fault: 'empty',
    key: 'FABRICATE.Admin.Manager.Iterative.Circumstances.NameEmpty',
    fallback: 'Give this circumstance a name.',
    output: 'Give this circumstance a name.',
  },
  {
    kind: 'circumstance',
    fault: 'duplicate',
    key: 'FABRICATE.Admin.Manager.Iterative.Circumstances.NameDuplicate',
    fallback: 'Another circumstance already has this name.',
    output: 'Another circumstance already has this name.',
  },
  {
    kind: 'recipeValue',
    fault: 'empty',
    key: 'FABRICATE.Admin.Manager.Iterative.RecipeValues.NameEmpty',
    fallback: 'Give this value a name.',
    output: 'Give this value a name.',
  },
  {
    kind: 'recipeValue',
    fault: 'duplicate',
    key: 'FABRICATE.Admin.Manager.Iterative.RecipeValues.NameDuplicate',
    fallback: 'Another recipe value already has this name.',
    output: 'Another recipe value already has this name.',
  },
]);
