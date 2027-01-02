/**
 * Pins every `ratchet-exempt(design-system)` marker under `src/` and `styles/` by file, site and
 * count. A marker's wording is never pinned: only that it states a reason.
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

/**
 * Each reviewed exemption site: its file, the code the marker sits on (see `siteOf`), and how
 * many markers that site states.
 */
const ALLOWLIST = Object.freeze({
  'src/canvas/environmentDialog.js': {
    'const select': 1,
  },
  'src/ui/compendiumDirectoryContext.js': {
    'const select': 1,
  },
  'src/ui/foundryCompat.js': {
    'const selectMarkup': 1,
  },
  'src/ui/svelte/apps/FabricateAppRoot.svelte': {
    '<div': 1,
  },
  'src/ui/svelte/apps/PlayerDetailHeader.svelte': {
    '<script': 1,
    '<Button': 1,
  },
  'src/ui/svelte/apps/alchemy/Workbench.svelte': {
    '.alchemy-status {': 1,
  },
  'src/ui/svelte/apps/crafting/ComponentSourcesBar.svelte': {
    '.crafting-source-avatar height: 32px': 1,
    '.crafting-source-avatar min-height: 32px': 1,
    '.crafting-source-remove border-radius: 9px': 1,
  },
  'src/ui/svelte/apps/crafting/CraftingDetailPane.svelte': {
    '.crafting-detail-pane-summary padding: var(--fab-space-2) 40px 0 var(--fab-space-4)': 1,
    '.crafting-detail-pane:not(.has-summary) .crafting-detail-pane-body :global([data-recipe-header]) padding-inline-end: 40px': 1,
  },
  'src/ui/svelte/apps/crafting/ActiveFilterTags.svelte': { '<script': 1 },
  'src/ui/svelte/apps/crafting/CraftingCategoryTree.svelte': { '<script': 1 },
  'src/ui/svelte/apps/crafting/CraftingFilters.svelte': { '<script': 1 },
  'src/ui/svelte/apps/crafting/FilterNoMatch.svelte': { '<script': 1 },
  'src/ui/svelte/apps/crafting/RecipeListRow.svelte': { '<script': 1 },
  'src/ui/svelte/apps/crafting/WorkshopCard.svelte': { '<script': 1 },
  'src/ui/svelte/apps/crafting/ScopeScreen.svelte': { '<script': 1 },
  'src/ui/svelte/apps/crafting/RecipeGroupList.svelte': { '<script': 1 },
  'src/ui/svelte/apps/crafting/RecipeArrangePanel.svelte': { '<script': 1 },
  'src/ui/svelte/apps/crafting/RecipeCountTools.svelte': { '<script': 1 },
  'src/ui/svelte/apps/crafting/SaveToCollection.svelte': { '<script': 1, '<Button': 1 },
  'src/ui/svelte/apps/crafting/detail/AllOfGroup.svelte': {
    '<script': 1,
    '<Well': 1,
  },
  'src/ui/svelte/apps/crafting/detail/AwardPill.svelte': {
    '<script': 1,
    '<Medallion': 1,
  },
  'src/ui/svelte/apps/crafting/detail/CraftingCheckCard.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/crafting/detail/IoSection.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/crafting/detail/ProgressiveOrderNote.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/crafting/detail/ProgressiveStageBand.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/crafting/detail/ResultItem.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/gathering/EnvironmentCard.svelte': {
    '<ListRow': 1,
  },
  'src/ui/svelte/apps/gathering/GatheringTaskRow.svelte': { '<script': 1 },
  'src/ui/svelte/apps/inventory/detail/InventoryBookDetail.svelte': {
    '.inventory-detail-accordion-body padding: 0 var(--fab-space-2) var(--fab-space-2) calc(38px + var(--fab-space-2) + var(--fab-space-3))': 1,
  },
  'src/ui/svelte/apps/journal/RecoveryEvidence.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/journal/RunDetail.svelte': {
    '<Notice': 1,
  },
  'src/ui/svelte/apps/journal/iterative/ActionCard.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/journal/iterative/AttemptLedger.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/journal/iterative/AttemptTable.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/journal/iterative/CounterCard.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/journal/iterative/CounterSection.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/journal/iterative/StartedSentence.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/journal/iterative/WorkpieceStatusRow.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/InlineRenameField.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/ManagerHeaderActions.svelte': {
    '<Button': 1,
  },
  'src/ui/svelte/apps/manager/PartyTravelActorPanel.svelte': {
    '.manager-party-actor-portrait height: 32px': 1,
  },
  'src/ui/svelte/apps/manager/PublishModuleDetails.svelte': {
    '.publish-module-url-body padding-inline-start: calc(20px + var(--fab-space-2))': 1,
  },
  'src/ui/svelte/apps/manager/PublishModuleFieldError.svelte': { '<script': 1 },
  'src/ui/svelte/apps/manager/ReferenceTable.svelte': {
    '<script': 1,
    '<DataTable': 1,
  },
  'src/ui/svelte/apps/manager/RosterRow.svelte': {
    '<Well': 1,
  },
  'src/ui/svelte/apps/manager/SystemOverviewView.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/checks/CheckCharacterValueField.svelte': {
    '<RollDataExpressionInput': 2,
  },
  'src/ui/svelte/apps/manager/checks/CheckModeCallout.svelte': { '<script': 1 },
  'src/ui/svelte/apps/manager/checks/CheckOptionGroup.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/checks/CraftingCheckEditor.svelte': { '<script': 1 },
  'src/ui/svelte/apps/manager/checks/ProgressiveCraftingCheckEditor.svelte': { '<script': 1 },
  'src/ui/svelte/apps/manager/checks/SimpleCraftingCheckEditor.svelte': { '<script': 1 },
  'src/ui/svelte/apps/manager/component/ComponentSalvageCard.svelte': {
    '<Button': 1,
  },
  'src/ui/svelte/apps/manager/component/IterativeStartingCountersCard.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/component/StartRuleRows.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/components/EssenceQuantityCard.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/ModeChangePanel.svelte': {
    '<script': 1,
    '<InspectorCard': 1,
  },
  'src/ui/svelte/apps/manager/crafting-settings/CraftingSettingsSection.svelte': {
    '<script': 1,
    '<InspectorCard': 1,
  },
  'src/ui/svelte/apps/manager/environment/EnvironmentUsageCard.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/environment/GatheringModifierEditor.svelte': {
    '<Group': 2,
    '<Typeahead': 1,
  },
  'src/ui/svelte/apps/manager/environment/GatheringTaskEnvironmentList.svelte': { '<script': 1 },
  'src/ui/svelte/apps/manager/essences/EssenceIdentityTab.svelte': {
    '<Medallion': 1,
  },
  'src/ui/svelte/apps/manager/gathering-settings/GatheringRuleCard.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/gathering-settings/GatheringSnapshotHeadline.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/gathering-task/GatheringTaskCard.svelte': {
    '<InspectorCard': 1,
  },
  'src/ui/svelte/apps/manager/gathering-task/GatheringTaskCheckOverrideCard.svelte': {
    '<Stepper': 3,
  },
  'src/ui/svelte/apps/manager/gathering-task/GatheringTaskD100Chances.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/gathering-task/GatheringTaskHeldFailureNotice.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/gathering-task/GatheringTaskPreviewCard.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/gathering-task/NodePoolFields.svelte': {
    '<Stepper': 4,
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/gathering-task/GatheringTaskStaminaCard.svelte': {
    '<Stepper': 3,
  },
  'src/ui/svelte/apps/manager/iterative/ActionDifficultyPick.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/ActionExpressionField.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/CircumstancesCard.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/CounterRuleList.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/EffectLine.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/EverySessionBody.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/EverySessionSection.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/FaultLine.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/IterativeWord.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/LibraryListCard.svelte': {
    '<script': 1,
    '<InspectorCard': 1,
    '<EmptyState': 1,
    '<SortableList': 1,
    '<Button': 1,
  },
  'src/ui/svelte/apps/manager/iterative/EverySessionRowLine.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/LibraryNameField.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/LibraryRowSummary.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/MissingPrerequisiteNotices.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/RoutedCheckStrip.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/UnsupportedLibraryNotice.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/WorkpieceStatusRowLine.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/WorkpieceStatusesSection.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/sessions/ActionAdjustmentRowBody.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/iterative/sessions/StatusAdjustments.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/library/LibraryShelf.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/recipe/DisclosureControls.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/recipe/RecipeToolsSection.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/recipe/iterative/IngredientStartRules.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepConfig.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/recipe/iterative/PrerequisiteGlyph.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/apps/manager/scoped/WorldEssenceEntryPage.svelte': {
    '<Medallion': 1,
  },
  'src/ui/svelte/apps/manager/system/SystemArt.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/components/Chip.svelte': {
    '<ChipFrame': 1,
  },
  'src/ui/svelte/components/DataTable.svelte': {
    ':global( .fabricate-data-table .fabricate-data-table-row:is(.is-tone-info, .is-tone-danger):not(.is-selected) > .fabricate-data-table-cell:first-child::before ) background: var(--fab-info-border)': 1,
    ':global( .fabricate-data-table .fabricate-data-table-row.is-tone-danger:not(.is-selected) > .fabricate-data-table-cell:first-child::before ) background: var(--fab-danger-border)': 1,
  },
  'src/ui/svelte/components/DataTableChips.svelte': {
    '<script': 1,
  },
  'src/ui/svelte/components/EditorTabs.svelte': {
    '.manager-editor-tab-button.is-active, .manager-environment-tab-button.is-active, .manager-editor-tab-button.is-danger.is-active, .manager-environment-tab-button.is-danger.is-active padding-bottom: calc(var(--fab-space-3) - 2px)': 1,
  },
  'src/ui/svelte/components/EmptyState.svelte': {
    '.manager-empty.is-compact > div > i height: 32px': 1,
  },
  'src/ui/svelte/components/KickerHeading.svelte': {
    '<Kicker': 1,
  },
  'src/ui/svelte/components/ListState.svelte': {
    '<Notice': 1,
    '.fabricate-list-state-mark background: var(--fab-border-strong)': 1,
    '.fabricate-list-state-bar background: var(--fab-border-strong)': 1,
  },
  'src/ui/svelte/components/LogList.svelte': {
    '<Chip': 1,
    '.fab-log-list-name :global(:is(.fab-log-list-outcome, .fab-log-list-tag)) margin-block: -3px': 1,
  },
  'src/ui/svelte/components/ModifierPillSelect.svelte': {
    '<Field': 1,
  },
  'src/ui/svelte/components/OutcomeLadder.svelte': {
    '<Chip': 1,
    '<Medallion': 1,
  },
  'src/ui/svelte/components/RouteSources.svelte': {
    '<button': 1,
  },
  'src/ui/svelte/components/SearchField.svelte': {
    '<Field': 1,
  },
  'src/ui/svelte/components/SelectionCheckbox.svelte': {
    '.fab-selection-checkbox:not(.is-disabled):hover .fab-selection-check:not(.is-checked, .is-indeterminate) border-color: var(--fab-text-muted)': 1,
  },
  'src/ui/svelte/components/SlotTile.svelte': {
    '<Medallion': 1,
    '.is-partial .fab-slot-pip color: var(--fab-bg-0)': 1,
    '.fab-slot-pip.is-candidate color: var(--fab-bg-0)': 1,
  },
  'src/ui/svelte/components/StatBox.svelte': {
    '<Kicker': 1,
  },
  'src/ui/svelte/components/Stepper.svelte': {
    '.fab-stepper:not(.is-vertical):not(.is-comfortable) .fab-stepper-adjunct border-radius: 7px': 1,
  },
  'src/ui/svelte/components/ThresholdBandStrip.svelte': {
    '.fab-band-strip.has-marker-lane padding-top: 13px': 1,
    '.fab-band-strip-band + .fab-band-strip-band border-left: 1px solid var(--fab-bg-0)': 1,
  },
  'src/ui/svelte/components/Typeahead.svelte': {
    '<SearchField': 1,
  },
  'src/ui/svelte/components/ViewToggle.svelte': {
    '<SegmentedControl': 1,
  },
  'src/ui/svelte/components/XrefList.svelte': {
    '<ListRow': 1,
  },
  'src/ui/svelte/util/chanceColorScale.js': {
    'export const TOOL_BREAKAGE_TRACK': 1,
  },
  'styles/fabricate.css': {
    ':root': 1,
    '.fabricate-search.fabricate-search:where(.is-compact) input border-radius: 6px': 1,
    '.fabricate-toggle.fabricate-toggle.is-on .manager-status-toggle-knob margin-left: 16px': 1,
    '.fabricate-source-picker-popover.essence-source-picker-popover .essence-source-picker-option border-radius: 9px': 1,
    '.fabricate-picker-row .manager-recipe-option-lead border-radius: 6px': 1,
    '.fabricate-picker-row .manager-recipe-option-chosen border-radius: 7px': 1,
    '.fabricate-picker-row :is(.manager-recipe-option-kind, .manager-recipe-option-level) .fabricate-select-trigger border-radius: 7px': 1,
    '.fabricate-picker-row .manager-recipe-option-plate border-radius: 6px': 1,
    '.fabricate-picker-row .manager-recipe-option-search border-radius: 7px': 1,
    '.fabricate-picker-row .manager-recipe-option-remove border-radius: 7px': 1,
    '.fabricate-nav .manager-nav-subitem border-radius: 7px': 1,
    '.fabricate-search.fabricate-search.is-compact min-height: 32px': 1,
    '.fabricate-picker .manager-travel-portrait, .fabricate-picker-popover .manager-travel-portrait height: 32px': 1,
    ".fabricate-picker-popover .manager-travel-popover-options[data-picker-tiles='square'] margin: -3px": 1,
    ".fabricate-picker-popover .manager-travel-popover-options[data-picker-tiles='square'] padding: 3px": 1,
    '.fabricate-select-popover-ticked [data-popover-group] > p padding-inline-start: calc(var(--fab-space-2) * 2 + var(--fab-space-3))': 1,
    '.fabricate-disclosure.fabricate-disclosure .fabricate-disclosure-chevron border-color: var(--fab-text-muted)': 1,
    '.fabricate-dice-tiles__tile--bought:not( .fabricate-dice-tiles__tile--success, .fabricate-dice-tiles__tile--danger ) border-color: var(--fab-text-muted)': 1,
    '.fabricate-slider .manager-drop-rate-control input[type="range"]::-webkit-slider-thumb border: 2px solid var(--fab-bg-1)': 1,
    '.fabricate-slider .manager-drop-rate-control input[type="range"]::-moz-range-thumb border: 2px solid var(--fab-bg-1)': 1,
    // A selected danger row's start bar beside its selected ring, left to right and right to left:
    // two allowed edges in one declaration, whose value Prettier wraps off the property's line.
    'box-shadow:': 2,
    '.fabricate-list-row.is-selection-bar:not(.is-danger):dir(rtl) box-shadow: inset -3px 0 0 var(--fab-accent)': 1,
    // The table's selected row and the ordered row share one wash and accent bar.
    '.fabricate-data-table .fabricate-data-table-row.is-selected > .fabricate-data-table-cell': 1,
    '.fabricate-sortable-list-row.is-selected {': 1,
  },
});

/** Each computed-census ruling, by selector, and the allowlisted site that states its marker. */
const RULED_SITES = Object.freeze({
  '.fab-avatar': [
    'src/ui/svelte/apps/crafting/ComponentSourcesBar.svelte',
    '.crafting-source-avatar height: 32px',
  ],
  '.crafting-source-remove': [
    'src/ui/svelte/apps/crafting/ComponentSourcesBar.svelte',
    '.crafting-source-remove border-radius: 9px',
  ],
  '.fabricate-search.is-compact input': [
    'styles/fabricate.css',
    '.fabricate-search.fabricate-search:where(.is-compact) input border-radius: 6px',
  ],
  '.fab-stepper-adjunct': [
    'src/ui/svelte/components/Stepper.svelte',
    '.fab-stepper:not(.is-vertical):not(.is-comfortable) .fab-stepper-adjunct border-radius: 7px',
  ],
  '.essence-source-picker-option': [
    'styles/fabricate.css',
    '.fabricate-source-picker-popover.essence-source-picker-popover .essence-source-picker-option border-radius: 9px',
  ],
  '.fabricate-picker-row .fabricate-select-trigger-inline': [
    'styles/fabricate.css',
    '.fabricate-picker-row :is(.manager-recipe-option-kind, .manager-recipe-option-level) .fabricate-select-trigger border-radius: 7px',
  ],
  '.manager-nav-subitem': [
    'styles/fabricate.css',
    '.fabricate-nav .manager-nav-subitem border-radius: 7px',
  ],
});

const keyOf = (file, site) => `${file}\u{0}${site}`;
const pairOf = (key) => key.replace('\u{0}', ': ');

/**
 * The code a marker sits on: the first line after it that is not blank or a comment. A tag is its
 * name, a declaration is its rule's selector and the declaration, and any other line is its text
 * before an assignment.
 */
function siteOf(lines, markerLine) {
  let close = null;
  let at = markerLine - 1;
  for (; at < lines.length; at += 1) {
    const text = lines[at].trim();
    if (close) {
      if (text.includes(close)) close = null;
      continue;
    }
    if (text === '' || text.startsWith('//')) continue;
    const open = ['<!--', '/*'].find((form) => text.startsWith(form));
    if (!open) break;
    const closer = open === '<!--' ? '-->' : '*/';
    if (!text.slice(open.length).includes(closer)) close = closer;
  }
  const code = (lines[at] ?? '').trim();
  if (code.startsWith('<')) return /^<[\w.:-]*/u.exec(code)[0];
  if (/^[-\w]+:\s/u.test(code)) {
    const selector = selectorAbove(lines, at);
    if (selector) return `${selector} ${declarationAt(lines, at)}`;
  }
  return code.replaceAll(/\s*=$/gu, '').split(/\s=\s/u, 1)[0].replaceAll(/[;,]$/gu, '');
}

const collapse = (parts) => parts.join(' ').replaceAll(/\s+/gu, ' ').trim();

/** The selector of the rule holding line `at`, whole across the lines a reflow spreads it over. */
function selectorAbove(lines, at) {
  const trimmed = lines.slice(0, at).map((line) => line.trim());
  const open = trimmed.findLastIndex((line) => line.endsWith('{') && !line.startsWith('/*'));
  if (open === -1) return null;
  let start = open;
  while (start > 0 && trimmed[start - 1] !== '' && !/(?:[{};>]|\*\/)$/u.test(trimmed[start - 1]))
    start -= 1;
  const selector = trimmed.slice(start, open + 1);
  selector[selector.length - 1] = selector.at(-1).slice(0, -1);
  return collapse(selector);
}

/** The declaration starting on line `at`, whole to its `;` across the lines a reflow spreads it over. */
function declarationAt(lines, at) {
  const parts = [];
  for (let index = at; index < lines.length; index += 1) {
    const text = lines[index].trim();
    if (index > at && text.startsWith('}')) break;
    parts.push(text);
    if (text.endsWith(';')) break;
  }
  return collapse(parts).replace(/;$/u, '');
}

/** The family's markers in `files`, read through `readFile`, as `{ file, line, site, reason }`. */
function markersIn(readFile, files) {
  return files.flatMap((file) => {
    const text = readFile(file) ?? '';
    const lines = text.split('\n');
    return parseMarkers(file, text)
      .filter((marker) => marker.family === DESIGN_SYSTEM_FAMILY)
      .map(({ line, reason }) => ({ file, line, site: siteOf(lines, line), reason }));
  });
}

/**
 * The markers no entry pins, the pinned `file: site` pairs no marker sits on, and the pairs
 * stated a different number of times than pinned.
 */
function compareToAllowlist(markers, allowlist) {
  const pinned = new Map(
    Object.entries(allowlist).flatMap(([file, sites]) =>
      Object.entries(sites).map(([site, count]) => [keyOf(file, site), count])
    )
  );
  const stated = new Map();
  for (const { file, site } of markers) {
    stated.set(keyOf(file, site), (stated.get(keyOf(file, site)) ?? 0) + 1);
  }
  return {
    unpinned: markers
      .filter(({ file, site }) => !pinned.has(keyOf(file, site)))
      .map(({ file, line, site }) => `${file}:${line} ${site}`),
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

test('every design-system marker under src and styles is pinned at its site', () => {
  const { unpinned } = compareToAllowlist(treeMarkers(), ALLOWLIST);
  assert.deepEqual(
    unpinned,
    [],
    'a `ratchet-exempt(design-system)` marker has no allowlist entry. A marker states a non-debt ' +
      'reason: its library specimen, or why the site is not a control or a record tile. Add its ' +
      'file and site to ALLOWLIST, or pay the debt instead:\n  ' +
      unpinned.join('\n  ')
  );
});

test('every allowlist entry is still stated by a marker', () => {
  const { stale } = compareToAllowlist(treeMarkers(), ALLOWLIST);
  assert.deepEqual(
    stale,
    [],
    'an allowlist entry names a site the tree no longer marks, or marks on other code. Delete ' +
      'the entry, or move it with the marker:\n  ' +
      stale.join('\n  ')
  );
});

test('each file states each allowlisted site as many times as its entry pins', () => {
  const { miscounted } = compareToAllowlist(treeMarkers(), ALLOWLIST);
  assert.deepEqual(
    miscounted,
    [],
    'a marker was copied to a new site or one of several was deleted. Review the site, then ' +
      'pin the count the tree now states:\n  ' +
      miscounted.join('\n  ')
  );
});

test('every design-system marker states a reason', () => {
  assert.deepEqual(
    treeMarkers()
      .filter(({ reason }) => reason.trim().length === 0)
      .map(({ file, line }) => `${file}:${line}`),
    [],
    'a `ratchet-exempt(design-system)` marker gives no reason. Write why the site is exempt.'
  );
});

test('every computed-census ruling sits on an allowlisted site', () => {
  assert.deepEqual(
    RULED_KINDS.filter(({ selector }) => {
      const [file, site] = RULED_SITES[selector] ?? [];
      return !(ALLOWLIST[file]?.[site] > 0);
    }).map(({ selector }) => selector),
    [],
    'a `RULED_KINDS` entry in scripts/lib/viewLabComputedCensus.js rounds a box off its band ' +
      'with no marked site. Mark the site that draws the box and name it in RULED_SITES.'
  );
  assert.deepEqual(
    Object.keys(RULED_SITES).sort(byCodePoint),
    RULED_KINDS.map(({ selector }) => selector).sort(byCodePoint),
    'RULED_SITES names a selector `RULED_KINDS` no longer rules; drop it.'
  );
});

test('a reflow keeps a site key and a changed selector or value changes it', () => {
  const keyFor = (...lines) => siteOf(['// m', ...lines], 1);
  // The key is read from the declaration line, so open the rule above the marker.
  const inRule = (selector, decl) => {
    const lines = [...selector, '  /* m */', ...decl, '}'];
    return siteOf(lines, selector.length + 1);
  };
  assert.equal(
    inRule(['.a,', '.b {'], ['  padding: 0 1px', '    2px;']),
    '.a, .b padding: 0 1px 2px'
  );
  assert.equal(inRule(['.a, .b {'], ['  padding: 0 1px 2px;']), '.a, .b padding: 0 1px 2px');
  assert.notEqual(
    inRule(['.a, .c {'], ['  padding: 0 1px 2px;']),
    inRule(['.a, .b {'], ['  padding: 0 1px 2px;'])
  );
  assert.notEqual(
    inRule(['.a {'], ['  padding: 0 1px 3px;']),
    inRule(['.a {'], ['  padding: 0 1px 2px;'])
  );
  assert.equal(
    keyFor('const select =', '  makeSelect(a);'),
    keyFor('const select = makeSelect(a);')
  );
});

test('the comparison fails a marker added, dropped, moved, copied or deleted, in every form', () => {
  const sources = {
    'probe/a.svelte': [
      '<!-- ratchet-exempt(design-system): kept -->',
      '<style>',
      '  .row {',
      '    /* ratchet-exempt(design-system): worded */',
      '    height: 32px;',
      '  }',
      '</style>',
    ].join('\n'),
    'probe/b.js': [
      '// ratchet-exempt(design-system): kept',
      'const kept = 1;',
      '// ratchet-exempt(design-system): kept',
      'const kept = 2;',
      '// ratchet-exempt(source-pin): other',
      '// ratchet-exempt(design-system): twice',
      'const twice = 3;',
    ].join('\n'),
    'probe/c.css': '.new {\n  /* ratchet-exempt(design-system): added */\n  margin: 3px;\n}\n',
  };
  const allowlist = {
    'probe/a.svelte': { '<style': 1, '.row width: 32px': 1 },
    'probe/b.js': { 'const kept': 1, 'const twice': 2 },
    'probe/c.css': { '.old margin: 3px': 1 },
  };
  const markers = markersIn((file) => sources[file], Object.keys(sources));
  assert.deepEqual(compareToAllowlist(markers, allowlist), {
    unpinned: ['probe/a.svelte:4 .row height: 32px', 'probe/c.css:2 .new margin: 3px'],
    stale: ['probe/a.svelte: .row width: 32px', 'probe/c.css: .old margin: 3px'],
    miscounted: [
      'probe/b.js: const kept (pinned 1, stated 2)',
      'probe/b.js: const twice (pinned 2, stated 1)',
    ],
  });
});
