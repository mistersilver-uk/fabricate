/**
 * The headless English of the base iterative readiness codes, with no imports, so a screen that names
 * one issue in readiness's own words need not load readiness; the manager localizes by `code`.
 */
export const ITERATIVE_READINESS_MESSAGES = Object.freeze({
  iterativeNoCounters: 'The recipe has no counters yet, so it needs iterative setup.',
  iterativeNoSuccessRule: 'A step has no success rule yet, so it needs iterative setup.',
  iterativeUnknownCounter: 'A counter reference names a counter that does not exist.',
  iterativeUnknownAction: 'An action reference names a crafting action that does not exist.',
  iterativeNoAllowedActions: "A step allows no actions, so it can't be worked.",
  iterativeInvalidNumber:
    'A counter start, start formula, bound or target, or a step’s recipe value, cannot be read.',
  iterativeBoundsInverted: 'A counter minimum is above its maximum.',
  iterativeStartOutOfBounds: 'A counter starts outside its minimum or maximum.',
  iterativeInvalidRule: 'A counter rule cannot be read.',
  iterativeInvalidEntry: 'An iterative setting cannot be read.',
  iterativeCheckUnavailable:
    'An allowed action rolls a check, but the routed crafting check has no roll formula.',
  iterativeActionCheckUnavailable:
    'A crafting action rolls a check, but the routed crafting check has no roll formula.',
  iterativeMultiStepOff: 'The recipe has steps while multi-step recipes are turned off.',
  iterativeSuccessLineOnFailureGroup: 'The failure result set is produced when a step succeeds.',
  iterativeFinalStepProducesNothing: 'Nothing is produced when the final step succeeds.',
  iterativeUnknownCheckOutcome: 'An effect names a crafting-check outcome that does not exist.',
  iterativeVersionUnsupported: 'The iterative settings were made by a newer version of Fabricate.',
  iterativeInvalidExpression: 'An amount or start formula cannot be read as an expression here.',
  iterativeExplodeUnbounded: 'An exploding die in an expression can never stop.',
  iterativeExpressionBoundUnset:
    'An expression reads a counter minimum, maximum or target that is not set.',
  iterativeCheckFactWithoutCheck: 'An action with no check reads a check result in an effect.',
  iterativeUnknownMaterial: 'A material names a component or currency unit that does not exist.',
  iterativeMaterialCurrencyOff:
    "A material can be paid in currency while this system's currency is turned off.",
  iterativeSessionSupplyInvalid: 'This system’s session supply settings can’t be read.',
  iterativeCheckLandingUnknown:
    'The crafting check is turned off, but the outcome a rolling action lands on can’t be found.',
  iterativeUnknownDifficultyTier:
    'An action difficulty names a difficulty tier that does not exist.',
  iterativeDifficultyInvalidForKind:
    'An action difficulty’s custom difficulty adjustment isn’t valid for how the check adjusts its target.',
});
