// The modules that read a Rolled amount or count left without a roll, each paired with the module
// that decides one, so a suite mounting a reader lists neither (#3886).
const COMPONENTS = 'src/ui/svelte/components';

/** The gathering readiness's rows for one, drawn on the drop rule or the set holding it. */
export const GATHERING_READINESS =
  'src/ui/svelte/apps/manager/gathering-task/gatheringRollReadiness.js';

const MANAGER = 'src/ui/svelte/apps/manager';
const RECIPE_ROLL_READINESS = `${MANAGER}/recipe/recipeRollReadiness.js`;

/** `[reader, [decider]]` pairs, as `IMPLIED_MODULES` takes them. */
export const READERS = [
  ...[
    `${COMPONENTS}/resultRows.js`,
    `${COMPONENTS}/ChoiceGroupAwardHeader.svelte`,
    GATHERING_READINESS,
    RECIPE_ROLL_READINESS,
    `${MANAGER}/recipe/RecipeValidationTab.svelte`,
    `${MANAGER}/component/componentRulesValidation.js`,
    `${MANAGER}/ManagerHeaderCraftingActions.svelte`,
  ].map((module) => [module, ['src/utils/blankRoll.js']]),
];

/** The parts the recipe readiness reads: an All-of's readiness, and the sets holding a blank. */
export const RECIPE_READINESS_PARTS = [
  `${MANAGER}/recipe/recipeAllOfReadiness.js`,
  RECIPE_ROLL_READINESS,
];
