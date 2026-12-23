/** Stable `code`s on the salvage validation issues `ResolutionModeService` produces. */
export const SALVAGE_MODE_ISSUE_CODES = Object.freeze({
  ALCHEMY_UNSUPPORTED: 'SALVAGE_ALCHEMY_UNSUPPORTED',
  MODE_UNSUPPORTED: 'SALVAGE_MODE_UNSUPPORTED',
  SIMPLE_GROUP_COUNT: 'SALVAGE_SIMPLE_GROUP_COUNT',
  ROUTED_GROUP_COUNT: 'SALVAGE_ROUTED_GROUP_COUNT',
  OUTCOME_UNROUTED: 'SALVAGE_OUTCOME_UNROUTED',
  ROUTE_MISSING_GROUP: 'SALVAGE_ROUTE_MISSING_GROUP',
  PROGRESSIVE_NO_CHECK: 'SALVAGE_PROGRESSIVE_NO_CHECK',
  PROGRESSIVE_GROUP_COUNT: 'SALVAGE_PROGRESSIVE_GROUP_COUNT',
  PROGRESSIVE_NO_RESULTS: 'SALVAGE_PROGRESSIVE_NO_RESULTS',
  RESULT_DIFFICULTY: 'SALVAGE_RESULT_DIFFICULTY',
});

/** Stable `code`s on the recipe validation issues no activation label renders. */
export const RECIPE_MODE_ISSUE_CODES = Object.freeze({
  PROGRESSIVE_NO_CHECK: 'RECIPE_PROGRESSIVE_NO_CHECK',
  PROGRESSIVE_RESULT_CHOICE_GROUP: 'RECIPE_PROGRESSIVE_RESULT_CHOICE_GROUP',
  PROGRESSIVE_RESULT_NOT_COMPONENT: 'RECIPE_PROGRESSIVE_RESULT_NOT_COMPONENT',
  ALCHEMY_SET_COUNT_MIN: 'RECIPE_ALCHEMY_SET_COUNT_MIN',
  ALCHEMY_SET_COUNT_EXACT: 'RECIPE_ALCHEMY_SET_COUNT_EXACT',
  ALCHEMY_EXPLICIT_STEPS: 'RECIPE_ALCHEMY_EXPLICIT_STEPS',
  ALCHEMY_GROUP_COUNT_MIN: 'RECIPE_ALCHEMY_GROUP_COUNT_MIN',
  ALCHEMY_GROUP_COUNT_EXACT: 'RECIPE_ALCHEMY_GROUP_COUNT_EXACT',
  ALL_OF_MODE: 'RECIPE_ALL_OF_MODE',
  ALL_OF_ESSENCE_PART: 'RECIPE_ALL_OF_ESSENCE_PART',
  ALL_OF_NESTED_PART: 'RECIPE_ALL_OF_NESTED_PART',
  RESULT_ALL_OF_MODE: 'RECIPE_RESULT_ALL_OF_MODE',
});

const SALVAGE = SALVAGE_MODE_ISSUE_CODES;
const RECIPE = RECIPE_MODE_ISSUE_CODES;

/** The English rendering of each code; the one place its wording lives. */
const MESSAGES = Object.freeze({
  [SALVAGE.ALCHEMY_UNSUPPORTED]: () => 'Alchemy mode is not supported for salvage',
  [SALVAGE.MODE_UNSUPPORTED]: (p) => `Unsupported salvage resolution mode: ${p.mode}`,
  [SALVAGE.SIMPLE_GROUP_COUNT]: (p) =>
    `Salvage for "${p.component}" must have exactly 1 result group in simple mode`,
  [SALVAGE.ROUTED_GROUP_COUNT]: (p) =>
    `Salvage for "${p.component}" must have at least 1 result group in routed mode`,
  [SALVAGE.OUTCOME_UNROUTED]: (p) =>
    `Outcome "${p.outcome}" must map to a valid salvage result group for "${p.component}"`,
  [SALVAGE.ROUTE_MISSING_GROUP]: (p) =>
    `Salvage routing for "${p.outcome}" references a missing result group for "${p.component}"`,
  [SALVAGE.PROGRESSIVE_NO_CHECK]: () =>
    'Progressive salvage mode requires a configured progressive salvage check (roll formula)',
  [SALVAGE.PROGRESSIVE_GROUP_COUNT]: (p) =>
    `Salvage for "${p.component}" must have exactly 1 result group in progressive mode`,
  [SALVAGE.PROGRESSIVE_NO_RESULTS]: (p) =>
    `Salvage for "${p.component}" requires ordered results in progressive mode`,
  [SALVAGE.RESULT_DIFFICULTY]: (p) =>
    `Result ${p.result} references component without valid difficulty for salvage on "${p.component}"`,
  [RECIPE.PROGRESSIVE_NO_CHECK]: () =>
    'Progressive mode requires a configured progressive crafting check (roll formula)',
  [RECIPE.PROGRESSIVE_RESULT_CHOICE_GROUP]: (p) =>
    `Progressive result ${p.result} cannot be a choice group`,
  [RECIPE.PROGRESSIVE_RESULT_NOT_COMPONENT]: (p) =>
    `Progressive result ${p.result} must award a component`,
  [RECIPE.ALCHEMY_SET_COUNT_MIN]: () => 'Alchemy recipe must have at least 1 ingredient set',
  [RECIPE.ALCHEMY_SET_COUNT_EXACT]: () => 'Alchemy recipe must have exactly 1 ingredient set',
  [RECIPE.ALCHEMY_EXPLICIT_STEPS]: () => 'Alchemy recipe must not have explicit steps',
  [RECIPE.ALCHEMY_GROUP_COUNT_MIN]: () => 'Alchemy recipe must have at least 1 result group',
  [RECIPE.ALCHEMY_GROUP_COUNT_EXACT]: () => 'Alchemy recipe must have exactly 1 result group',
  [RECIPE.ALL_OF_MODE]: (p) =>
    `Ingredient group "${p.group}" offers an all-of alternative, which ${p.mode} mode cannot use`,
  [RECIPE.ALL_OF_ESSENCE_PART]: (p) =>
    `Ingredient group "${p.group}" has an all-of alternative with an essence part`,
  [RECIPE.ALL_OF_NESTED_PART]: (p) =>
    `Ingredient group "${p.group}" has an all-of alternative with a part that nests other options`,
  [RECIPE.RESULT_ALL_OF_MODE]: (p) =>
    `Result set "${p.group}" offers an all-of alternative, which ${p.mode} mode cannot use`,
});

/** One coded issue `{ code, params, message }` for a code in either table above. */
export function resolutionModeIssue(code, params = {}) {
  return { code, params, message: MESSAGES[code](params) };
}
