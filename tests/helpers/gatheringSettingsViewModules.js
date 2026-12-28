/**
 * The modules Gathering settings' tab view draws, which the implied-module list adds beside the
 * view and the environments browser that opens it.
 */
const COMPONENTS = 'src/ui/svelte/components';
const FOCUS_TOOLTIP_MODULE = 'src/ui/svelte/util/focusTooltip.svelte.js';
const RADIO_ROAM_MODULE = 'src/ui/svelte/util/manualRadioRoam.js';

// What Gathering settings' tab view draws: the economy, the mode cards, the Readiness
// findings over the system validation report's sentences, and the shared snapshot headline.
export const GATHERING_SETTINGS_DIR = 'src/ui/svelte/apps/manager/gathering-settings';
export const GATHERING_SETTINGS_MODULES = Object.freeze([
  ...['localizeOr.js', 'localizeOrWith.js', 'tabCountMark.js'].map(
    (name) => `src/ui/svelte/util/${name}`
  ),
  ...['fillPlaceholders', 'localizeWithFallback', 'exportVersion', 'scalars'].map(
    (name) => `src/utils/${name}.js`
  ),
  'src/systems/gatheringModeChoice.js',
  'src/systems/gatheringResolutionMode.js',
  // Simple's check flag reads whether its own check is active.
  'src/systems/salvageCheckUsability.js',
  'src/utils/craftingCheckExpression.js',
  'src/systems/gatheringTaskModes.js',
  ...['gatheringModeOptions.js', 'modeCardBadges.js', 'ModeChangePanel.svelte'].map(
    (name) => `src/ui/svelte/apps/manager/${name}`
  ),
  ...[
    'gatheringModeChangeWarning.js',
    'gatheringModeRoute.svelte.js',
    'GatheringResolutionModeSection.svelte',
  ].map((name) => `src/ui/svelte/apps/manager/gathering-settings/${name}`),
  ...'Button Callout Caption Field Notice RadioCardGroup SelectionCheckbox'
    .split(' ')
    .map((name) => `${COMPONENTS}/${name}.svelte`),
  FOCUS_TOOLTIP_MODULE,
  RADIO_ROAM_MODULE,
  'src/ui/svelte/apps/manager/GatheringEconomyView.svelte',
  ...[
    'GatheringReadinessFindings.svelte',
    'GatheringSnapshotHeadline.svelte',
    'gatheringReadinessFindings.js',
    'gatheringSystemSnapshot.js',
    'gatheringSystemCounts.js',
    'gatheringSettingsTab.svelte.js',
    'GatheringRulesTab.svelte',
    'GatheringRuleCard.svelte',
    'GatheringRuleLimitStepper.svelte',
    'gatheringRuleDefs.js',
    'GatheringModeRules.svelte',
    'GatheringModeToggleCard.svelte',
    'gatheringModeToggles.js',
    'nodeEconomyCopy.js',
    'GatheringNodeEconomyCard.svelte',
  ].map((name) => `${GATHERING_SETTINGS_DIR}/${name}`),
  // The Resource nodes card's defaults: the task card's shared pool fields and their closure.
  'src/systems/gatheringNodeConfig.js',
  'src/systems/gatheringPoolWriteKey.js',
  'src/utils/scalars.js',
  'src/utils/rollFormulaRollability.js',
  'src/ui/svelte/util/announceAfterFocus.js',
  'src/ui/svelte/apps/manager/gatheringTaskSelectOptions.js',
  `${COMPONENTS}/RollDataExpressionInput.svelte`,
  'src/ui/svelte/apps/manager/gathering-task/NodePoolFields.svelte',
  'src/utils/failureResultPolicy.js',
  `${COMPONENTS}/StatusToggle.svelte`,
  'src/systems/gatheringRules.js',
  'src/systems/gatheringEventVisibility.js',
  `${COMPONENTS}/KickerHeading.svelte`,
  `${COMPONENTS}/EditorTabs.svelte`,
  `${COMPONENTS}/Kicker.svelte`,
  `${COMPONENTS}/Chip.svelte`,
  'src/systems/gatheringSwitchOffMarker.js',
  'src/ui/presenters/worldTimeLabel.js',
  'src/ui/svelte/apps/manager/environment/recordNodePool.js',
  'src/ui/svelte/apps/manager/gatheringDisplay.js',
  'src/ui/svelte/apps/manager/systemOverviewDeepLinks.js',
  'src/ui/svelte/apps/manager/systemValidationGroups.js',
  'src/gatheringImageDefaults.js',
  'src/systems/gatheringComposition.js',
  'src/ui/presenters/iterative/iterativeRest.js',
  'src/ui/svelte/apps/manager/iterative/counterRuleSources.js',
  'src/ui/svelte/apps/manager/iterative/everySessionName.js',
  'src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js',
  'src/ui/svelte/util/dropRateTier.js',
  'src/models/iterativeStepConfig.js',
  'src/systems/gatheringMatch.js',
  'src/ui/svelte/apps/manager/checks/checksCopy.js',
  'src/ui/svelte/apps/manager/iterative/iterativeEffectCopy.js',
  'src/systems/normalize/iterativeAdjustments.js',
  'src/systems/normalize/iterativeCheck.js',
  'src/systems/normalize/iterativeCounterRule.js',
  'src/systems/normalize/iterativeRecord.js',
  'src/ui/presenters/iterative/iterativeRuleText.js',
  'src/systems/iterative/actionCategory.js',
  'src/systems/normalize/checkEvaluation.js',
]);
