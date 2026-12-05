/**
 * Pins every `ratchet-exempt(design-system)` marker under `src/` and `styles/` by reason and count.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { RULED_KINDS } from '../../scripts/lib/viewLabComputedCensus.js';
import { byCodePoint } from '../helpers/codePointOrder.js';
import {
  DESIGN_SYSTEM_FAMILY,
  MODULE_CORPUS,
  STYLE_CORPUS,
  workingTree,
} from '../helpers/designSystemRatchet.js';
import { parseMarkers } from '../helpers/mergeBaseRatchet.js';

const PORTRAIT = "an actor portrait, the portrait ladder's 32 single mark, not a control";
const STEPPER_LABELS =
  'the spread is `stepperLabels`, the Stepper names the shared derivation requires, moved from ' +
  'GatheringTaskEditView';
const OWN_REST = "the spread is this primitive's own rest, forwarded to the root it composes";

/** Each reviewed reason, and how many of its markers each file states. */
const ALLOWLIST = Object.freeze([
  [
    'a composition of the existing InspectorCard member for exactly the gathering task and event ' +
      'inspectors (issue 1851); it adds no vocabulary of its own, so it is not a primitive candidate.',
    { 'src/ui/svelte/apps/manager/environment/EnvironmentUsageCard.svelte': 1 },
  ],
  [
    "the spread carries exactly one `data-*` hook, the subject's `cardAttr` from the frozen HOOKS " +
      'table, and nothing else.',
    { 'src/ui/svelte/apps/manager/environment/EnvironmentUsageCard.svelte': 1 },
  ],
  [
    'registers an existing two-importer component in the primitive register at `target`; it is not ' +
      'a promotion into a primitive directory',
    { 'src/ui/svelte/apps/manager/components/EssenceQuantityCard.svelte': 1 },
  ],
  [
    PORTRAIT,
    {
      'src/ui/svelte/apps/crafting/ComponentSourcesBar.svelte': 2,
      'src/ui/svelte/apps/manager/PartyTravelActorPanel.svelte': 1,
      'styles/fabricate.css': 1,
    },
  ],
  ['a list row in its 11px panel takes the row rung', { 'styles/fabricate.css': 1 }],
  [
    "the remove overlay covering a 32 portrait tile, drawn at the tile's 9 so no corner of the " +
      'portrait shows past it',
    { 'src/ui/svelte/apps/crafting/ComponentSourcesBar.svelte': 1 },
  ],
  [
    "a tile, not a control: the portrait ladder's 32, the slot PartyTravelActorPanel fills with " +
      'an actor portrait on link',
    { 'src/ui/svelte/components/EmptyState.svelte': 1 },
  ],
  [
    "a 14px inline mark inside a 20px text pill, not a record tile; the art ladder's 22 would " +
      'grow every pill',
    { 'src/ui/svelte/apps/inventory/detail/salvage/SalvageRollSummary.svelte': 1 },
  ],
  [
    "a 14px inline mark inside a 24px yield chip, not a record tile; the art ladder's 22 would " +
      'grow every chip',
    { 'src/ui/svelte/components/OutcomeLadder.svelte': 1 },
  ],
  [
    "a 124px preview of the GM's colour and icon choice, not a record tile; the art ladder's 38 " +
      'would shrink it to a speck',
    { 'src/ui/svelte/apps/manager/essences/EssenceIdentityTab.svelte': 1 },
  ],
  [
    "a 150px preview of the GM's colour and icon choice, not a record tile; the art ladder's 38 " +
      'would shrink it to a speck',
    { 'src/ui/svelte/apps/manager/scoped/WorldEssenceEntryPage.svelte': 1 },
  ],
  [
    "the specimen's own 56px tap target, not a record tile",
    { 'src/ui/svelte/components/SlotTile.svelte': 1 },
  ],
  [
    'library §12 "Routed by ingredients" draws Assign as a dashed 22px button, a rung Button does ' +
      'not publish',
    { 'src/ui/svelte/components/RouteSources.svelte': 1 },
  ],
  [
    "the compact search's 32, the one exception to the retired 32 the geometry requirement names",
    { 'styles/fabricate.css': 1 },
  ],
  [
    "the compact search's ruled box, 34 at radius 6, the geometry requirement's named exception " +
      'rather than a rung',
    { 'styles/fabricate.css': 1 },
  ],
  [
    "a nav row keeps its 30px rung's corner when a long label wraps it taller",
    { 'styles/fabricate.css': 1 },
  ],
  ['knob travel derived from the track and knob sizes, not spacing', { 'styles/fabricate.css': 1 }],
  [
    "the library's PickerRow specimen draws the 26px plate at radius 6 (ruled 2026-10-17)",
    { 'styles/fabricate.css': 2 },
  ],
  [
    "the library's PickerRow specimen draws the 34px subject cell and search at radius 7",
    { 'styles/fabricate.css': 2 },
  ],
  [
    "the library's PickerRow specimen draws the 24px remove at radius 7 (ruled 2026-10-18)",
    { 'styles/fabricate.css': 1 },
  ],
  [
    "the 22px button's 6px corner outset by the 1px hit-area padding, so the content-box " +
      'background still draws 6; retires if the adjunct moves to the ::before form or a hit-area ' +
      'token lands',
    { 'src/ui/svelte/components/Stepper.svelte': 1 },
  ],
  [
    "a derived lane, not spacing; the 24px dot hit area centred on the track's top edge reaches " +
      '13px above it',
    { 'src/ui/svelte/components/ThresholdBandStrip.svelte': 1 },
  ],
  [
    "an alignment, not a step: the header's 8px inset, its 38px thumb and the thumb's 12px gap",
    { 'src/ui/svelte/apps/inventory/detail/InventoryBookDetail.svelte': 1 },
  ],
  [
    "an alignment, not a step: the option's 8px inset, its 12px tick and the tick's 8px gap",
    { 'styles/fabricate.css': 1 },
  ],
  [
    'a derived token is declared once on every root a palette is, :root included, so each ' +
      'resolves against its own palette. --fab-control-outline outlines an unchecked selection ' +
      'control at 3:1 on its surface in every palette (issue 2047).',
    { 'styles/fabricate.css': 1 },
  ],
  [
    'the 2px is the border growth it offsets (12 + 2 = 10 + 4), so the box keeps its height; 10 is ' +
      'not a scale step',
    { 'src/ui/svelte/components/EditorTabs.svelte': 1 },
  ],
  [
    "the hover ring's reach (2px outline at a 1px offset), not spacing",
    { 'styles/fabricate.css': 2 },
  ],
  [
    'InlineRenameField is a new manager-only member at target, because it replaces ' +
      'PartyNameField and RealmNameField and so has two callers (issue 1521)',
    { 'src/ui/svelte/apps/manager/InlineRenameField.svelte': 1 },
  ],
  [
    'CheckOptionGroup is promoted to a manager-only primitive at target, because the Formula ' +
      "card's roll-prompt group and its additional-dice group now both draw this well (issue 2008)",
    { 'src/ui/svelte/apps/manager/checks/CheckOptionGroup.svelte': 1 },
  ],
  [
    'PlayerDetailHeader is a composition of design-system members (Medallion and Button, with ' +
      "the caller's own Chip row), so it draws no control of its own and takes no manifest row",
    { 'src/ui/svelte/apps/PlayerDetailHeader.svelte': 1 },
  ],
  [
    "a composition of the Pagination member with the callers' own entry and empty-state " +
      'snippets, shared by the essence and Crafting Action browsers rather than offered as a ' +
      'vocabulary member',
    { 'src/ui/svelte/apps/manager/library/LibraryShelf.svelte': 1 },
  ],
  [
    "a composition of the app's field-mark text with the iterative library's readiness codes, " +
      "shared by the action editor's cards and the counter rows rather than offered as a " +
      'vocabulary member',
    { 'src/ui/svelte/apps/manager/iterative/FaultLine.svelte': 1 },
  ],
  [
    'a composition of Field, RollDataExpressionInput and FaultLine with the iterative expression ' +
      'profiles, shared by the Costs and Effects cards rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/manager/iterative/ActionExpressionField.svelte': 1 },
  ],
  [
    "a composition of RuleRow, Select, Stepper and SetPicker over C2's CounterRule, shared by the " +
      'action editor and recipe authoring rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/manager/iterative/CounterRuleList.svelte': 1 },
  ],
  [
    "a composition of SegmentedControl, Select and ActionExpressionField for one counter change, shared by a Crafting Action's effects and the Sessions screen's every-session effects rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/iterative/EffectLine.svelte': 1 },
  ],
  [
    'the connective word (from, by, to, Check) between controls on an iterative editor row, sharing one rung rule across the action editor and the Sessions screen rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/manager/iterative/IterativeWord.svelte': 1 },
  ],
  [
    'a composition of EffectLine, CounterRuleList, Kicker and Field for one every-session effect rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/manager/iterative/EverySessionBody.svelte': 1 },
  ],
  [
    "a composition of LibraryListCard and EverySessionBody for the Sessions screen's Every session card rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/iterative/EverySessionSection.svelte': 1 },
  ],
  [
    "a composition of Chip and the row's name and usage text for a library row on the Counters screen rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/iterative/LibraryRowSummary.svelte': 1 },
  ],
  [
    "a composition of LibraryListCard and WorkpieceStatusRowBody for the Sessions screen's Statuses card rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/iterative/WorkpieceStatusesSection.svelte': 1 },
  ],
  [
    "a composition of InspectorCard, SortableList, EmptyState and Button for the Sessions screen's library cards rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/iterative/LibraryListCard.svelte': 1 },
  ],
  [
    "the spread is the caller's `data-*` hooks, from `hooks` or its own rest, forwarded to the primitive it composes",
    { 'src/ui/svelte/apps/manager/iterative/LibraryListCard.svelte': 4 },
  ],
  [
    'a composition of Field and FaultLine for the name of a library entry, shared by the Counters, Statuses, Circumstances and Recipe values rows rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/manager/iterative/LibraryNameField.svelte': 1 },
  ],
  [
    'a composition of LibraryNameField, Field, Stepper, Chip and FaultLine for one Recipe value row on the Sessions screen rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/manager/iterative/sessions/RecipeValueRowBody.svelte': 1 },
  ],
  [
    'a composition of Notice for the Character Prerequisites the world library no longer holds, shared by the action editor and the Requirements tab rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/manager/iterative/MissingPrerequisiteNotices.svelte': 1 },
  ],
  [
    "the met or unmet glyph and its hidden verdict for a Character Prerequisite, shared by the recipe editor's Requirements tab and the recipe Preview's Requirements row rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/recipe/iterative/PrerequisiteGlyph.svelte': 1 },
  ],
  [
    "a composition of InspectorCard, Chip, Notice, EmptyState, Button, Kicker and StatBox for the component editor's Starting counters card rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/component/IterativeStartingCountersCard.svelte': 1 },
  ],
  [
    "a composition of Select, SegmentedControl, ActionExpressionField, Stepper, IconButton and FaultLine for a list of Starting Counter Rules, shared by the component card and a recipe ingredient's override rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/component/StartRuleRows.svelte': 1 },
  ],
  [
    "a composition of Kicker, Chip, Button, EmptyState and StartRuleRows for one ingredient row's Starting counters in an iterative recipe rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/recipe/iterative/IngredientStartRules.svelte': 1 },
  ],
  [
    'a composition of Field, Select, SearchablePopover, ActionExpressionField, RuleSentence and CounterRuleList for one Action Adjustment on the Sessions screen rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/manager/iterative/sessions/ActionAdjustmentRowBody.svelte': 1 },
  ],
  [
    "a composition of LibraryListCard and ActionAdjustmentRowBody for the Sessions screen's Adjustments card rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/iterative/sessions/ActionAdjustmentsSection.svelte': 1 },
  ],
  [
    "a composition of LibraryListCard and RecipeValueRowBody for the Sessions screen's Recipe values card rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/iterative/sessions/RecipeValuesSection.svelte': 1 },
  ],
  [
    "a composition of LibraryListCard, StatusToggle, EmptyState, Notice, Select and ActionExpressionField for the Sessions screen's Circumstances card rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/iterative/CircumstancesCard.svelte': 1 },
  ],
  [
    'a composition of SegmentedControl, SetPicker, DataTable, SelectionCheckbox and ' +
      'CounterRuleList for one recipe step, shared by the single-step Working the recipe card ' +
      'and the multi-step Steps card rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepConfig.svelte': 1 },
  ],
  [
    "a composition of the Notice member with the iterative library's two fixed sentences, " +
      'shared by the Counters and Actions screens rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/manager/iterative/UnsupportedLibraryNotice.svelte': 1 },
  ],
  [
    "a composition of the InfoStrip member over the routed check's four facts, shared by the " +
      "Crafting Action editor's Check card and Crafting Settings rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/iterative/RoutedCheckStrip.svelte': 1 },
  ],
  [
    "a composition of the InspectorCard member's head over a note and the page's own controls, " +
      "shared by Crafting Settings' five sections rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/crafting-settings/CraftingSettingsSection.svelte': 1 },
  ],
  [
    "the spread carries only the caller's `data-crafting-*-section` hook",
    { 'src/ui/svelte/apps/manager/crafting-settings/CraftingSettingsSection.svelte': 1 },
  ],
  [
    'a composition of the Medallion member and two text runs, shared by the crafting ' +
      "detail's two award lists rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/crafting/detail/AwardPill.svelte': 1 },
  ],
  [
    'a composition of the Button and ListRow members and the app-local JournalFactRow, extracted ' +
      "from RunDetail and reused by HistoricalRunDetail's GM-closed face rather than offered as a " +
      'vocabulary member',
    { 'src/ui/svelte/apps/journal/RecoveryEvidence.svelte': 1 },
  ],
  [
    'a composition of the Well, Meter and Chip members, ruled out as a <CounterGauge> member and ' +
      'shared by the live workpiece and its closed record',
    { 'src/ui/svelte/apps/journal/iterative/CounterCard.svelte': 1 },
  ],
  [
    'a composition of the Kicker and CounterCard members, shared by the live workpiece and its ' +
      'closed record rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/journal/iterative/CounterSection.svelte': 1 },
  ],
  [
    'a composition of the DataTable and Chip members, shared by the live workpiece and its closed ' +
      'record rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/journal/iterative/AttemptTable.svelte': 1 },
  ],
  [
    'a composition of the existing `EditorValidationSurface` member, shared by the System Overview ' +
      'Validation tab and Crafting › Validation; it adds no vocabulary of its own',
    { 'src/ui/svelte/apps/manager/SystemOverviewView.svelte': 1 },
  ],
  [
    "a composition of the Select and Stepper members, shared by the action's difficulty field and " +
      "the recipe's override rows as the editor's one difficulty picker rather than offered as a " +
      'vocabulary member',
    { 'src/ui/svelte/apps/manager/iterative/ActionDifficultyPick.svelte': 1 },
  ],
  [
    'a composition of the ListRow and Chip members, shared by the live workpiece and the recipe ' +
      'Preview rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/journal/iterative/ActionCard.svelte': 1 },
  ],
  [
    'a composition of the Chip member with its sub-line, drawn once at the head of the Active list ' +
      'rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/journal/iterative/SessionSupplyStatus.svelte': 1 },
  ],
  [
    'a composition of the JournalFactRow member, shared by the live workpiece, its closed record ' +
      'and the recipe Preview rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/journal/iterative/AttemptLedger.svelte': 1 },
  ],
  [
    "a run of text, no member and no control, shared by the workpiece caption, the run notice's " +
      'evidence and the recipe Preview rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/journal/iterative/StartedSentence.svelte': 1 },
  ],
  [
    'a composition of the Kicker and Chip members, shared by the live workpiece and the recipe ' +
      'Preview rather than offered as a vocabulary member',
    { 'src/ui/svelte/apps/journal/iterative/WorkpieceStatusRow.svelte': 1 },
  ],
  [
    'ProgressiveStageRow is a new shared member at target, because the crafting and salvage ' +
      "progressive bodies both render it as SortableList's row (issue 2381)",
    { 'src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte': 1 },
  ],
  [
    'ProgressiveStageBand is a new shared member at target, because the crafting and salvage ' +
      "progressive bodies both render it as SortableList's body (issue 2381)",
    { 'src/ui/svelte/apps/crafting/detail/ProgressiveStageBand.svelte': 1 },
  ],
  [
    "the gathering task editor's own card, the chrome and header snippet its view carried at " +
      "base, shared by that editor's tabs and cards rather than offered as a vocabulary member",
    { 'src/ui/svelte/apps/manager/gathering-task/GatheringTaskCard.svelte': 1 },
  ],
  [
    STEPPER_LABELS,
    {
      'src/ui/svelte/apps/manager/gathering-task/GatheringTaskCheckOverrideCard.svelte': 3,
      'src/ui/svelte/apps/manager/gathering-task/GatheringTaskNodesCard.svelte': 3,
      'src/ui/svelte/apps/manager/gathering-task/GatheringTaskStaminaCard.svelte': 3,
    },
  ],
  [
    OWN_REST,
    {
      'src/ui/svelte/components/Chip.svelte': 1,
      'src/ui/svelte/components/ModifierPillSelect.svelte': 1,
      'src/ui/svelte/components/SearchField.svelte': 1,
      'src/ui/svelte/components/ViewToggle.svelte': 1,
    },
  ],
  [
    "the spread is this primitive's own rest, forwarded to the field it composes",
    { 'src/ui/svelte/components/Typeahead.svelte': 1 },
  ],
  [
    "the spread is `primaryProps`, the caller's extra `class` and the `data-*`, `title` and " +
      '`aria-*` Button takes through rest',
    { 'src/ui/svelte/apps/PlayerDetailHeader.svelte': 1 },
  ],
  [
    "the spread is the menu's own trigger contract (ARIA state, handlers, element attachment), " +
      "never a caller's name",
    { 'src/ui/svelte/components/KindAdder.svelte': 1 },
  ],
  [
    "the spread is the popover's own trigger contract (type, ARIA state, handlers, element " +
      "attachment), never a caller's name",
    { 'src/ui/svelte/apps/manager/component/ComponentSalvageCard.svelte': 1 },
  ],
  [
    "the spread is `runStateNotice`'s `hooks`, which holds `data-journal-*` names only",
    { 'src/ui/svelte/apps/journal/RunDetail.svelte': 1 },
  ],
  [
    "the spread is `hook()`'s one `data-*` name from `HOOK_NAMES`",
    { 'src/ui/svelte/apps/manager/environment/GatheringModifierEditor.svelte': 3 },
  ],
  [
    "the spread is `entry.outcome.props`, the caller's `data-*` hooks only",
    { 'src/ui/svelte/components/LogList.svelte': 1 },
  ],
  [
    'errorProps is hook-only data-* attributes forwarded to the notice',
    { 'src/ui/svelte/components/ListState.svelte': 1 },
  ],
  [
    'the spread is `hooks.expression`, the one `data-*` name its caller spells, or nothing',
    { 'src/ui/svelte/apps/manager/checks/CheckCharacterValueField.svelte': 2 },
  ],
  [
    'the spread is the one `labelDataAttr` hook the caller names, or nothing',
    { 'src/ui/svelte/components/StatBox.svelte': 1 },
  ],
  [
    "per-item props carry the caller's data-* hook onto the pill",
    { 'src/ui/svelte/components/OutcomeLadder.svelte': 1 },
  ],
  [
    "per-item `attrs` carry the caller's data-* hooks; Required for and Produced by need two " +
      'hook names with different values, which one `<part>DataAttr` cannot carry',
    { 'src/ui/svelte/components/XrefList.svelte': 1 },
  ],
  [
    'drawn only under `.fabricate-manager`; flat-ui-style-contract keeps the gradient in the sheet',
    { 'src/ui/svelte/util/chanceColorScale.js': 1 },
  ],
  [
    'a one-shot GM pick that gates the drop; DialogV2 re-serialises its body, so the select ' +
      'stays native',
    { 'src/canvas/environmentDialog.js': 1 },
  ],
  [
    "a one-shot pick from core's Compendium directory menu; DialogV2 re-serialises its body, so " +
      'the select stays native',
    { 'src/ui/compendiumDirectoryContext.js': 1 },
  ],
  [
    'the capped-cookbook learn picker is a one-shot choice; DialogV2 re-serialises its body, so ' +
      'the select stays native',
    { 'src/ui/foundryCompat.js': 1 },
  ],
]);

const keyOf = (file, reason) => `${file}\u{0}${reason}`;
const pairOf = (key) => key.replace('\u{0}', ': ');

/** The family's markers in `files`, read through `readFile`, as `{ file, line, reason }`. */
function markersIn(readFile, files) {
  return files.flatMap((file) =>
    parseMarkers(file, readFile(file) ?? '')
      .filter((marker) => marker.family === DESIGN_SYSTEM_FAMILY)
      .map(({ line, reason }) => ({ file, line, reason }))
  );
}

/**
 * The markers no entry pins, the pinned `file: reason` pairs no marker states, and the pairs
 * stated a different number of times than pinned.
 */
function compareToAllowlist(markers, allowlist) {
  const pinned = new Map(
    allowlist.flatMap(([reason, files]) =>
      Object.entries(files).map(([file, count]) => [keyOf(file, reason), count])
    )
  );
  const stated = new Map();
  for (const { file, reason } of markers) {
    stated.set(keyOf(file, reason), (stated.get(keyOf(file, reason)) ?? 0) + 1);
  }
  return {
    unpinned: markers
      .filter(({ file, reason }) => !pinned.has(keyOf(file, reason)))
      .map(({ file, line, reason }) => `${file}:${line} ${reason}`),
    stale: [...pinned.keys()]
      .filter((key) => !stated.has(key))
      .map(pairOf)
      .sort(byCodePoint),
    miscounted: [...pinned]
      .filter(([key, count]) => stated.has(key) && stated.get(key) !== count)
      .map(([key, count]) => `${pairOf(key)} (pinned ${count}, stated ${stated.get(key)})`)
      .sort(byCodePoint),
  };
}

/** Every Svelte file, stylesheet and module under `src/` and `styles/`. */
function treeMarkers() {
  const { readFile, listFiles } = workingTree(STYLE_CORPUS, MODULE_CORPUS);
  return markersIn(readFile, listFiles());
}

test('every design-system marker under src and styles is pinned with its reason', () => {
  const { unpinned } = compareToAllowlist(treeMarkers(), ALLOWLIST);
  assert.deepEqual(
    unpinned,
    [],
    'a `ratchet-exempt(design-system)` marker has no allowlist entry. A marker states a non-debt ' +
      'reason: its library specimen, issue 2257, or why the site is not a control or a record ' +
      'tile. Add its reason and file to ALLOWLIST, or pay the debt instead:\n  ' +
      unpinned.join('\n  ')
  );
});

test('every allowlist entry is still stated by a marker', () => {
  const { stale } = compareToAllowlist(treeMarkers(), ALLOWLIST);
  assert.deepEqual(
    stale,
    [],
    'an allowlist entry names a marker the tree no longer carries, or carries reworded. Delete ' +
      'the entry, or move it with the marker:\n  ' +
      stale.join('\n  ')
  );
});

test('each file states each allowlisted reason as many times as its entry pins', () => {
  const { miscounted } = compareToAllowlist(treeMarkers(), ALLOWLIST);
  assert.deepEqual(
    miscounted,
    [],
    'a marker was copied to a new site or one of several was deleted. Review the site, then ' +
      'pin the count the tree now states:\n  ' +
      miscounted.join('\n  ')
  );
});

test('an allowlist entry pins each file and reason once', () => {
  const keys = ALLOWLIST.flatMap(([reason, files]) =>
    Object.keys(files).map((file) => keyOf(file, reason))
  );
  assert.equal(new Set(keys).size, keys.length, 'a file and reason are pinned twice');
});

test('every computed-census ruling states an allowlisted reason', () => {
  const reasons = new Set(ALLOWLIST.map(([reason]) => reason));
  assert.deepEqual(
    RULED_KINDS.filter(({ reason }) => !reasons.has(reason)).map(({ selector }) => selector),
    [],
    'a `RULED_KINDS` entry in scripts/lib/viewLabComputedCensus.js rounds a box off its band ' +
      'for a reason no site marker states. Mark the site that draws the box and reuse its reason.'
  );
});

test('the comparison fails a marker added, dropped, reworded, copied or deleted, in every form', () => {
  const sources = {
    'probe/a.svelte': [
      '<!-- ratchet-exempt(design-system): kept -->',
      '<style>',
      '  /* ratchet-exempt(design-system): worded */',
      '</style>',
    ].join('\n'),
    'probe/b.js': [
      '// ratchet-exempt(design-system): kept',
      '// ratchet-exempt(design-system): kept',
      '// ratchet-exempt(source-pin): other',
      '// ratchet-exempt(design-system): twice',
    ].join('\n'),
    'probe/c.css': '/* ratchet-exempt(design-system): added */\n',
  };
  const allowlist = [
    ['kept', { 'probe/a.svelte': 1, 'probe/b.js': 1 }],
    ['twice', { 'probe/b.js': 2 }],
    ['reworded', { 'probe/a.svelte': 1 }],
    ['dropped', { 'probe/c.css': 1 }],
  ];
  const markers = markersIn((file) => sources[file], Object.keys(sources));
  assert.deepEqual(compareToAllowlist(markers, allowlist), {
    unpinned: ['probe/a.svelte:3 worded', 'probe/c.css:1 added'],
    stale: ['probe/a.svelte: reworded', 'probe/c.css: dropped'],
    miscounted: ['probe/b.js: kept (pinned 1, stated 2)', 'probe/b.js: twice (pinned 2, stated 1)'],
  });
});
