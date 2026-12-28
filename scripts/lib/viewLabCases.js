/**
 * The canonical View Lab case registry: one entry per captured PNG, naming a window and the state
 * to drive it to rather than a component. The cases live one file per surface under
 * `view-lab-cases/`; this module holds their manifest, the selection and the diff attribution.
 *
 * `sourceMatches` turns a diff into a capture list, directory-anchored rather than file-anchored.
 * Signals too broad to attribute to one window map to a small representative set instead of the
 * whole corpus, and a change to one of the lab's own inputs selects one frame per surface
 * ({@link LAB_SURFACE_CASES}). See {@link mapChangedFilesToCases} and {@link labSurfaceKey}.
 *
 * The attribution walk carries a `{keys, unattributable}` pair at every level and merges both
 * halves of its children's pairs, so no level can return a value meaning "forget what you found".
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { logicalStylesheetPath } from './stylesheetSource.js';
import {
  BROAD_SIGNAL_CASE_OVERRIDES,
  BROAD_SIGNAL_PATTERN,
  REPRESENTATIVE_CASE_IDS,
} from './view-lab-cases/broadSignals.js';
import { CASES as canvasInteractablesCases } from './view-lab-cases/canvasInteractables.js';
import { CANVAS_APPS, DEFAULT_POSITION, MANAGER, PLAYER } from './view-lab-cases/caseConstants.js';
import { withThemeVariants } from './view-lab-cases/caseFactories.js';
import { CASES as coverageMatrixCases } from './view-lab-cases/coverageMatrix.js';
import { CASES as gatheringD100FailedCardCases } from './view-lab-cases/gatheringD100FailedCard.js';
import { CASES as gatheringD100FailureAwardCases } from './view-lab-cases/gatheringD100FailureAward.js';
import { CASES as gatheringD100FailureFramesCases } from './view-lab-cases/gatheringD100FailureFrames.js';
import { CASES as gatheringD100FailureTabCases } from './view-lab-cases/gatheringD100FailureTab.js';
import { CASES as gatheringProgressiveRailCases } from './view-lab-cases/gatheringProgressiveRail.js';
import { CASES as managerCategoryTreeCases } from './view-lab-cases/managerCategoryTree.js';
import { CASES as managerChecksCases } from './view-lab-cases/managerChecks.js';
import { CASES as managerChecksGatheringCases } from './view-lab-cases/managerChecksGathering.js';
import { CASES as managerComponentsCases } from './view-lab-cases/managerComponents.js';
import { CASES as managerEssencesCases } from './view-lab-cases/managerEssences.js';
import { CASES as managerGatheringCases } from './view-lab-cases/managerGathering.js';
import { CASES as managerGatheringBiomeTermsCases } from './view-lab-cases/managerGatheringBiomeTerms.js';
import { CASES as managerGatheringChoicesCases } from './view-lab-cases/managerGatheringChoices.js';
import { CASES as managerGatheringConsumedCases } from './view-lab-cases/managerGatheringConsumed.js';
import { CASES as managerGatheringDropModifiersCases } from './view-lab-cases/managerGatheringDropModifiers.js';
import { CASES as managerGatheringModeCases } from './view-lab-cases/managerGatheringMode.js';
import { CASES as managerGatheringNodesCases } from './view-lab-cases/managerGatheringNodes.js';
import { CASES as managerGatheringRoutedCases } from './view-lab-cases/managerGatheringRouted.js';
import { CASES as managerGatheringSimpleResultsCases } from './view-lab-cases/managerGatheringSimpleResults.js';
import { CASES as managerGatheringSnapshotCases } from './view-lab-cases/managerGatheringSnapshot.js';
import { CASES as managerGatheringSwitchedOffCases } from './view-lab-cases/managerGatheringSwitchedOff.js';
import { CASES as managerGatheringToolsConsumedCases } from './view-lab-cases/managerGatheringToolsConsumed.js';
import { CASES as managerIterativeCases } from './view-lab-cases/managerIterative.js';
import { CASES as managerIterativeSessionsAndChecksCases } from './view-lab-cases/managerIterativeSessionsAndChecks.js';
import { CASES as managerKnowledgeCases } from './view-lab-cases/managerKnowledge.js';
import { CASES as managerRecipeAllOfCases } from './view-lab-cases/managerRecipeAllOf.js';
import { CASES as managerRecipeDisclosureCases } from './view-lab-cases/managerRecipeDisclosure.js';
import { CASES as managerRecipeEditorCases } from './view-lab-cases/managerRecipeEditor.js';
import { CASES as managerRecipePreviewCases } from './view-lab-cases/managerRecipePreview.js';
import { CASES as managerRecipeRosterCases } from './view-lab-cases/managerRecipeRoster.js';
import { CASES as managerRecipesCases } from './view-lab-cases/managerRecipes.js';
import { CASES as managerRecipeToolsCases } from './view-lab-cases/managerRecipeTools.js';
import { CASES as managerSpecimensCases } from './view-lab-cases/managerSpecimens.js';
import { CASES as managerSystemsCases } from './view-lab-cases/managerSystems.js';
import { CASES as managerSystemToolsCases } from './view-lab-cases/managerSystemTools.js';
import { CASES as managerWorldPartiesAddMemberCases } from './view-lab-cases/managerWorldPartiesAddMember.js';
import { CASES as managerWorldPartiesAndDowntimeCases } from './view-lab-cases/managerWorldPartiesAndDowntime.js';
import { CASES as managerWorldTravelCases } from './view-lab-cases/managerWorldTravel.js';
import { CASES as playerAllOfRailCases } from './view-lab-cases/playerAllOfRail.js';
import { CASES as playerBackCases } from './view-lab-cases/playerBack.js';
import { CASES as playerCraftingCollectionsCases } from './view-lab-cases/playerCraftingCollections.js';
import { CASES as playerCraftingFiltersCases } from './view-lab-cases/playerCraftingFilters.js';
import { CASES as playerCraftingScopesCases } from './view-lab-cases/playerCraftingScopes.js';
import { CASES as playerCraftingWorkshopCases } from './view-lab-cases/playerCraftingWorkshop.js';
import { CASES as playerGatheringAndCraftingCases } from './view-lab-cases/playerGatheringAndCrafting.js';
import { CASES as playerGatheringBiomeTermsCases } from './view-lab-cases/playerGatheringBiomeTerms.js';
import { CASES as playerGatheringChipsCases } from './view-lab-cases/playerGatheringChips.js';
import { CASES as playerGatheringChoiceCases } from './view-lab-cases/playerGatheringChoice.js';
import { CASES as playerGatheringModesCases } from './view-lab-cases/playerGatheringModes.js';
import { CASES as playerGatheringOutcomeCases } from './view-lab-cases/playerGatheringOutcome.js';
import { CASES as playerGatheringOutcomeMoreCases } from './view-lab-cases/playerGatheringOutcomeMore.js';
import { CASES as playerGatheringProgressiveStepsCases } from './view-lab-cases/playerGatheringProgressiveSteps.js';
import { CASES as playerGatheringRoutedProgressiveCases } from './view-lab-cases/playerGatheringRoutedProgressive.js';
import { CASES as playerGatheringSimpleDetailCases } from './view-lab-cases/playerGatheringSimpleDetail.js';
import { CASES as playerGatheringSourcesCases } from './view-lab-cases/playerGatheringSources.js';
import { CASES as playerInventoryCases } from './view-lab-cases/playerInventory.js';
import { CASES as playerItemDetailsCases } from './view-lab-cases/playerItemDetails.js';
import { CASES as playerJournalCases } from './view-lab-cases/playerJournal.js';
import { CASES as playerJournalIterativeCases } from './view-lab-cases/playerJournalIterative.js';
import { CASES as playerJournalIterativeSupplyCases } from './view-lab-cases/playerJournalIterativeSupply.js';
import { CASES as playerRecentCraftsCases } from './view-lab-cases/playerRecentCrafts.js';
import { CASES as playerStageOrderResetCases } from './view-lab-cases/playerStageOrderReset.js';
import { CASES as publishedActionMenuUnavailableCases } from './view-lab-cases/publishedActionMenuUnavailable.js';
import { CASES as publishedDisclosureTitleCases } from './view-lab-cases/publishedDisclosureTitle.js';
import { CASES as publishedKickerHeadingCases } from './view-lab-cases/publishedKickerHeading.js';
import { CASES as publishedOptionCardsCases } from './view-lab-cases/publishedOptionCards.js';
import { CASES as publishedPageHeaderCases } from './view-lab-cases/publishedPageHeader.js';
import { CASES as publishedSelectTreeCases } from './view-lab-cases/publishedSelectTree.js';
import { CASES as publishedStandaloneSpecimensCases } from './view-lab-cases/publishedStandaloneSpecimens.js';
import { CASES as publishedTreeTableCases } from './view-lab-cases/publishedTreeTable.js';
import { CASES as worldCataloguesCases } from './view-lab-cases/worldCatalogues.js';
import { CASES as worldToolCatalogueCases } from './view-lab-cases/worldToolCatalogue.js';
import { CASES as worldToolEntryCases } from './view-lab-cases/worldToolEntry.js';
import { CASES as worldToolPreviewsCases } from './view-lab-cases/worldToolPreviews.js';

export {
  ACCESS_ROSTER_SEARCH_MISS_TERM,
  WORLD_PARTIES_SEARCH_TERM,
  WORLD_TOOL_SEARCH_MISS_TERM,
  WORLD_TOOL_SEARCH_TERM,
} from './view-lab-cases/caseConstants.js';

/** Files that can change what a window looks like. */
const UI_PATH_PATTERN = /^(src\/ui\/|styles\/)|\.(svelte|css)$/;

/**
 * The harness's own inputs: the fixture world every frame renders from, the page that mounts it,
 * the Foundry shim it renders against, its capture, step, claim, layout and census helpers and the
 * radius ladder the census reads, this index and the case files it reads — but not the Primitive
 * Lab below, which no app frame renders.
 */
const LAB_INFRASTRUCTURE_PATTERN =
  /^(tests\/view-lab\/|scripts\/lib\/view-lab-cases\/|scripts\/lib\/viewLab(?:Cases|Claims|ComputedCensus|LayoutAssertion|RenderPool|Shards|Steps)\.js$|scripts\/lib\/(?:foundryChromeSpec|radiusLadder)\.js$|scripts\/view-lab-(?:screenshots|shards)\.mjs$)/;

/** The Primitive Lab's page and directory, which `npm run lab:check` verifies. */
const PRIMITIVE_LAB_PATTERN = /^tests\/view-lab\/primitives(?:\/|\.html$)/;

/** The helper that enforces the opt-in responsive layout contract. */
const LAYOUT_ASSERTION_PATH = 'scripts/lib/viewLabLayoutAssertion.js';

/** The lab's actor fixture, as a diff names it. Attributed by fixture table — see below. */
const LAB_ACTORS_PATH = 'tests/view-lab/world/labActors.js';

/** The page that mounts every frame, as a diff names it. Attributed by marked region — see below. */
const LAB_MOUNT_PATH = 'tests/view-lab/mount.js';

/** The lab's run-state fixture, as a diff names it. Attributed by run state — see below. */
const LAB_RUN_STATES_PATH = 'tests/view-lab/world/labRunStates.js';

/** The iterative workbench's runs and controller, as a diff names it. Attributed whole-file. */
const LAB_ITERATIVE_RUNS_PATH = 'tests/view-lab/world/labIterativeRuns.js';

/** The lab's interactables fixture, as a diff names it. Attributed whole-file — see below. */
const LAB_CANVAS_STATION_PATH = 'tests/view-lab/labCanvasStation.js';
const LAB_INTERACTABLES_PATH = 'tests/view-lab/world/labInteractables.js';

/** The fixture content and the assembler that shapes it, as a diff names them. */
const LAB_FIXTURE_PREMISE_PATHS = Object.freeze([
  'tests/view-lab/world/labContent.js',
  'tests/view-lab/world/labWorld.js',
]);

/**
 * The world-shaping lab flags: each builds a world that LACKS something the default
 * fixture holds, so a frame that sets one asserts an absence a fixture edit can quietly fill.
 */
export const WORLD_SHAPING_LAB_FLAGS = Object.freeze([
  'noTools',
  'noParties',
  'longTravelLabels',
  'noAuthoredWorldComponents',
  'noInteractables',
  'noSceneRegions',
  // No crafting system at all, which every system-scoped fixture edit is a premise of.
  'clearSystem',
]);

/** The broad-signal table, as a diff names it. Attributed by override entry — see below. */
const BROAD_SIGNALS_PATH = 'scripts/lib/view-lab-cases/broadSignals.js';

export const FALLBACK_CASE_ID = 'fabricate-app-shell';

/** The Foundry application theme every case renders under unless it says otherwise. */
const DEFAULT_COLOR_SCHEME = 'dark';

/** Where the case data files live, as a diff names them. */
const CASE_FILE_DIRECTORY = 'scripts/lib/view-lab-cases/';

/** One manifest entry: the path a diff names a case file by, and the cases it declares. */
const caseFile = (name, cases) =>
  Object.freeze({ path: `${CASE_FILE_DIRECTORY}${name}.js`, cases: withThemeVariants(cases) });

/**
 * Every case file, in registry order. It is read twice — flattened into {@link VIEW_LAB_CASES}, and
 * keyed by path for diff attribution — so an imported-but-unattributed file cannot exist.
 */
export const VIEW_LAB_CASE_FILES = Object.freeze([
  caseFile('managerSystems', managerSystemsCases),
  caseFile('worldCatalogues', worldCataloguesCases),
  caseFile('worldToolCatalogue', worldToolCatalogueCases),
  caseFile('worldToolEntry', worldToolEntryCases),
  caseFile('worldToolPreviews', worldToolPreviewsCases),
  caseFile('managerRecipes', managerRecipesCases),
  caseFile('managerRecipeEditor', managerRecipeEditorCases),
  caseFile('managerComponents', managerComponentsCases),
  caseFile('managerCategoryTree', managerCategoryTreeCases),
  caseFile('managerChecks', managerChecksCases),
  caseFile('managerChecksGathering', managerChecksGatheringCases),
  caseFile('managerEssences', managerEssencesCases),
  caseFile('managerGathering', managerGatheringCases),
  caseFile('managerIterative', managerIterativeCases),
  caseFile('managerIterativeSessionsAndChecks', managerIterativeSessionsAndChecksCases),
  caseFile('managerWorldPartiesAndDowntime', managerWorldPartiesAndDowntimeCases),
  caseFile('managerWorldPartiesAddMember', managerWorldPartiesAddMemberCases),
  caseFile('managerWorldTravel', managerWorldTravelCases),
  caseFile('managerSystemTools', managerSystemToolsCases),
  caseFile('managerKnowledge', managerKnowledgeCases),
  caseFile('managerSpecimens', managerSpecimensCases),
  caseFile('managerGatheringMode', managerGatheringModeCases),
  caseFile('managerGatheringSnapshot', managerGatheringSnapshotCases),
  caseFile('managerGatheringToolsConsumed', managerGatheringToolsConsumedCases),
  caseFile('managerGatheringConsumed', managerGatheringConsumedCases),
  caseFile('managerGatheringSimpleResults', managerGatheringSimpleResultsCases),
  caseFile('playerGatheringSources', playerGatheringSourcesCases),
  caseFile('managerGatheringNodes', managerGatheringNodesCases),
  caseFile('managerGatheringRouted', managerGatheringRoutedCases),
  caseFile('managerGatheringChoices', managerGatheringChoicesCases),
  caseFile('managerGatheringSwitchedOff', managerGatheringSwitchedOffCases),
  caseFile('managerGatheringBiomeTerms', managerGatheringBiomeTermsCases),
  caseFile('managerGatheringDropModifiers', managerGatheringDropModifiersCases),
  caseFile('publishedOptionCards', publishedOptionCardsCases),
  caseFile('publishedActionMenuUnavailable', publishedActionMenuUnavailableCases),
  caseFile('publishedSelectTree', publishedSelectTreeCases),
  caseFile('publishedTreeTable', publishedTreeTableCases),
  caseFile('publishedPageHeader', publishedPageHeaderCases),
  caseFile('publishedKickerHeading', publishedKickerHeadingCases),
  caseFile('publishedDisclosureTitle', publishedDisclosureTitleCases),
  caseFile('publishedStandaloneSpecimens', publishedStandaloneSpecimensCases),
  caseFile('playerInventory', playerInventoryCases),
  caseFile('playerGatheringAndCrafting', playerGatheringAndCraftingCases),
  caseFile('playerGatheringChips', playerGatheringChipsCases),
  caseFile('playerGatheringModes', playerGatheringModesCases),
  caseFile('gatheringD100FailureAward', gatheringD100FailureAwardCases),
  caseFile('gatheringD100FailureFrames', gatheringD100FailureFramesCases),
  caseFile('gatheringD100FailureTab', gatheringD100FailureTabCases),
  caseFile('gatheringD100FailedCard', gatheringD100FailedCardCases),
  caseFile('gatheringProgressiveRail', gatheringProgressiveRailCases),
  caseFile('playerGatheringSimpleDetail', playerGatheringSimpleDetailCases),
  caseFile('playerGatheringChoice', playerGatheringChoiceCases),
  caseFile('playerGatheringBiomeTerms', playerGatheringBiomeTermsCases),
  caseFile('playerGatheringProgressiveSteps', playerGatheringProgressiveStepsCases),
  caseFile('playerStageOrderReset', playerStageOrderResetCases),
  caseFile('playerGatheringRoutedProgressive', playerGatheringRoutedProgressiveCases),
  caseFile('playerGatheringOutcome', playerGatheringOutcomeCases),
  caseFile('playerGatheringOutcomeMore', playerGatheringOutcomeMoreCases),
  caseFile('playerAllOfRail', playerAllOfRailCases),
  caseFile('playerJournal', playerJournalCases),
  caseFile('playerJournalIterative', playerJournalIterativeCases),
  caseFile('playerJournalIterativeSupply', playerJournalIterativeSupplyCases),
  caseFile('playerBack', playerBackCases),
  caseFile('playerCraftingFilters', playerCraftingFiltersCases),
  caseFile('playerCraftingScopes', playerCraftingScopesCases),
  caseFile('playerCraftingCollections', playerCraftingCollectionsCases),
  caseFile('playerCraftingWorkshop', playerCraftingWorkshopCases),
  caseFile('playerRecentCrafts', playerRecentCraftsCases),
  caseFile('coverageMatrix', coverageMatrixCases),
  caseFile('canvasInteractables', canvasInteractablesCases),
  caseFile('managerRecipePreview', managerRecipePreviewCases),
  caseFile('managerRecipeRoster', managerRecipeRosterCases),
  caseFile('managerRecipeTools', managerRecipeToolsCases),
  caseFile('managerRecipeAllOf', managerRecipeAllOfCases),
  caseFile('managerRecipeDisclosure', managerRecipeDisclosureCases),
  caseFile('playerItemDetails', playerItemDetailsCases),
]);

export const VIEW_LAB_CASES = Object.freeze(VIEW_LAB_CASE_FILES.flatMap(({ cases }) => cases));

/** Normalize a changed-file path to repository-relative POSIX form. */
export function normalizePath(filePath) {
  return String(filePath ?? '')
    .trim()
    .replaceAll('\\', '/')
    .replace(/^\.\//, '');
}

/**
 * A changed set in normalized form, each module-sheet partial standing as `styles/fabricate.css`
 * by pattern (so a deleted or renamed one still maps), without repeats.
 */
function logicalPaths(files) {
  return [...new Set(files.map((file) => logicalStylesheetPath(normalizePath(file))))];
}

/** Whether one path is the Primitive Lab's page or under its directory. */
export function isPrimitiveLabPath(filePath) {
  return PRIMITIVE_LAB_PATTERN.test(normalizePath(filePath));
}

/** Whether one path can change what a window looks like. */
export function isUiFile(filePath) {
  return UI_PATH_PATTERN.test(normalizePath(filePath)) && !isPrimitiveLabPath(filePath);
}

/**
 * Whether a changed set requires screenshot evidence at all. A `lang/`-only change does not — but a
 * `lang/` change alongside a render file does, which is why this tests the whole set.
 */
export function hasUiChanges(files = []) {
  const normalized = logicalPaths(files);
  if (normalized.some((file) => isUiFile(file) || file === LAYOUT_ASSERTION_PATH)) {
    return true;
  }
  return false;
}

/**
 * Fabricate warnings that describe the lab's environment rather than a defect in what it renders.
 */
export const TOLERATED_WARNINGS = [
  // The `1.30.0` world-scope migration's own completion notice
  // (`src/systems/worldScopeEntityNotice.js`), reporting what it created and merged.
  /Fabricate gave this world one shared record per component, essence and tool/,
  // The Valid Id Basis fail-safe declining to prune. This is the safety behaviour working: the two
  // component-keyed passes are withheld and, as the message says itself, nothing is removed.
  /Startup cleanup skipped: the ids it would prune against are not known to be complete/,
];

/**
 * Split a render's console errors into the ones a case declared it would produce and the ones it
 * did not.
 */
export function partitionConsoleErrors(messages = [], allowed = []) {
  const patterns = [...allowed].map((pattern) => ({
    label: String(pattern),
    matcher: pattern.global
      ? new RegExp(pattern.source, pattern.flags.replaceAll('g', ''))
      : pattern,
  }));
  const matchedPatterns = new Set();
  const unmatched = [];
  for (const message of messages) {
    const text = String(message);
    const index = patterns.findIndex(({ matcher }) => matcher.test(text));
    if (index === -1) unmatched.push(text);
    else matchedPatterns.add(index);
  }
  return {
    unmatched,
    unusedAllowances: patterns
      .filter((_, index) => !matchedPatterns.has(index))
      .map(({ label }) => label),
  };
}

export const caseIds = Object.freeze(VIEW_LAB_CASES.map((viewCase) => viewCase.id));

/**
 * @param {string} id Case id.
 * @returns {object|null} The case, or null.
 */
export function getCaseById(id) {
  return VIEW_LAB_CASES.find((viewCase) => viewCase.id === id) ?? null;
}

/**
 * Resolve a case's human-facing label. Wired into the S3 publish path so the PR body's alt text
 * comes from this registry rather than from the legacy `VIEW_RECIPES` table.
 */
export function labelForCaseId(id) {
  return getCaseById(id)?.label ?? null;
}

/**
 * The sentence a published frame carries beneath it, or the empty string for a frame that needs
 * none.
 */
export function evidenceNoteForCaseId(id) {
  const query = getCaseById(id)?.query ?? {};
  const standIn = query.downtimeProvider === '1' || query.playerProvider === '1';
  return standIn ? STAND_IN_COMPANION_NOTE : '';
}

/** What that note says, verbatim. */
export const STAND_IN_COMPANION_NOTE =
  'The companion tabs in this frame come from a stand-in registered by `tests/view-lab/mount.js` so that Core can photograph its own companion seam. They are not a shipped Fabricate surface and appear in neither the free module nor Fabricate Premium.';

export function fallbackCase() {
  return getCaseById(FALLBACK_CASE_ID);
}

/** The query a case's frame is mounted with: its own, plus its palette, id and capture geometry. */
export function labQueryFor(viewCase) {
  return {
    ...viewCase.query,
    ...(viewCase.theme && { theme: viewCase.theme }),
    case: viewCase.id,
    ...(viewCase.position && {
      w: String(viewCase.position.width),
      h: String(viewCase.position.height),
    }),
  };
}

// Surface coverage — what a change the registry cannot attribute captures.

/**
 * The surface a case photographs — the screen you can navigate to, as distinct from the state you
 * can drive that screen into. A case with no screen of its own, such as a specimen, is its own
 * surface, and its palette variants share its key: a palette is not a surface.
 */
export function labSurfaceKey(viewCase) {
  const surface = canvasSurfaceOf(viewCase);
  const theme = viewCase.query?.colorScheme ?? DEFAULT_COLOR_SCHEME;
  return `${viewCase.app}|${surface || viewCase.baseCaseId || viewCase.id}|${theme}`;
}

/** The route-or-tab half of the surface key, per window family. */
function canvasSurfaceOf(viewCase) {
  if (viewCase.app === MANAGER) return viewCase.expectView;
  if (rendersInCanvasWindow(viewCase)) return SINGLE_SCREEN_SURFACE;
  return viewCase.query?.tab;
}

/** The surface term for a window that has exactly one screen. */
const SINGLE_SCREEN_SURFACE = 'window';

/**
 * Which of two cases is the better photograph of its surface, rather than of a state that surface
 * can be driven into. Lower sorts first.
 */
export function compareSurfaceRepresentative(a, b) {
  const offDefault = (viewCase) => {
    const position = DEFAULT_POSITION[viewCase.app];
    return position &&
      viewCase.position?.width === position.width &&
      viewCase.position?.height === position.height
      ? 0
      : 1;
  };
  const dialogOpen = (viewCase) => (viewCase.query?.dialog ? 1 : 0);
  return (
    offDefault(a) - offDefault(b) ||
    dialogOpen(a) - dialogOpen(b) ||
    (a.steps?.length ?? 0) - (b.steps?.length ?? 0)
  );
}

/** One publishable case per surface, in registry order. */
function chooseSurfaceRepresentatives() {
  const order = new Map(VIEW_LAB_CASES.map((viewCase, index) => [viewCase.id, index]));
  const bySurface = new Map();
  for (const viewCase of publishableCases()) {
    const key = labSurfaceKey(viewCase);
    const held = bySurface.get(key);
    if (!held || compareSurfaceRepresentative(viewCase, held) < 0) bySurface.set(key, viewCase);
  }
  return [...bySurface.values()].sort((a, b) => order.get(a.id) - order.get(b.id));
}

/**
 * One frame of every surface the lab renders: the capture a change whose reach cannot be attributed
 * selects.
 */
export const LAB_SURFACE_CASES = Object.freeze(chooseSurfaceRepresentatives());

/** @type {readonly string[]} */
export const LAB_SURFACE_CASE_IDS = Object.freeze(LAB_SURFACE_CASES.map((viewCase) => viewCase.id));

/**
 * Ids plus each one's palette variants, which render what their base renders. Surface
 * coverage is never passed through this: a palette is not a surface.
 */
function withThemeVariantIds(ids) {
  for (const viewCase of VIEW_LAB_CASES) if (ids.has(viewCase.baseCaseId)) ids.add(viewCase.id);
  return ids;
}

/** Add every case whose own `sourceMatches` names one file. */
function addCasesNaming(file, selected) {
  for (const viewCase of VIEW_LAB_CASES) {
    if (viewCase.sourceMatches.some((pattern) => pattern.test(file))) selected.add(viewCase.id);
  }
}

/** The cases a set of render files selects, by the `sourceMatches` patterns each case declares. */
function selectRenderFileCases(renderFiles) {
  const selected = new Set();
  let sawBroadSignal = false;
  for (const file of renderFiles) {
    if (BROAD_SIGNAL_PATTERN.test(file)) {
      sawBroadSignal = true;
      for (const id of BROAD_SIGNAL_CASE_OVERRIDES[file] ?? []) selected.add(id);
      continue;
    }
    addCasesNaming(file, selected);
  }

  withThemeVariantIds(selected);
  if (sawBroadSignal) for (const id of REPRESENTATIVE_CASE_IDS) selected.add(id);
  return selected;
}

/**
 * The cases a set of files that are neither render files nor lab inputs selects:
 * exactly those whose `sourceMatches` name one. No render-file heuristic applies — no broad
 * signal, no surface coverage, no fallback — so a file no case names selects nothing.
 */
function selectNamedCases(files) {
  const selected = new Set();
  for (const file of files) addCasesNaming(file, selected);
  return withThemeVariantIds(selected);
}

// Diff-aware selection, for the lab inputs whose diff can be attributed.

/** `  managerCase({` / `  playerCase({` — an element of the array, at Prettier's two-space indent. */
const CASE_OPEN_PATTERN = /^ {2}[A-Za-z]\w*\(\{$/;
/** The line that closes such an element. */
const CASE_CLOSE_LINE = '  }),';
/** A case's own id line, four spaces in. */
const CASE_ID_PATTERN = /^ {4}id: '([^']+)',$/;
const ARRAY_OPEN_PREFIX = 'export const CASES = Object.freeze([';
const ARRAY_CLOSE_LINE = ']);';
/** `@@ -old,count +new,count @@`, matched for its shape alone. */
const HUNK_HEADER_PATTERN = /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/;
/** A line that cannot change a rendered frame: blank, a `//` comment, or inside a block comment. */
const INERT_LINE_PATTERN = /^\s*(\/\/|\/?\*)/;

/** Memoize a zero-argument function, including a null result. */
function memoized(compute) {
  let cell = null;
  return () => {
    cell ??= { value: compute() };
    return cell.value;
  };
}

/** One file's source, by line. */
function readSourceLines(fileUrl) {
  try {
    return readFileSync(fileURLToPath(fileUrl), 'utf8').split('\n');
  } catch {
    return [];
  }
}

const labActorSourceLines = memoized(() =>
  readSourceLines(new URL(`../../${LAB_ACTORS_PATH}`, import.meta.url))
);
const mountSourceLines = memoized(() =>
  readSourceLines(new URL(`../../${LAB_MOUNT_PATH}`, import.meta.url))
);
const runStateSourceLines = memoized(() =>
  readSourceLines(new URL(`../../${LAB_RUN_STATES_PATH}`, import.meta.url))
);
const broadSignalSourceLines = memoized(() =>
  readSourceLines(new URL(`../../${BROAD_SIGNALS_PATH}`, import.meta.url))
);

/** One case file's `CASES` array body, with the file line number its first line has. */
function caseArrayBody(sourceLines) {
  const start = sourceLines.findIndex((line) => line.startsWith(ARRAY_OPEN_PREFIX));
  if (start === -1) return null;
  const end = sourceLines.indexOf(ARRAY_CLOSE_LINE, start);
  if (end === -1) return null;
  return { firstLineNumber: start + 2, lines: sourceLines.slice(start + 1, end) };
}

/** The 1-based, inclusive line span of every case literal in the array, keyed by case id. */
function parseCaseLineRegions(sourceLines) {
  const body = caseArrayBody(sourceLines);
  if (!body) return null;

  const regions = [];
  let open = null;
  for (const [offset, line] of body.lines.entries()) {
    const lineNumber = body.firstLineNumber + offset;
    if (open === null) {
      if (CASE_OPEN_PATTERN.test(line)) open = { key: null, start: lineNumber };
      continue;
    }
    open.key ??= line.match(CASE_ID_PATTERN)?.[1] ?? null;
    if (line !== CASE_CLOSE_LINE) continue;
    regions.push({ key: open.key, start: open.start, end: lineNumber });
    open = null;
  }

  if (open || regions.length === 0) return null;
  if (regions.some((region) => !caseIds.includes(region.key))) return null;
  return regions;
}

/**
 * One attribution entry per case file: its own source, parsed into its own case regions, so a
 * patch is answered against the file it actually names.
 */
const CASE_FILE_INPUTS = Object.freeze(
  VIEW_LAB_CASE_FILES.map(({ path }) => {
    const sourceLines = memoized(() => readSourceLines(new URL(`../../${path}`, import.meta.url)));
    return Object.freeze({
      path,
      sourceLines,
      regions: memoized(() => parseCaseLineRegions(sourceLines())),
      attributesByCase: true,
    });
  })
);

/**
 * @param {object} viewCase A case.
 * @returns {boolean} True when it can render a component stack an actor holds.
 */
function rendersOwnedComponents(viewCase) {
  return viewCase.app === PLAYER;
}

/**
 * @param {object} viewCase A case.
 * @returns {boolean} True when it photographs the player window rather than the Manager.
 */
function rendersInPlayerWindow(viewCase) {
  return viewCase.app === PLAYER;
}

/**
 * @param {object} viewCase A case.
 * @returns {boolean} True when it photographs one of the three GM canvas windows.
 */
function rendersInCanvasWindow(viewCase) {
  return CANVAS_APPS.includes(viewCase.app);
}

/** The render files that read an actor's owned recipe-item copies or learned recipes. */
export const ACTOR_KNOWLEDGE_RENDER_FILES = Object.freeze([
  'src/ui/svelte/apps/manager/KnowledgeView.svelte',
  'src/ui/svelte/apps/manager/BooksScrollsView.svelte',
  'src/ui/svelte/apps/manager/ItemPageInspector.svelte',
  'src/ui/svelte/apps/manager/recipe-item/RecipeItemEditorTabs.svelte',
]);

/**
 * @param {object} viewCase A case.
 * @returns {boolean} True when it can render an owned book, scroll or learned recipe.
 */
function rendersOwnedKnowledge(viewCase) {
  if (viewCase.app === PLAYER) return true;
  return viewCase.sourceMatches.some((pattern) =>
    ACTOR_KNOWLEDGE_RENDER_FILES.some((file) => pattern.test(file))
  );
}

/**
 * The four per-actor fixture tables in `labActors.js`, each with the predicate deciding which
 * frames can render what it feeds.
 */
const LAB_ACTOR_FIXTURE_TABLES = Object.freeze({
  INVENTORIES: rendersOwnedComponents,
  BROKEN_STACKS: rendersOwnedComponents,
  RECIPE_ITEM_COPIES: rendersOwnedKnowledge,
  LEARNED_RECIPES: rendersOwnedKnowledge,
});

/**
 * The line OPENING a top-level fixture table. A legitimate opener ends in `{` — `const NAME = {` or
 * `const NAME = Object.freeze({` — because the table's entries are on the lines that follow it.
 */
const TABLE_OPEN_PATTERN = /\{$/;

/** The line closing a top-level fixture table: `};`, or `});` for an `Object.freeze` wrapper. */
const TABLE_CLOSE_PATTERN = /^\}\)?;$/;

/** The 1-based, inclusive span of each fixture table in `labActors.js`. */
export function parseLabActorTableRegions(sourceLines) {
  const regions = [];
  for (const key of Object.keys(LAB_ACTOR_FIXTURE_TABLES)) {
    const start = sourceLines.findIndex((line) => line.startsWith(`const ${key} = `));
    if (start === -1) return null;
    if (!TABLE_OPEN_PATTERN.test(sourceLines[start])) return null;
    const end = sourceLines.findIndex(
      (line, index) => index > start && TABLE_CLOSE_PATTERN.test(line)
    );
    if (end === -1) return null;
    regions.push({ key, start: start + 1, end: end + 1 });
  }

  // Sorted rather than assumed to be in file order: the loop above walks `LAB_ACTOR_FIXTURE_TABLES`
  // in key order, which states which frames read each table and says nothing about where the
  // fixture happens to declare them.
  const ordered = [...regions].sort((left, right) => left.start - right.start);
  if (ordered.some((region, index) => index > 0 && region.start <= ordered[index - 1].end)) {
    return null;
  }
  return regions;
}

const labActorLineRegions = memoized(() => parseLabActorTableRegions(labActorSourceLines()));

/**
 * The regions of `tests/view-lab/mount.js` whose readership is narrower than the whole corpus, each
 * with the predicate deciding which frames read what that region produces.
 */
const MOUNT_REGIONS = Object.freeze({
  'player-extension-params': rendersInPlayerWindow,
  // The `canvasStation` param: only the frames that name a station read it.
  'player-canvas-station': (viewCase) => Boolean(viewCase.query?.canvasStation),
  'lab-player-provider': rendersInPlayerWindow,
  'player-settle-stores': rendersInPlayerWindow,
  'mount-player-app': rendersInPlayerWindow,
  'canvas-mount-params': rendersInCanvasWindow,
  'mount-canvas-app': rendersInCanvasWindow,
  'lab-specimens': (viewCase) => Boolean(viewCase.query?.specimen),
});

/** The line opening a marked region: `// view-lab-region:<key>`, at any indent. */
const MOUNT_REGION_OPEN_PREFIX = '// view-lab-region:';

/** The line closing one: `// view-lab-region:end`. */
const MOUNT_REGION_CLOSE = `${MOUNT_REGION_OPEN_PREFIX}end`;

/** The 1-based, inclusive span of each marked region in `tests/view-lab/mount.js`. */
export function parseMountRegions(sourceLines) {
  const regions = [];
  let open = null;
  for (const [offset, line] of sourceLines.entries()) {
    const text = line.trim();
    if (!text.startsWith(MOUNT_REGION_OPEN_PREFIX)) continue;
    if (text === MOUNT_REGION_CLOSE) {
      if (!open) return null;
      regions.push({ ...open, end: offset + 1 });
      open = null;
      continue;
    }
    // A nested opener, or a key nothing in the table knows how to answer for.
    if (open) return null;
    const key = text.slice(MOUNT_REGION_OPEN_PREFIX.length);
    if (!Object.hasOwn(MOUNT_REGIONS, key)) return null;
    open = { key, start: offset + 1 };
  }

  if (open) return null;
  const keys = regions.map((region) => region.key);
  if (keys.length !== new Set(keys).size) return null;
  if (Object.keys(MOUNT_REGIONS).some((key) => !keys.includes(key))) return null;
  return regions;
}

const mountLineRegions = memoized(() => parseMountRegions(mountSourceLines()));

/**
 * The two tables in `labRunStates.js` keyed by run state: the run each state selects, and the
 * factory that builds it. Each is the lines between `open` and `close`, searched from `within`.
 */
const RUN_STATE_TABLES = Object.freeze([
  Object.freeze({
    within: 'export const LAB_JOURNAL_CASE_STATE_RUN_IDS = Object.freeze({',
    open: 'export const LAB_JOURNAL_CASE_STATE_RUN_IDS = Object.freeze({',
    close: '});',
    indent: 2,
  }),
  Object.freeze({
    within: 'function journalCaseFactories(context) {',
    open: '  return {',
    close: '  };',
    indent: 4,
  }),
]);

/** A table entry's opening line, after its indent: `'state':` or `state:`. */
const RUN_STATE_KEY_PATTERN = /^(?:'([^']+)'|([A-Za-z_$][\w$]*)):/;

/** A state named alone on a line of a spread list, as the history states are. */
const RUN_STATE_LIST_ENTRY_PATTERN = /^\s+'([^']+)',$/;

/** A bracket that closes an entry when it sits at the entry's own indent. */
const RUN_STATE_CLOSE_PATTERN = /^[)\]}]/;

/** The 0-based bounds of one run-state table, or null when the file no longer carries it. */
function runStateTableSpan(sourceLines, { within, open, close }) {
  const from = sourceLines.indexOf(within);
  const start = from === -1 ? -1 : sourceLines.indexOf(open, from);
  const end = start === -1 ? -1 : sourceLines.indexOf(close, start + 1);
  return end === -1 ? null : { start, end };
}

/** The state a line at the entry indent opens, or null. */
function runStateKeyAt(line, indent) {
  if (!line.startsWith(' '.repeat(indent))) return null;
  const keyed = RUN_STATE_KEY_PATTERN.exec(line.slice(indent));
  return keyed ? (keyed[1] ?? keyed[2]) : null;
}

/** Fold one table line into the walk: extend, close or open an entry, or record a listed state. */
function consumeRunStateLine(walk, line, lineNumber, indent) {
  if (line.startsWith(' '.repeat(indent + 1))) {
    const listed = walk.entry ? null : RUN_STATE_LIST_ENTRY_PATTERN.exec(line);
    if (walk.entry) walk.entry.end = lineNumber;
    if (listed) walk.regions.push({ key: listed[1], start: lineNumber, end: lineNumber });
    return;
  }
  // A bracket at the entry's own indent closes it; anything else there — a comment, a spread —
  // ends it without belonging to it.
  if (walk.entry && RUN_STATE_CLOSE_PATTERN.test(line.slice(indent))) {
    walk.entry.end = lineNumber;
    walk.entry = null;
    return;
  }
  const key = runStateKeyAt(line, indent);
  walk.entry = key ? { key, start: lineNumber, end: lineNumber } : null;
  if (walk.entry) walk.regions.push(walk.entry);
}

/** The 1-based, inclusive span of every entry in one run-state table, keyed by state. */
function runStateTableRegions(sourceLines, table) {
  const span = runStateTableSpan(sourceLines, table);
  if (!span) return null;
  const walk = { regions: [], entry: null };
  for (let index = span.start + 1; index < span.end; index += 1) {
    consumeRunStateLine(walk, sourceLines[index], index + 1, table.indent);
  }
  return walk.regions;
}

/**
 * The 1-based, inclusive span of every run state's entry in `labRunStates.js`, in both tables. A
 * factory for a state the run table does not name is a misparse, so the whole file widens.
 */
export function parseRunStateRegions(sourceLines) {
  const [runIds, factories] = RUN_STATE_TABLES.map((table) =>
    runStateTableRegions(sourceLines, table)
  );
  if (!runIds?.length || !factories?.length) return null;
  const states = runIds.map((region) => region.key);
  if (states.length !== new Set(states).size) return null;
  if (factories.some((region) => !states.includes(region.key))) return null;
  return [...runIds, ...factories];
}

const runStateLineRegions = memoized(() => parseRunStateRegions(runStateSourceLines()));

/**
 * @param {string} state A run state `labRunStates.js` defines.
 * @returns {Function} The predicate accepting the cases whose query selects it.
 */
const rendersRunState = (state) => (viewCase) => viewCase.query?.journalCaseState === state;

const OVERRIDES_OPEN_LINE = 'export const BROAD_SIGNAL_CASE_OVERRIDES = Object.freeze({';
const OVERRIDES_CLOSE_LINE = '});';

/** Every shape a line inside `BROAD_SIGNAL_CASE_OVERRIDES` may take at Prettier's indents. */
const OVERRIDE_LINE_SHAPES = Object.freeze([
  ['open', /^ {2}'(?<key>[^']+)': Object\.freeze\(\[$/],
  ['entry', /^ {2}'(?<key>[^']+)': Object\.freeze\(\['(?<id>[^']+)'\]\),$/],
  ['id', /^ {4}'(?<id>[^']+)',$/],
  ['close', /^ {2}\]\),$/],
  ['inert', /^\s*(?:\/\/.*)?$/],
]);

/** The kinds that open, close or are a whole entry, rather than sit inside one. */
const OVERRIDE_ENTRY_BOUNDS = new Set(['open', 'entry', 'close']);

/** One table line's shape, or null when the line is outside the table's grammar. */
function overrideLineShape(line) {
  for (const [kind, pattern] of OVERRIDE_LINE_SHAPES) {
    const match = pattern.exec(line);
    if (match) return { kind, ...match.groups };
  }
  return null;
}

/** The 0-based lines opening and closing the table, or null when either is missing. */
function overrideTableSpan(sourceLines) {
  const open = sourceLines.indexOf(OVERRIDES_OPEN_LINE);
  const close = open === -1 ? -1 : sourceLines.indexOf(OVERRIDES_CLOSE_LINE, open + 1);
  return close === -1 ? null : { open, close };
}

/** Fold one table line into the walk; false when it breaks the grammar. */
function consumeOverrideLine(walk, shape, lineNumber) {
  if (shape.kind === 'inert') return true;
  if (shape.kind === 'id' || shape.kind === 'close') {
    if (!walk.open) return false;
    if (shape.kind === 'id') {
      walk.open.ids.push(shape.id);
    } else {
      walk.open.end = lineNumber;
      walk.open = null;
    }
    return true;
  }
  if (walk.open) return false;
  const ids = shape.id ? [shape.id] : [];
  const entry = { key: shape.key, ids, start: lineNumber, end: lineNumber };
  walk.entries.push(entry);
  if (shape.kind === 'open') walk.open = entry;
  return true;
}

/** Whether parsed entries are the table the selector loads: the same keys, order and ids. */
function agreesWithOverrideTable(entries) {
  const keys = Object.keys(BROAD_SIGNAL_CASE_OVERRIDES);
  return (
    entries.length === keys.length &&
    entries.every(
      ({ key, ids }, index) =>
        key === keys[index] && ids.join('\n') === BROAD_SIGNAL_CASE_OVERRIDES[key].join('\n')
    )
  );
}

/**
 * The 1-based, inclusive span of every entry in `BROAD_SIGNAL_CASE_OVERRIDES`, keyed by its file.
 * Null unless every line fits the grammar and the parse equals the loaded table, so an entry the
 * parser cannot read widens rather than selecting less.
 */
export function parseBroadSignalOverrideRegions(sourceLines) {
  const span = overrideTableSpan(sourceLines);
  if (!span) return null;
  const walk = { entries: [], open: null };
  for (let index = span.open + 1; index < span.close; index += 1) {
    const shape = overrideLineShape(sourceLines[index]);
    if (!shape || !consumeOverrideLine(walk, shape, index + 1)) return null;
  }
  if (walk.open || !agreesWithOverrideTable(walk.entries)) return null;
  return walk.entries.map(({ key, start, end }) => ({ key, start, end }));
}

const broadSignalRegions = memoized(() =>
  parseBroadSignalOverrideRegions(broadSignalSourceLines())
);

/**
 * A broad signal's selection for some override ids, as `selectRenderFileCases` makes it: each id
 * with its palette variants, and the representative pair without theirs.
 */
const selectsOverrideIds = (ids) => (viewCase) =>
  ids.includes(viewCase.id) ||
  ids.includes(viewCase.baseCaseId) ||
  REPRESENTATIVE_CASE_IDS.includes(viewCase.id);

/**
 * @param {string} text A source line.
 * @returns {boolean} True when changing it cannot change a rendered frame.
 */
export function isInertSourceLine(text) {
  return text.trim() === '' || INERT_LINE_PATTERN.test(text);
}

/**
 * @param {string} patch A unified diff.
 * @returns {string[]} Its lines, without the trailing blank a final newline produces.
 */
export function patchLines(patch) {
  const lines = patch.split('\n');
  while (lines.length > 0 && lines.at(-1) === '') lines.pop();
  return lines;
}

/** Split a unified diff into hunks, each reduced to its body. */
function parseHunks(patch) {
  const hunks = [];
  let body = null;
  for (const raw of patchLines(patch)) {
    if (raw.startsWith('@@')) {
      if (!HUNK_HEADER_PATTERN.test(raw)) return null;
      body = [];
      hunks.push(body);
      continue;
    }
    // Anything before the first hunk header is either a `diff --git` / `index` / `---` / `+++`
    // preamble or not a diff at all.
    if (!body) return null;
    if (raw.startsWith('\\')) continue; // `\ No newline at end of file`
    // A blank context line is emitted as a bare space, but tools that strip trailing whitespace
    // turn it into an empty string; both mean "an unchanged empty line".
    const marker = raw === '' ? ' ' : raw[0];
    if (marker !== ' ' && marker !== '+' && marker !== '-') return null;
    body.push({ marker, text: raw.slice(1) });
  }
  return hunks.length > 0 ? hunks : null;
}

/** Every 0-based offset at which a sequence of lines occurs, in file order. */
function anchorOffsets(sourceLines, sequence) {
  const offsets = [];
  for (let offset = 0; offset + sequence.length <= sourceLines.length; offset += 1) {
    if (sequence.every((text, index) => sourceLines[offset + index] === text)) offsets.push(offset);
  }
  return offsets;
}

/** The regions one hunk touches, read from one candidate anchor. */
function regionsTouchedAt(hunk, offset, regions, isInert) {
  const keys = new Set();
  let unattributable = false;
  let cursor = offset + 1;
  for (const { marker, text } of hunk) {
    if (marker !== ' ' && !isInert(text)) {
      const region = regions.find((entry) => cursor >= entry.start && cursor <= entry.end);
      if (region) keys.add(region.key);
      else unattributable = true;
    }
    if (marker !== '-') cursor += 1;
  }
  return { keys, unattributable };
}

/** The regions one hunk touches, located by content. */
function regionsTouchedByHunk(hunk, sourceLines, regions, isInert) {
  const sequence = hunk.filter(({ marker }) => marker !== '-').map(({ text }) => text);
  if (sequence.length === 0) return { keys: new Set(), unattributable: true };

  const keys = new Set();
  let unattributable = false;
  let anchored = false;
  for (const offset of anchorOffsets(sourceLines, sequence)) {
    anchored = true;
    const touched = regionsTouchedAt(hunk, offset, regions, isInert);
    // A candidate that lands outside every region — a shared factory, a section banner, the
    // selection machinery itself — can move any frame, and the true edit may be that candidate, so
    // it has to widen.
    unattributable ||= touched.unattributable;
    for (const key of touched.keys) keys.add(key);
  }
  // No candidate at all: the patch describes content this checkout does not have.
  return { keys, unattributable: unattributable || !anchored };
}

/** A patch's hunks, or null when it is missing, empty or malformed. */
export function parsePatch(patch) {
  return typeof patch === 'string' && patch.trim() !== '' ? parseHunks(patch) : null;
}

/** The regions of one file a patch is confined to. */
function touchedRegionKeys(patch, readSource, readRegions) {
  return touchedHunkRegionKeys(parsePatch(patch), readSource(), readRegions());
}

/**
 * The regions a file's parsed hunks touch, or nothing located when either input is missing. Each
 * region is `{key, start, end}` over 1-based lines; `isInert` says which changed lines cannot matter.
 */
export function touchedHunkRegionKeys(
  hunks,
  sourceLines,
  regions,
  { isInert = isInertSourceLine } = {}
) {
  if (!hunks || !regions) return { keys: new Set(), unattributable: true };
  const keys = new Set();
  let unattributable = false;
  for (const hunk of hunks) {
    const touched = regionsTouchedByHunk(hunk, sourceLines, regions, isInert);
    unattributable ||= touched.unattributable;
    for (const key of touched.keys) keys.add(key);
  }
  return { keys, unattributable };
}

/** A hunk's `-` runs, each with its lines' shapes and how many kept lines precede it. */
function removedRuns(hunk) {
  const runs = [];
  let kept = 0;
  let run = null;
  for (const { marker, text } of hunk) {
    if (marker !== '-') {
      kept += 1;
      run = null;
      continue;
    }
    if (!run) {
      run = { follows: kept, shapes: [] };
      runs.push(run);
    }
    run.shapes.push(overrideLineShape(text));
  }
  return runs;
}

/** Where each run is removed — the 0-based line after it — under every anchor of the kept lines. */
function removalPoints(keptLines, runs, sourceLines) {
  const kept = keptLines.map(({ text }) => text);
  return anchorOffsets(sourceLines, kept).flatMap((offset) =>
    runs.map((run) => ({ run, point: offset + run.follows }))
  );
}

/**
 * The entry a run was removed from: the one holding the line after it. A run carrying an opener or
 * a close credits it only when that line is strictly inside, so an entry removed beside it does not.
 */
function entryAround({ run, point }, regions) {
  const kinds = run.shapes.map((shape) => shape.kind);
  if (kinds.every((kind) => kind === 'inert')) return null;
  const tail = kinds.some((kind) => OVERRIDE_ENTRY_BOUNDS.has(kind)) ? 1 : 0;
  return regions.find((region) => region.start <= point && point < region.end - tail)?.key ?? null;
}

/**
 * Take a hunk's removed table lines out before it is located, since the loaded file no longer holds
 * them, when every `-` line fits the grammar and every anchor puts each removal inside the table.
 * A run with no line after it widens the hunk alone; any other hunk is located whole. Every path
 * keeps the ids its `-` lines name.
 */
function splitOverrideRemovals(hunk, sourceLines, regions) {
  const runs = removedRuns(hunk);
  const ids = runs.flatMap((run) => run.shapes.map((shape) => shape?.id).filter(Boolean));
  const whole = { hunk, ids, keys: [], widens: false };
  if (runs.length === 0 || !regions) return whole;
  const keptLines = hunk.filter(({ marker }) => marker !== '-');
  if (runs.some((run) => run.follows === keptLines.length)) {
    return { ...whole, hunk: keptLines, widens: true };
  }
  if (runs.some((run) => run.shapes.includes(null))) return whole;

  const span = overrideTableSpan(sourceLines);
  const points = removalPoints(keptLines, runs, sourceLines);
  // The bound is inclusive at `});`: a removal just before it is the table's last line.
  if (points.length === 0 || points.some(({ point }) => point <= span.open || point > span.close)) {
    return whole;
  }
  return {
    hunk: keptLines,
    ids,
    keys: points.map((removal) => entryAround(removal, regions)).filter(Boolean),
    widens: false,
  };
}

/**
 * Widen a located selection by surface coverage when part of the change could not be attributed.
 */
function widenedByCoverage(ids, unattributable) {
  if (!unattributable) return ids;
  for (const id of LAB_SURFACE_CASE_IDS) ids.add(id);
  return ids;
}

const BROAD_SIGNAL_ATTRIBUTION = Object.freeze({
  path: BROAD_SIGNALS_PATH,
  sourceLines: broadSignalSourceLines,
  regions: broadSignalRegions,
  selectsRegion: (key) => selectsOverrideIds(BROAD_SIGNAL_CASE_OVERRIDES[key]),
  readsRemovedLines: true,
});

/**
 * Lab inputs whose blast radius is narrower than surface coverage, with the predicate — over a
 * case's own declared fields — that decides which frames can render them.
 */
const ATTRIBUTED_LAB_INPUTS = Object.freeze([
  ...CASE_FILE_INPUTS,
  // Surface coverage PLUS every case built on a world-shaping flag: a fixture edit can break the
  // premise such a case photographs, and no surface frame would notice it.
  ...LAB_FIXTURE_PREMISE_PATHS.map((path) =>
    Object.freeze({
      path,
      selects: (viewCase) =>
        LAB_SURFACE_CASE_ID_SET.has(viewCase.id) || dependsOnFixturePremise(viewCase),
    })
  ),
  Object.freeze({
    path: LAYOUT_ASSERTION_PATH,
    selects: (viewCase) => Boolean(viewCase.expectLayout),
  }),
  Object.freeze({
    path: LAB_RUN_STATES_PATH,
    sourceLines: runStateSourceLines,
    regions: runStateLineRegions,
    selectsRegion: rendersRunState,
    // Its whole output is player-only, so an edit it cannot attribute reaches every player frame.
    widensTo: rendersInPlayerWindow,
  }),
  // Surface coverage plus every frame of an `iterative-*` run state, which it builds and answers.
  Object.freeze({
    path: LAB_ITERATIVE_RUNS_PATH,
    selects: (viewCase) =>
      LAB_SURFACE_CASE_ID_SET.has(viewCase.id) ||
      String(viewCase.query?.journalCaseState).startsWith('iterative-'),
  }),
  Object.freeze({
    path: LAB_ACTORS_PATH,
    sourceLines: labActorSourceLines,
    regions: labActorLineRegions,
    selectsRegion: (table) => LAB_ACTOR_FIXTURE_TABLES[table],
  }),
  Object.freeze({
    path: LAB_MOUNT_PATH,
    sourceLines: mountSourceLines,
    regions: mountLineRegions,
    selectsRegion: (region) => MOUNT_REGIONS[region],
  }),
  Object.freeze({
    path: LAB_CANVAS_STATION_PATH,
    selects: (viewCase) => Boolean(viewCase.query?.canvasStation),
  }),
  Object.freeze({
    path: LAB_INTERACTABLES_PATH,
    selects: rendersInCanvasWindow,
  }),
  BROAD_SIGNAL_ATTRIBUTION,
]);

/**
 * @param {Function} selects A predicate over one case.
 * @returns {Set<string>} The publishable case ids it accepts.
 */
function casesSelecting(selects) {
  return new Set(
    publishableCases()
      .filter((viewCase) => selects(viewCase))
      .map((viewCase) => viewCase.id)
  );
}

const LAB_SURFACE_CASE_ID_SET = new Set(LAB_SURFACE_CASE_IDS);

/** Whether a case builds the lab world with one of the {@link WORLD_SHAPING_LAB_FLAGS}. */
function dependsOnFixturePremise(viewCase) {
  return WORLD_SHAPING_LAB_FLAGS.some((flag) => viewCase.query?.[flag]);
}

/** The cases a change to one case file selects, given the PR's patch for it. */
function casesFromCaseFilePatch(patch, attribution) {
  const { keys, unattributable } = touchedRegionKeys(
    patch,
    attribution.sourceLines,
    attribution.regions
  );
  return widenedByCoverage(withThemeVariantIds(keys), unattributable);
}

/** The cases a REGION-attributed lab input selects: the union of what each touched region feeds. */
function casesFromRegionPatch(patch, attribution) {
  const touched = touchedRegionKeys(patch, attribution.sourceLines, attribution.regions);
  return casesFromTouchedRegions(touched, attribution);
}

/** The cases a change to `broadSignals.js` selects: its kept lines by entry, and its removed ids. */
function casesFromOverridePatch(patch, attribution) {
  const sourceLines = attribution.sourceLines();
  const regions = attribution.regions();
  const hunks = parsePatch(patch);
  const splits = (hunks ?? []).map((hunk) => splitOverrideRemovals(hunk, sourceLines, regions));
  const touched = touchedHunkRegionKeys(
    hunks && splits.map((split) => split.hunk),
    sourceLines,
    regions
  );
  for (const split of splits) {
    for (const key of split.keys) touched.keys.add(key);
    touched.unattributable ||= split.widens;
  }

  const ids = casesFromTouchedRegions(touched, attribution);
  const removedIds = splits.flatMap((split) => split.ids);
  if (removedIds.length > 0) {
    for (const id of casesSelecting(selectsOverrideIds(removedIds))) ids.add(id);
  }
  return ids;
}

/** What a `broadSignals.js` patch selects when read against these lines of it, in no order. */
export function casesFromBroadSignalPatch(patch, sourceLines) {
  return casesFromOverridePatch(patch, {
    ...BROAD_SIGNAL_ATTRIBUTION,
    sourceLines: () => sourceLines,
    regions: () => parseBroadSignalOverrideRegions(sourceLines),
  });
}

/** What each touched region feeds, widened when part of the patch could not be attributed. */
function casesFromTouchedRegions({ keys, unattributable }, attribution) {
  const ids = new Set();
  for (const key of keys) {
    for (const id of casesSelecting(attribution.selectsRegion(key))) ids.add(id);
  }
  if (unattributable && attribution.widensTo) {
    for (const id of casesSelecting(attribution.widensTo)) ids.add(id);
    return ids;
  }
  return widenedByCoverage(ids, unattributable);
}

/** The cases one lab input selects. */
function selectLabInputCases(file, patchByPath) {
  const attribution = ATTRIBUTED_LAB_INPUTS.find((entry) => entry.path === file);
  // The default, and the fail-safe: an input nobody has attributed — a new file under
  // `tests/view-lab/`, the fixture assembler, the Foundry shim, this index, a shared seam under
  // `view-lab-cases/` — reaches further than this registry can say, and resolves to surface
  // coverage. The Primitive Lab never reaches here: it is not a lab input.
  if (!attribution) return new Set(LAB_SURFACE_CASE_IDS);
  if (attribution.attributesByCase) {
    return casesFromCaseFilePatch(patchByPath.get(file), attribution);
  }
  if (attribution.readsRemovedLines) {
    return casesFromOverridePatch(patchByPath.get(file), attribution);
  }
  if (attribution.regions) return casesFromRegionPatch(patchByPath.get(file), attribution);
  return casesSelecting(attribution.selects);
}

/** The union of what every lab input in a changed set selects. */
function selectAllLabInputCases(labInputs, patchByPath) {
  const selected = new Set();
  for (const file of labInputs) {
    for (const id of selectLabInputCases(file, patchByPath)) selected.add(id);
  }
  return selected;
}

/**
 * @param {object|undefined} patches Patches keyed by path, as the caller supplied them.
 * @returns {Map<string, string>} The same, keyed by normalized path.
 */
function normalizePatches(patches) {
  const byPath = new Map();
  for (const [path, patch] of Object.entries(patches ?? {})) byPath.set(normalizePath(path), patch);
  return byPath;
}

/** Whether one path is an input of the lab itself rather than of the product it renders. */
export function isLabInput(file) {
  const normalized = normalizePath(file);
  return LAB_INFRASTRUCTURE_PATTERN.test(normalized) && !isPrimitiveLabPath(normalized);
}

/**
 * Whether the capture renders and publishes a changed set's frames: when it arms
 * `check-screenshots`, or when a case names one of its non-render files. A change to
 * the lab's own inputs alone is verified but not rendered.
 */
export function rendersCapture(files = []) {
  if (hasUiChanges(files)) return true;
  const productFiles = logicalPaths(files).filter((file) => !isLabInput(file));
  return mapChangedFilesToCases(productFiles).length > 0;
}

/** The render-file and lab-input selection, with the fallback frame when it found none. */
function selectRenderAndLabCases(renderFiles, labInputs, patches) {
  // A union at every level, never a replacement. Five levels carry it — one candidate anchor, a
  // hunk's candidates, a patch's hunks, an input's patch, and a change's inputs — and this is the
  // last of them.
  const selected = selectRenderFileCases(renderFiles);
  for (const id of selectAllLabInputCases(labInputs, normalizePatches(patches))) selected.add(id);
  if (selected.size === 0) selected.add(FALLBACK_CASE_ID);
  return selected;
}

/** Map a changed-file set onto the cases that should be captured. */
export function mapChangedFilesToCases(files = [], { patches } = {}) {
  const normalized = logicalPaths(files).filter(Boolean);
  const labInputs = normalized.filter(isLabInput);
  // Disjoint from `labInputs` so each path is attributed exactly once: `tests/view-lab/cascade.css`
  // is both a lab input and a `.css` file, and it is the lab input rule that governs it.
  const renderFiles = normalized.filter((file) => isUiFile(file) && !isLabInput(file));
  const otherFiles = normalized.filter((file) => !isUiFile(file) && !isLabInput(file));

  const selected = selectNamedCases(otherFiles);
  if (labInputs.length > 0 || renderFiles.length > 0) {
    for (const id of selectRenderAndLabCases(renderFiles, labInputs, patches)) selected.add(id);
  }

  return VIEW_LAB_CASES.filter((viewCase) => selected.has(viewCase.id) && viewCase.publish);
}

/**
 * The cases a change names directly: those whose own `sourceMatches` name a changed
 * product file, or whose literal a case-file patch touches. A subset of
 * {@link mapChangedFilesToCases} without theme variants, broad-signal, coverage or fallback ids.
 */
export function primaryCaseIds(files = [], { patches } = {}) {
  const patchByPath = normalizePatches(patches);
  const named = new Set();
  for (const file of logicalPaths(files)) {
    if (!file) continue;
    if (!isLabInput(file)) {
      if (!(isUiFile(file) && BROAD_SIGNAL_PATTERN.test(file))) addCasesNaming(file, named);
      continue;
    }
    const input = CASE_FILE_INPUTS.find((entry) => entry.path === file);
    if (!input) continue;
    const touched = touchedRegionKeys(patchByPath.get(file), input.sourceLines, input.regions);
    for (const id of touched.keys) named.add(id);
  }
  return mapChangedFilesToCases(files, { patches })
    .filter((viewCase) => named.has(viewCase.id) && !viewCase.baseCaseId)
    .map((viewCase) => viewCase.id);
}

/** Every case that publishes, for a full capture run. */
export function publishableCases() {
  return VIEW_LAB_CASES.filter((viewCase) => viewCase.publish);
}

export {
  BROAD_SIGNAL_CASE_OVERRIDES,
  BROAD_SIGNAL_PATTERN,
} from './view-lab-cases/broadSignals.js';
