/**
 * Integrity properties over the design-system manifest and the two registries derived from it
 * (issue 1116).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { importGraph, measureImporters } from '../scripts/lib/componentImporters.js';
import {
  DESIGN_SYSTEM_PRIMITIVES,
  NOT_A_PRIMITIVE,
  RULED_OUT,
  primitivePathsByEvidence,
} from '../scripts/lib/designSystemPrimitives.js';
import {
  BROAD_SIGNAL_CASE_OVERRIDES,
  BROAD_SIGNAL_PATTERN,
  FALLBACK_CASE_ID,
  VIEW_LAB_CASES,
  mapChangedFilesToCases,
} from '../scripts/lib/viewLabCases.js';
import { VIEW_RECIPES } from '../scripts/ui-pr-screenshot-evidence.mjs';

import {
  MANIFEST_CORPUS,
  MANIFEST_PATH,
  assertGateCases,
  checkGate,
  manifestRows,
} from './helpers/designSystemRatchet.js';
import { LIST_ROW_ADOPTERS } from './helpers/listRowContract.js';
import {
  assertMovedByDiff,
  headManifest,
  isPrimitiveFile,
  registerBase,
} from './helpers/registerBase.js';

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The roots a diff can name that `BROAD_SIGNAL_PATTERN` can match. */
const RENDER_ROOTS = ['src', 'styles'];

/**
 * Every file under {@link RENDER_ROOTS}, as repository-relative POSIX paths.
 *
 * @returns {string[]} sorted repository-relative paths
 */
function listRenderFiles() {
  const found = [];
  const walk = (absolute, relative) => {
    for (const entry of readdirSync(absolute, { withFileTypes: true })) {
      const childAbsolute = path.join(absolute, entry.name);
      const childRelative = `${relative}/${entry.name}`;
      if (entry.isDirectory()) walk(childAbsolute, childRelative);
      else found.push(childRelative);
    }
  };
  for (const root of RENDER_ROOTS) walk(path.join(REPO_ROOT, root), root);
  return found.sort();
}

const RENDER_FILES = listRenderFiles();
const BROAD_SIGNAL_FILES = RENDER_FILES.filter((file) => BROAD_SIGNAL_PATTERN.test(file));

/** Every manifest row, members and recorded non-members alike. See {@link NOT_A_PRIMITIVE}. */
const MANIFEST_ROWS = [...DESIGN_SYSTEM_PRIMITIVES, ...NOT_A_PRIMITIVE];

/**
 * Rows carrying a given evidence judgement, across BOTH manifest arrays. SELECTS BY EQUALITY, which
 * is why the partition property below exists.
 */
const rowsWithEvidence = (evidence) => MANIFEST_ROWS.filter((row) => row.evidence === evidence);

/** Case ids that actually publish a frame. An override naming anything else is inert. */
const PUBLISHING_CASE_IDS = new Set(
  VIEW_LAB_CASES.filter((viewCase) => viewCase.publish).map((viewCase) => viewCase.id)
);

/** The V8-escaped source of `BROAD_SIGNAL_PATTERN`, verbatim. */
const EXPECTED_BROAD_SIGNAL_SOURCE = String.raw`^styles\/|^src\/ui\/svelte\/components\/|^src\/ui\/theme\.js$|^src\/ui\/svelte\/apps\/manager\/(IconFactRow)\.svelte$`;

/**
 * The keys `BROAD_SIGNAL_CASE_OVERRIDES` carries — the DOMAIN, pinned separately from the entries.
 */
const EXPECTED_OVERRIDE_KEYS = [
  // Issue 1521: the fact row, on the frames that draw its `rule` density.
  'src/ui/svelte/apps/manager/IconFactRow.svelte',
  // Issue 1477: the shared overflow action menu. Its entry names the one published frame that
  // OPENS a menu, which is the only state in which the primitive is visible at all.
  'src/ui/svelte/components/ActionMenu.svelte',
  // Issue 2420: the manager's title band, on the seven frames ManagerTitleBar's cases draw.
  'src/ui/svelte/components/AppTitleBar.svelte',
  // Issue 2563: the arm-then-confirm control, on the four frames that draw its armed face.
  'src/ui/svelte/components/ArmedDangerButton.svelte',
  // Issue 1522: identity art picked as a picture, on the frames that draw each of its states.
  'src/ui/svelte/components/ArtPicker.svelte',
  // Issue 1506: an actor's portrait, and the FIRST key this list gains by a primitive ARRIVING.
  'src/ui/svelte/components/Avatar.svelte',
  // Issue 1782: the three instruments arrive over the fill leaf, which gains its own frame.
  'src/ui/svelte/components/BandedBar.svelte',
  // Issue 1518: the button, on the two journal frames whose run action bar draws its roles.
  'src/ui/svelte/components/Button.svelte',
  // Issue 1505: the widened standing statement, the FIRST entry whose primitive earned its frames by
  // re-authoring rather than by a new state, and — with `EmptyState` — moved here by issue 1710.
  'src/ui/svelte/components/Callout.svelte',
  // Issue 1508: the percentage slider, and the second key gained by a family being RE-ROOTED rather
  // than by a component arriving or acquiring a state.
  'src/ui/svelte/components/ChanceSlider.svelte',
  // Issue 1518: the chip, on the player frame whose recipe header and rows draw it.
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/ChipFrame.svelte',
  // Issue 2510: the requirement row family, each part on the states that draw it.
  'src/ui/svelte/components/ChoiceGroup.svelte',
  'src/ui/svelte/components/ChoiceGroupAwardHeader.svelte',
  // Issue 1509: the editor tab strip, and the third key gained by neither of the two routes above —
  // the component did not acquire a state and it did not arrive.
  'src/ui/svelte/components/ChoiceOptionList.svelte',
  // Issue 1782: the data table, on the drop rules card and the crafting IO table.
  'src/ui/svelte/components/DataTable.svelte',
  // Issue 2006: the die tiles, a primitive ARRIVING, on the simulator's two rolled count frames.
  'src/ui/svelte/components/DiceTiles.svelte',
  // Issue 2862: the disclosure card, a primitive arriving, on its published specimen and the
  // standalone frames.
  'src/ui/svelte/components/Disclosure.svelte',
  'src/ui/svelte/components/EditorTabs.svelte',
  'src/ui/svelte/components/EditorValidationSurface.svelte',
  'src/ui/svelte/components/EmptyState.svelte',
  // The player window's shared top bar was here until issue 1500, and its ABSENCE is the point.
  'src/ui/svelte/components/EssencePool.svelte',
  'src/ui/svelte/components/EssenceSourceSelector.svelte',
  'src/ui/svelte/components/Field.svelte',
  'src/ui/svelte/components/FillBar.svelte',
  'src/ui/svelte/components/FilterBar.svelte',
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/IconPicker.svelte',
  // Issue 1521: the strip of current values, on the check card's facts and the stamina pool.
  'src/ui/svelte/components/InfoStrip.svelte',
  'src/ui/svelte/components/InspectorCard.svelte',
  'src/ui/svelte/components/ItemDropZone.svelte',
  // Issue 1505: the uppercase micro-label, on sixteen converted eyebrow sites.
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/KindAdder.svelte',
  'src/ui/svelte/components/ListRow.svelte',
  // Issue 2548: a browse list's loading and error forms, on the three frames that draw them.
  'src/ui/svelte/components/ListState.svelte',
  // Issue 1782: the log list, on the journal's Finished list with a failed and a selected entry.
  'src/ui/svelte/components/LogList.svelte',
  // Issue 1506: the app's ONE art tile, after it absorbed both crafting thumbnails. ONE frame,
  // because one STATE is what neither representative frame reaches: a TINTED glyph-chip tile.
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/components/Meter.svelte',
  // Issue 2021: the modal chrome's banded frame, which every dialog draws since epic 1997.
  'src/ui/svelte/components/Modal.svelte',
  // Issue 1458: the pill multi-select's add menu became a `SearchablePopover`, which left the
  // component exactly one painted rule of its own — the at-cap trigger treatment — and that rule
  // had to be re-anchored through `:global()` because the button is the primitive's element now.
  'src/ui/svelte/components/ModifierPillSelect.svelte',
  // Issue 1777: the app navigation and its labelled rows, on both rail states and the player shell.
  'src/ui/svelte/components/NavSidebar.svelte',
  'src/ui/svelte/components/NavSidebarRows.svelte',
  // Issue 1505: the surface that reports something that just happened.
  'src/ui/svelte/components/Notice.svelte',
  'src/ui/svelte/components/OutcomeLadder.svelte',
  // Issue 1777: the page header, on the Tool library and Tool editor frames.
  'src/ui/svelte/components/PageHeader.svelte',
  // Issue 1518: the pager, on the player frames that draw its persistent and threshold forms.
  'src/ui/svelte/components/Pagination.svelte',
  'src/ui/svelte/components/PickerRow.svelte',
  'src/ui/svelte/components/PickerRowAmount.svelte',
  'src/ui/svelte/components/PickerRowKindMenu.svelte',
  'src/ui/svelte/components/PickerRowNameField.svelte',
  'src/ui/svelte/components/PickerRowRangeCell.svelte',
  'src/ui/svelte/components/PickerRowRewardBody.svelte',
  // Issue 2861: the anchored popover, on its specimen mounted through the seam, and on the Preview's
  // `-choose-tiers`, `-choose-own-tier` and `-many-tiers` frames (issue 3144).
  'src/ui/svelte/components/Popover.svelte',
  'src/ui/svelte/components/RadioCardGroup.svelte',
  // Issue 1782: the inspector rail section, on a frame of each of its three inspectors.
  'src/ui/svelte/components/Rail.svelte',
  // Issue 2431: the range bar's marker, on the time-of-day bar's frame, its only caller's.
  'src/ui/svelte/components/RangeBarMarker.svelte',
  // Issue 1518: the requirement chooser, on the frame that opens it on a choice slot.
  'src/ui/svelte/components/RequirementChooser.svelte',
  // Issue 2465: the expression field, on the seventeen frames that draw it.
  'src/ui/svelte/components/RollDataExpressionInput.svelte',
  // Issue 2512: the routing line, on a routed result set in each mode and its open Assign panel.
  'src/ui/svelte/components/RouteSources.svelte',
  // Issue 2513: the routing overview, on the salvage well's outcome routing.
  'src/ui/svelte/components/RoutingOverview.svelte',
  // Issue 1512: the product's ONE row disclosure, promoted on its second importer. Its frame is the
  // open step row, where `aria-expanded="true"` over a visible body is the only state in which the
  // control is more than a chevron. It sorts here rather than beside the entry it arrived with.
  'src/ui/svelte/components/RowDisclosure.svelte',
  // Issue 1782: the rule row and its sentence, on an opened trigger, presets and a drop modifier.
  'src/ui/svelte/components/RuleRow.svelte',
  'src/ui/svelte/components/RuleSentence.svelte',
  // THE searchable picker. This list is compared against `Object.keys(...).sort()`, so the entry
  // sits here rather than four lines up because issue 1500 moved the file from
  // `apps/manager/SearchablePopover.svelte` into `components/` — which changes nothing about the
  // override itself and everything about where it sorts.
  'src/ui/svelte/components/RunActionBar.svelte',
  'src/ui/svelte/components/RunProgress.svelte',
  'src/ui/svelte/components/SearchField.svelte',
  'src/ui/svelte/components/SearchablePopover.svelte',
  // Issue 1719: the picker's portaled panel, extracted as an internal part of the entry above. It
  // sorts immediately after its parent, which is the whole reason the part is named for the part
  // rather than for a new piece of vocabulary. Its entry names fifteen frames against the
  // parent's ten, because every caller that opens a panel draws this file and only this file.
  'src/ui/svelte/components/SearchablePopoverPanel.svelte',
  // Issue 1516: the track, whose 30px inline rung only the requirement row's amount toggle draws.
  'src/ui/svelte/components/SegmentedControl.svelte',
  // Issue 1504: the app's own select.
  'src/ui/svelte/components/Select.svelte',
  // Issue 1373, round 5: the box's `sm` SIZE has one caller — the Tool Studio's prerequisite row
  // — and neither representative frame draws it. Its override names the one frame that does.
  'src/ui/svelte/components/SelectionCheckbox.svelte',
  // Issue 2512: the set card, on the frames that draw each kind of set.
  'src/ui/svelte/components/SetCard.svelte',
  // Issue 1782: the set picker, in its session form and its staged form's four states.
  'src/ui/svelte/components/SetPicker.svelte',
  // Issue 1505: the at-a-glance figure. It sorts HERE rather than after `StatusToggle` because this
  // list is compared against `Object.keys(...).sort()` and `'B'` < `'u'`.
  'src/ui/svelte/components/SlotRow.svelte',
  'src/ui/svelte/components/SlotTile.svelte',
  // Issue 1512: the product's ONE ordered list. It never enters `PRIMITIVES_WITH_NO_FRAME` at all,
  // because it arrives with three named frames — the surfaces whose row geometry moved — rather
  // than with the representative pair, which would publish two frames that do not contain it.
  'src/ui/svelte/components/SortableList.svelte',
  'src/ui/svelte/components/StageBars.svelte',
  'src/ui/svelte/components/StageCard.svelte',
  'src/ui/svelte/components/StageNav.svelte',
  'src/ui/svelte/components/StatBox.svelte',
  'src/ui/svelte/components/StatusToggle.svelte',
  'src/ui/svelte/components/Stepper.svelte',
  'src/ui/svelte/components/ThresholdBandStrip.svelte',
  // Issue 2424: the published tier track, on its specimen mounted through the seam.
  'src/ui/svelte/components/TierTrack.svelte',
  // Issues 2257 and 2459: the tint palette and its trigger, on the frames that draw a selected swatch.
  'src/ui/svelte/components/TintPicker.svelte',
  'src/ui/svelte/components/TintPickerButton.svelte',
  // Issue 2901: the swatch strip, on the frames that draw the inline strip.
  'src/ui/svelte/components/TintSwatches.svelte',
  'src/ui/svelte/components/ToggleCard.svelte',
  // Issue 1782: the typeahead, on the limits tab and each site's open list.
  'src/ui/svelte/components/Typeahead.svelte',
  // Issue 2412: the list and grid switch, on the essence browser's list and its grid.
  'src/ui/svelte/components/ViewToggle.svelte',
  // Issue 2008: the well below a card, a primitive ARRIVING, on the Formula card's option groups.
  'src/ui/svelte/components/Well.svelte',
  // Issue 1515: THE SHEET, and the first key here that is not a component path. It sorts last
  // because this list is compared against `Object.keys(...).sort()` and `'src/'` < `'styles/'`.
  'src/ui/svelte/components/WorldClockChip.svelte',
  // Issue 2321: the cross-reference list, on the inventory inspector, a tool's Required for and an
  // essence's Contributing.
  'src/ui/svelte/components/XrefList.svelte',
  'src/ui/svelte/components/YieldScale.svelte',
  'src/ui/svelte/components/pickerRowKinds.js',
  'src/ui/svelte/components/resultGroupEdits.js',
  'src/ui/svelte/components/resultRows.js',
  'styles/fabricate.css',
];

/**
 * Every `sourceMatches` pattern that names a file `BROAD_SIGNAL_PATTERN` also matches, as `<case
 * id> :: <pattern source>` (issue 1509).
 */
const BROAD_SHADOWED_SOURCE_MATCHES = [
  String.raw`coverage-theme-light-manager :: ^src\/ui\/theme\.js$`,
  String.raw`coverage-theme-light-manager :: ^styles\/fabricate\.css$`,
  String.raw`coverage-theme-light-player :: ^src\/ui\/theme\.js$`,
  String.raw`coverage-theme-light-player :: ^styles\/fabricate\.css$`,
  String.raw`manager-world-downtime-test-companion-chrome :: ^src\/ui\/svelte\/components\/Chip\.svelte$`,
  String.raw`manager-world-downtime-test-companion-chrome :: ^src\/ui\/svelte\/components\/Medallion\.svelte$`,
  String.raw`manager-world-downtime-test-companion-chrome :: ^styles\/fabricate\.css$`,
  String.raw`manager-world-downtime-test-companion-installed :: ^styles\/fabricate\.css$`,
  String.raw`manager-world-downtime-test-companion-rollup :: ^styles\/fabricate\.css$`,
  String.raw`manager-world-downtime-test-companion-tab-navigation :: ^styles\/fabricate\.css$`,
  String.raw`manager-world-parties-card-stacked-680 :: ^styles\/fabricate\.css$`,
  String.raw`manager-world-parties-last-page :: ^src\/ui\/svelte\/components\/Pagination\.svelte$`,
  String.raw`manager-world-parties-stacked :: ^styles\/fabricate\.css$`,
  String.raw`manager-world-travel-default-collapsed :: ^styles\/fabricate\.css$`,
  String.raw`manager-world-travel-expanded-neutral :: ^styles\/fabricate\.css$`,
  String.raw`manager-world-travel-long-label-focus :: ^styles\/fabricate\.css$`,
  String.raw`manager-world-travel-ungated :: ^styles\/fabricate\.css$`,
  String.raw`manager-world-travel-with-gathering-expanded :: ^styles\/fabricate\.css$`,
];

/**
 * Broad-signal components that no frame in the registry renders. Each later primitive extraction in
 * this programme removes its own entry; the only accepted edits are a REMOVAL (issue 1116) and a
 * RE-KEY between the two primitive directories, which holds the length (issue 1710).
 */
const PRIMITIVES_WITH_NO_FRAME = ['src/ui/svelte/components/CollapsibleGroupHeader.svelte'];

test('the inputs every property below quantifies over are alive', () => {
  // A guard that stopped looking at anything must not keep reporting success.
  assert.ok(
    RENDER_FILES.length > 100,
    `expected a populated render-file walk, got ${RENDER_FILES.length}`
  );
  assert.ok(
    RENDER_FILES.some((file) => file.split('/').length > 4),
    'the render-file walk reached no nested file, so it is not recursing'
  );
  assert.ok(BROAD_SIGNAL_FILES.length > 0, 'BROAD_SIGNAL_PATTERN matched nothing on disk');
  assert.ok(RULED_OUT.length > 0, 'the ruled-out register is empty');
  assert.ok(
    PUBLISHING_CASE_IDS.size > 0,
    'no case publishes, so override values cannot be checked'
  );
});

test('a primitive neither appears nor vanishes without a register row (issue 1495)', (t) => {
  // Counts are the base's plus this diff's own rows, never a literal a PR hand-edits.
  const base = registerBase();
  if (base.skipped) return t.skip(base.skipped);
  const head = headManifest();
  const paths = (rows) => rows.map((row) => row.path);
  assertMovedByDiff(
    'shipped primitive rows',
    paths(base.manifest.designSystemPrimitives),
    paths(head.designSystemPrimitives),
    DESIGN_SYSTEM_PRIMITIVES.length
  );
  assertMovedByDiff(
    'recorded non-member rows',
    paths(base.manifest.notAPrimitive),
    paths(head.notAPrimitive),
    NOT_A_PRIMITIVE.length
  );
  // The component files and the rows must move together: a file with no row, or a row whose file
  // went, shows here by name.
  const rowPaths = (manifest) => [
    ...paths(manifest.designSystemPrimitives),
    ...paths(manifest.notAPrimitive),
  ];
  const baseRows = new Set(rowPaths(base.manifest).filter(isPrimitiveFile));
  const headRows = new Set(rowPaths(head).filter(isPrimitiveFile));
  assert.deepEqual(
    base.files.added.filter((file) => !headRows.has(file)),
    [],
    'a component joined a primitive directory without a manifest row'
  );
  assert.deepEqual(
    base.files.removed.filter((file) => headRows.has(file)),
    [],
    'a component left a primitive directory and its manifest row stayed'
  );
  assert.deepEqual(
    [...headRows].filter((file) => !baseRows.has(file) && !base.files.added.includes(file)),
    [],
    'a manifest row appeared for a component the diff did not add'
  );
  assert.deepEqual(
    [...baseRows].filter((file) => !headRows.has(file) && !base.files.removed.includes(file)),
    [],
    'a manifest row vanished while its component file stayed'
  );
});

test('BROAD_SIGNAL_PATTERN emits exactly the pinned source', () => {
  assert.equal(
    BROAD_SIGNAL_PATTERN.source,
    EXPECTED_BROAD_SIGNAL_SOURCE,
    'the broad-signal set changed. That is a routing change for every UI PR: widening it takes ' +
      "frames away from the cases that claim a file, narrowing it hands a primitive's evidence " +
      'to whichever cases happen to name its path. Accept it by updating this pin deliberately.'
  );
  assert.equal(BROAD_SIGNAL_PATTERN.source.length, 117);
});

test('(a) every override key is a broad-signal file that exists on disk', () => {
  assert.deepEqual(
    Object.keys(BROAD_SIGNAL_CASE_OVERRIDES).sort(),
    EXPECTED_OVERRIDE_KEYS,
    'the override domain changed; see EXPECTED_OVERRIDE_KEYS for why it is pinned'
  );
  for (const key of EXPECTED_OVERRIDE_KEYS) {
    assert.ok(
      BROAD_SIGNAL_PATTERN.test(key),
      `${key} is not a broad signal, so selectRenderFileCases never reaches its override — it ` +
        'would be consulted through the case sourceMatches instead, and this entry is dead'
    );
    assert.ok(existsSync(path.join(REPO_ROOT, key)), `${key} does not exist; the override is dead`);
  }
});

test('(a) every override value names a case that publishes', () => {
  const entries = Object.entries(BROAD_SIGNAL_CASE_OVERRIDES);
  assert.ok(entries.length > 0, 'the override table is empty, so this property has no domain');
  for (const [key, caseIds] of entries) {
    assert.ok(caseIds.length > 0, `${key} overrides to no case at all`);
    for (const caseId of caseIds) {
      // `mapChangedFilesToCases` filters on `selected.has(id) && viewCase.publish`, so a bogus id
      // and an unpublishable one fail the same silent way: the primitive keeps publishing the
      // representative pair and the entry looks like it worked.
      assert.ok(
        PUBLISHING_CASE_IDS.has(caseId),
        `${key} overrides to '${caseId}', which is not the id of a publishing case. The entry is ` +
          'silently dropped and the primitive still publishes only the representative pair.'
      );
    }
  }
});

test('(a) the two primitives issue 1116 named now publish a frame that renders them', () => {
  const selectedFor = (file) => mapChangedFilesToCases([file]).map((viewCase) => viewCase.id);

  const stepperCases = selectedFor('src/ui/svelte/components/Stepper.svelte');
  assert.ok(
    stepperCases.includes('manager-gathering-economy-actors'),
    `a Stepper change selected ${JSON.stringify(stepperCases)}, none of which renders a stepper`
  );
  assert.ok(
    stepperCases.includes('manager-checks-parity-outcomes-multiply'),
    `a Stepper change selected ${JSON.stringify(stepperCases)}, none of which reaches its endpoint`
  );

  // Containment, not equality: the shipped selectors are scoped ('.fabricate-manager
  // [data-band-strip-band]'), so an equality criterion would fail a correct implementation.
  const selectorsOf = (caseIds) =>
    caseIds
      .map((id) => VIEW_LAB_CASES.find((viewCase) => viewCase.id === id)?.expectSelector ?? '')
      .join(' ');
  assert.ok(
    selectorsOf(stepperCases).includes('[data-stepper-endpoint]'),
    `no selected case anchors on the null endpoint: ${JSON.stringify(stepperCases)}`
  );
  const stripCases = selectedFor('src/ui/svelte/components/ThresholdBandStrip.svelte');
  const stripSelectors = selectorsOf(stripCases);
  assert.ok(
    stripSelectors.includes('[data-band-strip-band]'),
    `no selected case anchors on a band: ${JSON.stringify(stripCases)}`
  );
  assert.ok(
    stripSelectors.includes('[data-band-strip-handle]'),
    `no selected case anchors on a drag handle: ${JSON.stringify(stripCases)}`
  );
});

test('(a) the older overrides still name the frame that renders their state', () => {
  // The DOMAIN is pinned above and the VALUES have to be pinned too, one primitive at a time,
  // because a value is only ever wrong in a way no other assertion can see: repoint an override at
  // a case id that is already in the representative pair and the selection is unchanged, the entry
  // still resolves, and the primitive silently goes back to publishing frames that do not contain
  // it.
  const expectations = [
    [
      'src/ui/svelte/components/TintPicker.svelte',
      'manager-gathering-biome-colour-popover-cursor',
      'the one frame that draws the keyboard cursor on a tile that is not selected',
    ],
    [
      'src/ui/svelte/components/TintPicker.svelte',
      'manager-gathering-biome-colour-popover-cursor-selected',
      'the one frame that draws the cursor and the selected ring on one tile',
    ],
    [
      'src/ui/svelte/components/IconPicker.svelte',
      'manager-system-edit-lists',
      'the one case whose steps click an icon-picker trigger — everything this primitive presents ' +
        'exists only in the open popover, and neither representative frame opens one',
    ],
    [
      'src/ui/svelte/components/EmptyState.svelte',
      'manager-systems-empty',
      'the frame that draws the dashed empty panel, and the one `docs/help/quickstart.md` Step 1 ' +
        'embeds — both representative frames are POPULATED states',
    ],
    // The `note` variant (issue 1373) released the panel entirely for an empty inside an overlay
    // the product has already bounded — a picker popover.
    [
      'src/ui/svelte/components/EmptyState.svelte',
      'world-tool-entry-on-break-repair-tag-picker-empty',
      'the frame that draws the `note` variant inside the picker popover it was made for — both ' +
        'representative frames are populated states',
    ],
    // The link field's other hosts (issue 2466): one frame of each, beside the world Tool screens.
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'world-component-entry-definition',
      'the frame that draws the compact prompt, on its one caller`s source card',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'world-component-catalogue',
      'the frame that draws the empty prompt above the world component catalogue',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'world-essence-entry',
      'the frame that draws a linked zone with no name, named by its uuid line',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'manager-environment-edit-scene-linked',
      'the one frame that draws a linked document`s image in the tile',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'manager-environment-edit-scene-unlinked-narrow',
      'the frame that draws the empty prompt in the scene card at 1000px',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'manager-recipe-item-overview',
      'the frame that draws a linked source with its image, a hint and both actions in a column',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'manager-essence-edit-on-craft',
      'the frame that draws a missing link with a hint and a subline',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'manager-checks-crafting-dynamic-dc',
      'the frame that draws the empty prompt in the Checks card`s DC macro well',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'manager-checks-v3-count-additional-dice-macro',
      'the frame that draws a linked well beside an empty one',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'manager-checks-v3-count-additional-dice-macro-narrow',
      'the frame that draws a linked well beside an empty one near the 220px floor',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'manager-checks-v3-count-additional-dice-macro-pair',
      'the frame that draws two linked wells, each with a uuid and two actions',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'manager-checks-v3-count-additional-dice-macro-pair-narrow',
      'the frame that draws two linked wells near the 220px floor',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'manager-component-complications-macro-linked',
      'the frame that draws the complication macro zone linked, with its uuid line under the name',
    ],
    [
      'src/ui/svelte/components/ItemDropZone.svelte',
      'manager-component-complications-macro-missing',
      'the frame that draws a missing zone`s alert chip and its Relink over unlink',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'interactables-browser-tasks',
      'the one caller whose tab entries carry no icon, so the only frame that draws the ' +
        'glyph-less strip',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'manager-world-downtime-tracking-described',
      'the frame that draws the premium padlock and the wide strip`s description above its own tab',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'manager-world-downtime-narrow-settings',
      'the frame that draws the strip wrapped, with its last tab`s description at the card`s end',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'manager-component-edit-validation',
      'the frame that draws the strip as a row of the component entry column',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'player-gathering-events',
      'a frame that draws the strip outside the manager',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'manager-tool-parity-06-breakage-900x700',
      'the one frame in the tool strip`s 832 to 900px rung, where it wraps',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'manager-tool-parity-05-validation-1280x720',
      'the frame that draws the Tool editor`s strip on its Validation tab at 1280px',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'manager-essence-edit-validation',
      'the frame that draws the Essence editor`s strip on its Validation tab',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'manager-recipe-edit-validation',
      'the frame that draws the Recipe editor`s strip on its Validation tab',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'manager-gathering-task-editor-normal',
      'the frame that draws the Gathering task editor`s strip',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'world-component-entry-validation',
      'the frame that draws the World Component entry`s strip on its Validation tab',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'world-essence-entry',
      'the frame that draws the World Essence entry`s strip',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'world-tool-entry-validation',
      'the frame that draws the World Tool entry`s strip on its Validation tab',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'player-salvage',
      'a second frame that draws the strip outside the manager, in the player app`s inventory',
    ],
    [
      'src/ui/svelte/components/EditorTabs.svelte',
      'manager-published-tabs-specimen',
      'the specimen that mounts the strip through the published seam, keyboard-selected',
    ],
    [
      'src/ui/svelte/components/RadioCardGroup.svelte',
      'manager-published-option-cards-specimen',
      'the specimen that mounts the group through the published seam, keyboard-chosen',
    ],
    [
      'src/ui/svelte/components/SegmentedControl.svelte',
      'manager-published-segmented-specimen',
      'the specimen that mounts the control through the published seam, keyboard-chosen',
    ],
    [
      'src/ui/svelte/components/Callout.svelte',
      'manager-essence-edit-unscoped-on-craft',
      'the one frame that draws the `items` form, the essence On craft primer',
    ],
    [
      'src/ui/svelte/apps/manager/IconFactRow.svelte',
      'world-essence-catalogue',
      'a frame that draws the `rule` density as catalogue cards',
    ],
    [
      'src/ui/svelte/components/InfoStrip.svelte',
      'player-crafting-check-descriptor-under-resolved',
      'the frame that draws the check strip with its target source fact',
    ],
    [
      'src/ui/svelte/components/InfoStrip.svelte',
      'player-crafting-check-formula-unresolved',
      'the one frame that draws the check strip over its danger notice',
    ],
    [
      'src/ui/svelte/components/InfoStrip.svelte',
      'player-gathering-economy-strip',
      'the one frame that draws the stamina pool strip',
    ],
    [
      'src/ui/svelte/components/NavSidebarRows.svelte',
      'manager-world-travel-with-gathering-expanded',
      'the one frame that measures an open group box whose parent is not the current route',
    ],
    [
      'src/ui/svelte/components/NavSidebarRows.svelte',
      'manager-recipes-normal',
      'a frame that measures an open group box on its own route',
    ],
    [
      'src/ui/svelte/components/RunActionBar.svelte',
      'fabricate-journal-lifecycle-waiting-auto-eligible',
      'the one frame that draws the completion switch and its kicker',
    ],
    [
      'src/ui/svelte/components/ActionMenu.svelte',
      'manager-recipe-edit-ingredients-adder-menu',
      'the ingredient set`s adder menu, the results adder`s sibling',
    ],
  ];
  for (const [file, caseId, because] of expectations) {
    assert.ok(
      BROAD_SIGNAL_CASE_OVERRIDES[file].includes(caseId),
      `${file} no longer overrides to '${caseId}', ${because}`
    );
    const selected = mapChangedFilesToCases([file]).map((viewCase) => viewCase.id);
    assert.ok(
      selected.includes(caseId),
      `a ${file} change selected ${JSON.stringify(selected)}, which does not include '${caseId}'`
    );
  }
});

test('(a) the three player-window overrides name a frame that draws the primitive', () => {
  // Each expected id is a player frame outside the representative pair, so repointing an entry
  // at the pair, or at a manager frame, reds here rather than passing as an unchanged selection.
  // A third member lists the specimens a published primitive also names (issue 2448).
  const expectations = [
    [
      'src/ui/svelte/components/Chip.svelte',
      ['player-crafting-simple'],
      [
        'manager-published-leaves-specimen',
        'manager-published-chip-forms-specimen',
        'manager-recipes-narrow-status-row',
        'manager-recipes-inspector-cant-enable',
      ],
    ],
    [
      'src/ui/svelte/components/Button.svelte',
      [
        'fabricate-journal-lifecycle-ready-single',
        'fabricate-journal-lifecycle-cancel-confirmation',
      ],
      [
        'manager-published-leaves-specimen',
        'manager-published-controls-specimen',
        'manager-published-buttons-specimen',
        'manager-published-button-forms-specimen',
        'manager-published-companion-forms-specimen',
        'manager-published-companion-forms-accent-focus',
        'manager-published-companion-forms-urgent-focus',
        'manager-published-button-roles-specimen',
        'manager-published-button-roles-confirm-focus',
        'published-standalone',
        'published-standalone-light',
        'published-standalone-in-window',
      ],
    ],
    [
      'src/ui/svelte/components/Pagination.svelte',
      ['player-inventory', 'player-crafting-simple'],
      [
        'world-tool-catalogue-page-two',
        'player-journal-stacked',
        'manager-published-pagination-specimen',
        'manager-published-pagination-size-specimen',
        'published-standalone',
        'published-standalone-light',
        'published-standalone-in-window',
      ],
    ],
  ];
  for (const [file, caseIds, specimens = []] of expectations) {
    assert.deepEqual(
      [...BROAD_SIGNAL_CASE_OVERRIDES[file]],
      [...caseIds, ...specimens],
      `${file} names its frames`
    );
    const selected = mapChangedFilesToCases([file]);
    for (const caseId of caseIds) {
      const viewCase = selected.find((candidate) => candidate.id === caseId);
      assert.ok(Boolean(viewCase), `a ${file} change does not select '${caseId}'`);
      assert.ok(viewCase.kinds.includes('player'), `'${caseId}' is not a player-window frame`);
    }
  }

  // The button's frames anchor on the controls the run action bar renders through it.
  const anchors = BROAD_SIGNAL_CASE_OVERRIDES['src/ui/svelte/components/Button.svelte']
    .map((id) => VIEW_LAB_CASES.find((viewCase) => viewCase.id === id)?.expectSelector ?? '')
    .join(' ');
  for (const action of ['primary', 'cancel-confirm', 'cancel-keep']) {
    assert.ok(
      anchors.includes(`[data-run-action="${action}"]`),
      `no Button frame anchors on the run action bar's ${action} control`
    );
  }
});

test('(a) a search field change publishes every surface the 38px shell moved, and a compact one', () => {
  const file = 'src/ui/svelte/components/SearchField.svelte';
  const selected = new Set(mapChangedFilesToCases([file]).map((viewCase) => viewCase.id));
  for (const caseId of [
    'manager-recipes-normal',
    'manager-recipes-narrow',
    'manager-books-scrolls-normal',
    'manager-gathering-tasks-browse-normal',
    'manager-default-selection',
    'manager-access-recipe-selected',
    'manager-tool-parity-01-library-1280x720',
    // The compact form, which the 38px shell must leave pixel-identical.
    'world-component-entry-systems',
    // The specimen of the published sizes and count (issue 2849).
    'manager-published-search-forms-specimen',
  ]) {
    assert.ok(selected.has(caseId), `a ${file} change does not select '${caseId}'`);
  }
});

test("(a) an AppTitleBar change publishes the title band's frames", () => {
  const file = 'src/ui/svelte/components/AppTitleBar.svelte';
  const frames = [
    'manager-default-selection',
    'manager-systems-empty',
    'manager-selected-normal',
    'manager-rail-expanded',
    'manager-rail-collapsed',
    'manager-selected-stacked',
    'manager-world-downtime-test-companion-installed',
  ];
  assert.deepEqual(
    [...(BROAD_SIGNAL_CASE_OVERRIDES[file] ?? [])],
    frames,
    `${file} names its frames`
  );
  const selected = new Set(mapChangedFilesToCases([file]).map((viewCase) => viewCase.id));
  for (const caseId of frames) {
    assert.ok(selected.has(caseId), `an AppTitleBar change does not select '${caseId}'`);
  }
});

test('(a) an XrefList change publishes the inspector and its two cross-reference frames', () => {
  const selected = mapChangedFilesToCases(['src/ui/svelte/components/XrefList.svelte']).map(
    (viewCase) => viewCase.id
  );
  for (const caseId of [
    'player-inventory',
    'player-inventory-xref-tool',
    'player-inventory-xref-essence',
  ]) {
    assert.ok(selected.includes(caseId), `an XrefList change does not select '${caseId}'`);
  }
});

test('(a) a TierTrack change publishes its specimen mounted through the seam', () => {
  const selected = mapChangedFilesToCases(['src/ui/svelte/components/TierTrack.svelte']).map(
    (viewCase) => viewCase.id
  );
  assert.ok(
    selected.includes('manager-published-tier-track-specimen'),
    'a TierTrack change does not select its specimen'
  );
});

test('(a) a change to each leaf issue 2448 published, or to a primitive one draws, selects the leaves specimen', () => {
  for (const name of [
    'Avatar',
    'Medallion',
    'FillBar',
    'Meter',
    'BandedBar',
    'StatBox',
    'InfoStrip',
    'Kicker',
    'Chip',
    'Rail',
    'InspectorCard',
    'EmptyState',
    'Notice',
    'Button',
  ]) {
    const selected = mapChangedFilesToCases([`src/ui/svelte/components/${name}.svelte`]).map(
      (viewCase) => viewCase.id
    );
    assert.ok(
      selected.includes('manager-published-leaves-specimen'),
      `a ${name} change does not select the published leaves specimen`
    );
  }
});

/** `file`'s broad-signal override names exactly `frames`, in order, and a change to it selects each. */
function assertBroadSignalFrames(file, frames) {
  assert.deepEqual(
    [...(BROAD_SIGNAL_CASE_OVERRIDES[file] ?? [])],
    frames,
    `${file} names its frames`
  );
  const selected = new Set(mapChangedFilesToCases([file]).map((viewCase) => viewCase.id));
  for (const caseId of frames) {
    assert.ok(
      selected.has(caseId),
      `a ${path.basename(file, '.svelte')} change does not select '${caseId}'`
    );
  }
}

test('(a) a Stepper change publishes its two frames, then the four specimens that mount it through the seam, then the three that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/Stepper.svelte';
  const frames = [
    'manager-gathering-economy-actors',
    'manager-checks-parity-outcomes-multiply',
    'manager-published-steppers-specimen',
    'manager-published-steppers-button-focus',
    'manager-published-button-forms-specimen',
    'manager-published-companion-forms-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a Select change publishes its four frames, then the three specimens that mount it through the seam, then the four that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/Select.svelte';
  const frames = [
    'manager-recipes-bulk-edit-check-tier',
    'manager-recipe-edit-ingredients-kind-list',
    'manager-component-edit-category-list',
    'interactables-manager-region-open',
    'manager-published-select-specimen',
    'manager-published-select-layer',
    'manager-published-select-fill-specimen',
    'manager-published-select-modal-dialog',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-select-open',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a StageBars change publishes its two run frames, then the three specimens that mount it through the seam, then the closed workpiece record', () => {
  const file = 'src/ui/svelte/components/StageBars.svelte';
  const frames = [
    'fabricate-journal-lifecycle-past-stage',
    'fabricate-journal-lifecycle-waiting-auto-eligible',
    'manager-published-stage-bars-specimen',
    'manager-published-stage-bars-forms-specimen',
    'player-journal-iterative-history',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a Field change publishes its twelve frames, then the three specimens that mount it through the seam, then the three that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/Field.svelte';
  const frames = [
    'manager-gathering-task-editor-normal',
    'manager-system-edit-normal',
    'manager-recipe-edit-results-currency-body-filled',
    'manager-recipe-edit-results-currency-body-empty',
    'manager-selected-condition-select-long-option',
    'manager-checks-crafting-trigger-break-tools',
    'manager-gathering-task-stamina-modifier-list',
    'world-tool-entry',
    'interactables-config-configured',
    'manager-component-edit-salvage',
    'player-crafting-roll-prompt-basic',
    'manager-import-folder-mapping',
    'manager-published-field-specimen',
    'manager-published-field-forms-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a Well change publishes its three frames, then the three specimens that mount it through the seam, then the three that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/Well.svelte';
  const frames = [
    'manager-checks-crafting-advantage-keep',
    'manager-checks-v3-count-under',
    'player-crafting-roll-prompt-count-additional',
    'manager-published-well-specimen',
    'manager-published-card-tones-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a Callout change publishes its four frames, then the three specimens that mount it through the seam', () => {
  const file = 'src/ui/svelte/components/Callout.svelte';
  const frames = [
    'manager-tool-parity-04-requirements-1280x720',
    'player-salvage',
    'manager-recipe-edit-results-failure-policy-never-present',
    'manager-essence-edit-unscoped-on-craft',
    'manager-published-callout-specimen',
    'manager-published-callout-actions-specimen',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) an IconButton change publishes its two frames, then the three specimens that mount it through the seam, then the three that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/IconButton.svelte';
  const frames = [
    'world-modifiers',
    'manager-environment-edit-blind-weights',
    'manager-published-icon-buttons-specimen',
    'manager-published-button-forms-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a StatusToggle change publishes its seven frames, then the three that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/StatusToggle.svelte';
  const frames = [
    'manager-system-edit-normal',
    'coverage-mode-routed-check-checks',
    'manager-tool-parity-04-requirements-1280x720',
    'manager-published-controls-specimen',
    'manager-published-buttons-specimen',
    'manager-published-toggles-specimen',
    'manager-published-toggle-labels-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) an InspectorCard change publishes its frames, then the specimen of its published tones, then the three that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/InspectorCard.svelte';
  const frames = [
    'manager-essences-disabled-in-use',
    'coverage-mode-routed-check-checks',
    'manager-published-leaves-specimen',
    'manager-tool-parity-01-library-1280x720',
    'manager-world-travel-realms-normal',
    'manager-world-travel-map-normal',
    'manager-world-travel-map-empty',
    'manager-published-card-tones-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) an EditorTabs change publishes its twenty frames, then the specimen that mounts it through the seam, then the three that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/EditorTabs.svelte';
  const frames = [
    'manager-system-edit-normal',
    'manager-recipe-item-overview',
    'manager-recipe-item-validation',
    'manager-checks-section-badged-and-dotted',
    'manager-environment-edit-events',
    'manager-knowledge-learned-lost-copy',
    'interactables-browser-tasks',
    'manager-world-downtime-tracking-described',
    'manager-world-downtime-narrow-settings',
    'manager-tool-parity-05-validation-1280x720',
    'manager-tool-parity-06-breakage-900x700',
    'manager-essence-edit-validation',
    'manager-recipe-edit-validation',
    'manager-gathering-task-editor-normal',
    'manager-component-edit-validation',
    'world-component-entry-validation',
    'world-essence-entry',
    'world-tool-entry-validation',
    'player-salvage',
    'player-gathering-events',
    'manager-published-tabs-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a RadioCardGroup change publishes its six frames, then the two specimens that mount it through the seam, then the three that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/RadioCardGroup.svelte';
  const frames = [
    'world-tool-entry-requirements',
    'manager-tool-parity-03-breakage-1280x720',
    'player-crafting-ingredient-routed',
    'manager-crafting-settings',
    'manager-checks-crafting-modifiers',
    'fabricate-journal-lifecycle-ingredient-route',
    'manager-published-option-cards-specimen',
    'manager-published-option-cards-manual',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a SegmentedControl change publishes its two frames, then the three specimens that mount it through the seam, then the three that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/SegmentedControl.svelte';
  const frames = [
    'manager-recipe-edit-results-rolled',
    'player-journal-stacked',
    'manager-published-segmented-specimen',
    'manager-published-segmented-forms-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a Pagination change publishes its four frames, then the three specimens that mount it through the seam, then the three that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/Pagination.svelte';
  const frames = [
    'player-inventory',
    'player-crafting-simple',
    'world-tool-catalogue-page-two',
    'player-journal-stacked',
    'manager-published-pagination-specimen',
    'manager-published-pagination-size-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) an IconPicker change publishes its frame, then the four specimens that mount it through the seam, then the four that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/IconPicker.svelte';
  const frames = [
    'manager-system-edit-lists',
    'manager-published-icon-picker-specimen',
    'manager-published-icon-picker-choice',
    'manager-published-companion-forms-specimen',
    'manager-published-icon-picker-forms-specimen',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-icon-picker-open',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a Modal change publishes its five frames, then the four specimens that mount it through the seam, then the one that opens it with no Fabricate root', () => {
  const file = 'src/ui/svelte/components/Modal.svelte';
  const frames = [
    'player-crafting-roll-prompt-basic',
    'player-crafting-roll-prompt-compact',
    'manager-import-report',
    'manager-components-add-from-catalogue',
    'manager-import-folder-mapping',
    'manager-published-modal-specimen',
    'manager-published-modal-close',
    'manager-published-modal-scrim-specimen',
    'manager-published-modal-sizes-specimen',
    'published-standalone-modal-open',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) an ActionMenu change publishes its six frames, then the three specimens that mount it through the seam, then the four that mount it with and without a Fabricate root', () => {
  const file = 'src/ui/svelte/components/ActionMenu.svelte';
  const frames = [
    'manager-environment-edit-automatic-force-add',
    'manager-systems-row-menu-open',
    'manager-recipe-edit-ingredients-or-menu',
    'manager-recipe-edit-choice-group-menu',
    'manager-recipe-edit-results-adder-menu',
    'manager-recipe-edit-ingredients-adder-menu',
    'manager-published-action-menu-specimen',
    'manager-published-action-menu-choice',
    'published-standalone',
    'published-standalone-light',
    'published-standalone-action-menu-open',
    'published-standalone-in-window',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a Notice change publishes the six specimens that mount it, after the frame that draws it', () => {
  const file = 'src/ui/svelte/components/Notice.svelte';
  const frames = [
    'player-inventory-bulk-report',
    'manager-published-leaves-specimen',
    'manager-published-controls-specimen',
    'manager-published-buttons-specimen',
    'manager-published-notice-dismiss-focus',
    'manager-published-notice-dismissed',
    'manager-published-callout-actions-specimen',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) a ViewToggle change publishes the essence browser in both arrangements', () => {
  const selected = mapChangedFilesToCases(['src/ui/svelte/components/ViewToggle.svelte']).map(
    (viewCase) => viewCase.id
  );
  for (const caseId of ['manager-essences-normal', 'manager-essences-grid']) {
    assert.ok(selected.includes(caseId), `a ViewToggle change does not select '${caseId}'`);
  }
});

test('(a) a ListRow change publishes a frame for every converted selectable site', () => {
  // Issue 1778: each converted site names the frame that draws it, and the frame must be selected.
  const selected = mapChangedFilesToCases(['src/ui/svelte/components/ListRow.svelte']).map(
    (viewCase) => viewCase.id
  );
  for (const { file, frame } of LIST_ROW_ADOPTERS) {
    assert.ok(existsSync(path.join(REPO_ROOT, file)), `${file} does not exist`);
    assert.ok(selected.includes(frame), `a ListRow change does not select '${frame}' for ${file}`);
  }
});

test('(a) a ListState change publishes the three list-state frames', () => {
  const file = 'src/ui/svelte/components/ListState.svelte';
  const frames = [
    'manager-systems-loading',
    'manager-environments-load-error',
    'manager-knowledge-loading',
  ];
  assertBroadSignalFrames(file, frames);
});

test('(a) the representative pair survives an override, additively', () => {
  // The override mechanism is ADDITIVE by contract (`viewLabCases.js`: "Broad signals still select
  // REPRESENTATIVE_CASE_IDS; these are additive, narrowly named exceptions") (issue 1116).
  for (const key of EXPECTED_OVERRIDE_KEYS) {
    const selected = mapChangedFilesToCases([key]).map((viewCase) => viewCase.id);
    assert.ok(
      selected.includes('manager-components-normal') && selected.includes('fabricate-app-shell'),
      `${key} lost the representative pair; it selected ${JSON.stringify(selected)}`
    );
  }
});

test('(b) sourceMatches patterns shadowed by the broad signal are exactly the known baseline', () => {
  const shadowed = [];
  for (const viewCase of VIEW_LAB_CASES) {
    for (const pattern of viewCase.sourceMatches ?? []) {
      if (BROAD_SIGNAL_FILES.some((file) => pattern.test(file))) {
        shadowed.push(`${viewCase.id} :: ${pattern.source}`);
      }
    }
  }
  assert.deepEqual(
    shadowed.sort(),
    BROAD_SHADOWED_SOURCE_MATCHES,
    'a case declared a sourceMatches pattern naming a broad-signal file. selectRenderFileCases ' +
      'never reaches it, so the declaration does nothing. Either the file should not be a broad ' +
      'signal, or the case wants a BROAD_SIGNAL_CASE_OVERRIDES entry instead.'
  );
});

test('(c) every manifest row names a file that exists', () => {
  for (const row of MANIFEST_ROWS) {
    assert.ok(
      existsSync(path.join(REPO_ROOT, row.path)),
      `${row.path} is in the manifest and not on disk. A renamed or deleted primitive leaves a ` +
        'row that can never match anything, and a derivation over it emits a name nothing has.'
    );
  }
});

/** The import graph under `src/`, measured once for every clause below. */
const IMPORTERS = measureImporters(REPO_ROOT);

/** A component this repository is known to import heavily. See the control clause below. */
const POPULATED_CONTROL = 'src/ui/svelte/components/Chip.svelte';

/** The number words a `why` may spell a caller count with, plus the digits. */
const COUNT_WORDS = new Map([
  ['zero', 0],
  ['one', 1],
  ['two', 2],
  ['three', 3],
  ['four', 4],
  ['five', 5],
  ['six', 6],
  ['seven', 7],
  ['eight', 8],
  ['nine', 9],
  ['ten', 10],
]);

/**
 * A caller count stated in prose: a numeral or a number word immediately before `caller`/`callers`.
 */
const PROSE_CALLER_COUNT =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+callers?\b/gi;

/** A backticked component or rune-module path, or a partial path, as the `why` prose writes one. */
const BACKTICKED_COMPONENT = /`([^`]*\.svelte(?:\.js)?)`/g;

/**
 * Whether `token` names `file`, anchored on the path separator.
 *
 * The anchor is the whole point: a suffix test without it accepts `Chip.svelte` for
 * `manager/components/EssenceChip.svelte` and credits one component with another's importers.
 * This is only ever asked against ONE row's own caller list, so the ambiguity a bare basename
 * would carry across the tree is not reintroduced.
 *
 * @param {string} file repository-relative POSIX path
 * @param {string} token what the prose wrote
 * @returns {boolean}
 */
const namesFile = (file, token) => file === token || file.endsWith(`/${token}`);

test('the importer scan is measuring a populated tree, not silently matching nothing', () => {
  // THE CONTROL, SHIPPED AS A CLAUSE RATHER THAN RUN ONCE BY HAND.
  //
  // Every clause below is satisfied by a scan that returns nothing for everything: zero measured
  // importers equals a `callers: []` row, and the promotion trigger cannot fire on a graph with no
  // edges. A uniformly-empty result reads EXACTLY like a clean tree, and that is not hypothetical —
  // the audit that opened issue 1446 returned zero importers for every row on its first pass,
  // through broken quoting inside the scan, and it was caught only because someone thought to ask
  // the scan about a component they knew had dozens of callers.
  //
  // So that question is asked here, every run. `Chip` is the one this manifest calls "the
  // highest-traffic primitive in the codebase"; the bound is far under its measured count so that
  // ordinary churn does not touch it, and far over anything a broken matcher produces.
  assert.ok(
    IMPORTERS.fileCount > 500,
    `the walk found ${IMPORTERS.fileCount} files under src/, so it is not reaching the tree`
  );
  assert.ok(
    IMPORTERS.importEdgeCount > 1000,
    `the scan resolved ${IMPORTERS.importEdgeCount} import edges across the whole of src/, which ` +
      'is far too few to be this repository. The matcher has stopped matching, and every caller ' +
      'clause below is now green over an empty graph.'
  );
  assert.ok(
    IMPORTERS.importersOf(POPULATED_CONTROL).length >= 20,
    `${POPULATED_CONTROL} measured ${IMPORTERS.importersOf(POPULATED_CONTROL).length} importers. ` +
      'It is the most-imported component in the repository, so a low count here means the scan is ' +
      'broken rather than that the tree changed.'
  );
});

/** The expression field (issue 2465), and the cases its override names: the ones that draw it. */
const EXPRESSION_FIELD = 'src/ui/svelte/components/RollDataExpressionInput.svelte';
const EXPRESSION_FIELD_CASES = [
  'manager-system-edit-lists',
  'manager-checks-stacked-floor',
  'manager-checks-formula-card',
  'manager-checks-character-value-unresolved',
  'manager-checks-parity-under-attribute',
  'manager-checks-v3-count-over-narrow',
  'manager-checks-v3-count-additional-dice-path',
  'manager-recipe-edit-results-rolled',
  'manager-recipe-edit-results-rolled-narrow',
  'manager-component-edit-salvage-rolled-narrow',
  'manager-recipe-edit-results-group-player-anyone',
  'manager-recipe-edit-results-group-rolled-anyone',
  'manager-recipe-edit-results-group-rolled-upto-repeats',
  'manager-recipe-edit-results-group-rolled-upto-repeats-narrow',
  'manager-recipe-edit-results-group-rolled-overlap',
  'manager-recipe-edit-results-group-rolled-overlap-narrow',
  'manager-recipe-edit-results-group-failure-role',
  // An iterative counter's Start formula, which claims the amount's own override (issue 3010).
  'manager-recipe-edit-iterative-counters-bounds',
];

/**
 * The ids in `ids` that claim no importer of `field`. A case claims an importer by its own
 * `sourceMatches` or by appearing in that importer's own entry in `overrides`; the field's own
 * entry never counts, since it is the claim being checked.
 */
function unclaimedFieldCases(field, ids, overrides) {
  const importers = IMPORTERS.importersOf(field);
  const claims = (id, file) =>
    (overrides[file] ?? []).includes(id) ||
    (VIEW_LAB_CASES.find((viewCase) => viewCase.id === id).sourceMatches ?? []).some((pattern) =>
      pattern.test(file)
    );
  return ids.filter((id) => importers.every((file) => !claims(id, file)));
}

test("the expression field's override names the cases that draw it, each claiming an importer", () => {
  assert.deepEqual(BROAD_SIGNAL_CASE_OVERRIDES[EXPRESSION_FIELD], EXPRESSION_FIELD_CASES);
  const selected = new Set(
    mapChangedFilesToCases([EXPRESSION_FIELD]).map((viewCase) => viewCase.id)
  );
  assert.ok(
    IMPORTERS.importersOf(EXPRESSION_FIELD).length > 0,
    'the field has no measured importer, so no case can claim one'
  );
  for (const id of EXPRESSION_FIELD_CASES) {
    assert.ok(selected.has(id), `a change to the field does not select ${id}`);
  }
  assert.deepEqual(
    unclaimedFieldCases(EXPRESSION_FIELD, EXPRESSION_FIELD_CASES, BROAD_SIGNAL_CASE_OVERRIDES),
    [],
    'these cases claim no importer of the field, by sourceMatches or by its override, so nothing ' +
      'says they draw one'
  );
});

test("the expression field's claim fails when an importer's override drops a case", () => {
  const AMOUNT = 'src/ui/svelte/components/PickerRowAmount.svelte';
  const dropped = 'manager-recipe-edit-results-rolled';
  assert.ok(BROAD_SIGNAL_CASE_OVERRIDES[AMOUNT].includes(dropped), `${AMOUNT} no longer names it`);
  const overrides = {
    ...BROAD_SIGNAL_CASE_OVERRIDES,
    [AMOUNT]: BROAD_SIGNAL_CASE_OVERRIDES[AMOUNT].filter((id) => id !== dropped),
    // The field's own entry never claims, whatever it names.
    [EXPRESSION_FIELD]: [dropped],
  };
  assert.deepEqual(unclaimedFieldCases(EXPRESSION_FIELD, EXPRESSION_FIELD_CASES, overrides), [
    dropped,
  ]);
});

/** Issue 2510's coverage floor: per moved part, a frame of each surface that draws it. */
const REQUIREMENT_ROW_FLOOR = {
  PickerRow: [
    'manager-component-edit-salvage',
    'manager-gathering-task-editor-straight-rolled',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair',
  ],
  PickerRowNameField: [
    'manager-component-edit-salvage-suggestions',
    'manager-gathering-task-editor-straight-rolled',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair-suggestions',
  ],
  PickerRowAmount: [
    'manager-component-edit-salvage-rolled-narrow',
    'manager-gathering-task-editor-straight-rolled',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair',
  ],
  PickerRowKindMenu: [
    'manager-recipe-edit-ingredients-kind-list',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair',
  ],
  PickerRowRewardBody: ['manager-recipe-edit-results-kinds'],
  PickerRowRangeCell: ['manager-recipe-edit-results-group-rolled-anyone'],
  ChoiceGroup: [
    'manager-recipe-edit-ingredients-choice-group',
    'manager-gathering-task-editor-straight-rolled',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair',
  ],
  ChoiceGroupAwardHeader: ['manager-recipe-edit-results-group-player-anyone'],
  // Gathering draws its adder with SearchablePopover, so no gathering frame belongs here.
  KindAdder: [
    'manager-recipe-edit-ingredients-adder-menu',
    'manager-tool-stress-repair',
    'world-tool-entry-on-break-repair-empty-tag',
  ],
};

test("each requirement-row part's override names a frame of every surface that draws it", () => {
  for (const [name, floor] of Object.entries(REQUIREMENT_ROW_FLOOR)) {
    const file = `src/ui/svelte/components/${name}.svelte`;
    const named = BROAD_SIGNAL_CASE_OVERRIDES[file] ?? [];
    const selected = new Set(mapChangedFilesToCases([file]).map((viewCase) => viewCase.id));
    for (const id of floor) {
      assert.ok(named.includes(id), `${file}'s override does not name ${id}`);
      assert.ok(selected.has(id), `a change to ${file} does not select ${id}`);
    }
  }
});

test('(d) every recorded non-member names exactly the callers it has', () => {
  // THE CLAUSE THE REGISTER WAS MISSING, AND THE THREE SHAPES IT CATCHES.
  //
  // The dead-component rows always had their zero-importer claim re-checked, by the disk clause
  // plus PRIMITIVES_WITH_NO_FRAME. The count-justified rows had nothing, and measured at issue
  // 1446 three of them were wrong:
  //
  //   * `InspectorActionButton` had TWO callers and a row that said so, in a table for components
  //     with fewer. It said it was owed a move for two issues and nothing moved it.
  //   * `environment/CompositionList` claimed ONE caller, named `EnvironmentCompositionTab.svelte`
  //     as that caller, and had TWO. No file of that name has ever existed in this repository. The
  //     row was authored the day before it was found and every gate passed on it.
  //   * `recipe-item/RecipeItemLimitsTab` had the right COUNT beside the wrong FILE.
  //
  // Equality against the measurement is what closes all three at once, and it is why the field
  // holds PATHS: a count check alone cannot see the third, and an existence check alone cannot see
  // the third either, because `RecipeItemEditorTabs.svelte` is a real file — just not this one's
  // caller.
  assert.ok(NOT_A_PRIMITIVE.length > 0, 'the non-member table is empty, so this has no domain');
  for (const row of NOT_A_PRIMITIVE) {
    assert.ok(
      Array.isArray(row.callers),
      `${row.path} carries no \`callers\` array. spec.md requirement "The primitive set is a ` +
        'closed, versioned vocabulary" has a candidate below the bar recorded WITH ITS CALLERS ' +
        'NAMED; an absent field is not an empty one, and only one of the two can be checked.'
    );
    for (const caller of row.callers) {
      assert.ok(
        existsSync(path.join(REPO_ROOT, caller)),
        `${row.path} names ${caller} as a caller and no such file exists. That is the phantom ` +
          'this clause was written for: the row read like a decision, the file had never existed, ' +
          'and nothing anywhere resolved the name.'
      );
    }
    assert.deepEqual(
      row.callers,
      IMPORTERS.importersOf(row.path),
      `${row.path} records callers that are not the callers it has. The recorded set is the ` +
        'claim this register exists to let a later reader re-test; the measured set is what the ' +
        'tree says. Correct the row — or, if it has reached two, move it to ' +
        'DESIGN_SYSTEM_PRIMITIVES, which is what two independent callers mean.'
    );
  }
});

test('(d) no recorded non-member has reached the membership bar', () => {
  // The promotion trigger, stated as its own clause rather than left implicit in the equality
  // above.
  for (const row of NOT_A_PRIMITIVE) {
    assert.ok(
      row.callers.length < 2,
      `${row.path} is recorded as NOT a primitive and has ${row.callers.length} independent ` +
        `callers: ${row.callers.join(', ')}. spec.md requirement "The primitive set is a closed, ` +
        'versioned vocabulary" puts a candidate into the set at two or more, so this row is owed a ' +
        'move to DESIGN_SYSTEM_PRIMITIVES — with its own `library` adjudication, its own ' +
        '`evidence` derivation, and both table length pins recomputed.'
    );
  }
});

test('(d) every shipped primitive still clears the membership bar', () => {
  // The bar from the member side, which is also the broadest non-vacuity signal in this file: 46
  // independent rows, each measured against the tree.
  assert.ok(
    DESIGN_SYSTEM_PRIMITIVES.length > 0,
    'the member table is empty, so this has no domain'
  );
  for (const row of DESIGN_SYSTEM_PRIMITIVES) {
    const measured = IMPORTERS.importersOf(row.path);
    assert.ok(
      measured.length >= 2,
      `${row.path} is a member of the shared primitive set and ${measured.length} file(s) import ` +
        `it: ${JSON.stringify(measured)}. The bar is two or more independent callers.`
    );
    assert.ok(
      !('callers' in row),
      `${row.path} is a member and carries a \`callers\` field. Members are held to the BAR, not ` +
        'to an enumeration — `Chip` has over a hundred importers and an exact list there would be a manifest ' +
        'edit on every unrelated PR that adds one usage. A half-filled field on some members and ' +
        'not others is the ambiguity this asymmetry is deliberate to avoid.'
    );
  }
});

test('(d) no non-member prose contradicts its measured callers', () => {
  // THE FIELD IS THE AUTHORITY AND THE SENTENCE MUST NOT DISAGREE WITH IT.
  for (const row of NOT_A_PRIMITIVE) {
    for (const [, spelling] of row.why.matchAll(PROSE_CALLER_COUNT)) {
      const stated = COUNT_WORDS.get(spelling.toLowerCase()) ?? Number(spelling);
      assert.equal(
        stated,
        row.callers.length,
        `${row.path} writes "${spelling} caller" in its \`why\` and records ` +
          `${row.callers.length} in \`callers\`. One of the two is wrong, and the field is the ` +
          'one the tree was measured against.'
      );
    }
    const namedInProse = [...row.why.matchAll(BACKTICKED_COMPONENT)].map((match) => match[1]);
    for (const caller of row.callers) {
      assert.ok(
        namedInProse.some((token) => namesFile(caller, token)),
        `${row.path} records ${caller} as a caller and its \`why\` never names it. The prose is ` +
          'what a reader acts on, so a caller present only in the data is a caller the next ' +
          'adjudication will not see.'
      );
    }
  }
});

test('(c) the two evidence clauses between them claim every manifest row', () => {
  // WITHOUT THIS, THE TWO CLAUSES BELOW ARE OPT-IN (issue 1378).
  const claimed = new Set([...rowsWithEvidence('broad'), ...rowsWithEvidence('targeted')]);
  const unclaimed = MANIFEST_ROWS.filter((row) => !claimed.has(row)).map(
    (row) => `${row.path} :: evidence ${JSON.stringify(row.evidence)}`
  );
  assert.deepEqual(
    unclaimed,
    [],
    'a manifest row carries an evidence value that is neither broad nor targeted, so both clauses ' +
      'of property (c) skip it and nothing checks the routing its judgement claims.'
  );
  // The sibling clauses below each carry their own non-vacuity guard; this one delegated its to the
  // row-count pin in the first test, which means a hollowed manifest reddens there and never
  // mentions the partition.
  assert.ok(
    MANIFEST_ROWS.length > 0,
    'the manifest is empty, so this property has no domain and partitions nothing'
  );
});

test("(c) every 'broad' row is matched by BROAD_SIGNAL_PATTERN", () => {
  const broadRows = rowsWithEvidence('broad');
  assert.ok(broadRows.length > 0, "no row carries evidence 'broad', so this property is vacuous");
  for (const row of broadRows) {
    assert.ok(
      BROAD_SIGNAL_PATTERN.test(row.path),
      `${row.path} is recorded as a broad signal and the pattern does not match it, so a change ` +
        'to it routes through case sourceMatches instead of the representative pair. A row under ' +
        'apps/manager/ reaches the pattern only through the derived name alternation, which the ' +
        'pinned source above accepts or rejects as a deliberate edit — including a nested one, ' +
        'since the derivation slices only the apps/manager/ prefix and so emits `checks/Foo` for ' +
        'a nested row, which the alternation does match.'
    );
  }
});

test("(c) no 'targeted' row is matched by BROAD_SIGNAL_PATTERN", () => {
  const targetedRows = rowsWithEvidence('targeted');
  assert.ok(
    targetedRows.length > 0,
    "no row carries evidence 'targeted', so this property is vacuous"
  );
  for (const row of targetedRows) {
    assert.ok(
      !BROAD_SIGNAL_PATTERN.test(row.path),
      `${row.path} is recorded as targeted and BROAD_SIGNAL_PATTERN matches it anyway, so the ` +
        'judgement beside the row is inert: selectRenderFileCases will route it to the ' +
        'representative pair and never consult the cases that claim it. A targeted component ' +
        'placed under src/ui/svelte/components/ is swallowed by that directory leg whatever is ' +
        'written beside it — a directory cannot tell a primitive from a component that merely ' +
        'lives there, which is the defect issue 1378 names.'
    );
  }
});

/** The paths no publishing case (other than the app-shell fallback) names in its `sourceMatches`. */
function unclaimedTargetedPaths(cases, paths) {
  const claimants = cases.filter(
    (viewCase) => viewCase.publish && viewCase.id !== FALLBACK_CASE_ID
  );
  const names = (viewCase, file) => viewCase.sourceMatches?.some((re) => re.test(file)) ?? false;
  return paths.filter((file) => claimants.every((viewCase) => !names(viewCase, file)));
}

test("every 'targeted' row is claimed by a publishing case", () => {
  const targeted = primitivePathsByEvidence('targeted');
  assert.ok(targeted.length > 0, "no row carries evidence 'targeted', so this property is vacuous");
  assert.deepEqual(
    unclaimedTargetedPaths(VIEW_LAB_CASES, targeted),
    [],
    "these 'targeted' rows are named by no publishing case's sourceMatches, so a change to one " +
      `falls back to ${FALLBACK_CASE_ID} and photographs the player app shell`
  );
});

test("the 'targeted' claimant guard flags a row once no publishing case names it", () => {
  const file = 'src/ui/svelte/apps/manager/scoped/ScopedEntrySystemsCard.svelte';
  const claimant = { id: 'x', publish: true, sourceMatches: [/ScopedEntrySystemsCard\.svelte$/] };
  assert.deepEqual(unclaimedTargetedPaths([claimant], [file]), []);
  assert.deepEqual(unclaimedTargetedPaths([], [file]), [file]);
  assert.deepEqual(
    unclaimedTargetedPaths([{ ...claimant, sourceMatches: [/Other\.svelte$/] }], [file]),
    [file],
    'a case whose sourceMatches miss the path does not claim it'
  );
  assert.deepEqual(
    unclaimedTargetedPaths([{ ...claimant, id: FALLBACK_CASE_ID, sourceMatches: [/./] }], [file]),
    [file],
    'the app-shell fallback never counts as a claimant'
  );
  assert.deepEqual(
    unclaimedTargetedPaths([{ ...claimant, publish: false, sourceMatches: [/./] }], [file]),
    [file],
    'a case that does not publish never counts as a claimant'
  );
});

test('the two studio recipes share one bulk-surface pattern, and it names only targeted rows', () => {
  // The evidence script held this regex TWICE, once per studio match list, and nothing checked the
  // copies agreed.
  const sourcesFor = (recipeId) =>
    (VIEW_RECIPES.find((recipe) => recipe.id === recipeId)?.matches ?? []).map(
      (pattern) => pattern.source
    );
  const componentsSources = sourcesFor('manager-components');
  const recipesSources = sourcesFor('manager-recipes');
  assert.ok(componentsSources.length > 0 && recipesSources.length > 0, 'a studio recipe vanished');

  const shared = componentsSources.filter((source) => recipesSources.includes(source));
  assert.equal(
    shared.length,
    1,
    `expected the two studios to share exactly the bulk-surface pattern, got ${JSON.stringify(shared)}`
  );

  const sharedPattern = new RegExp(shared[0]);
  const claimed = RENDER_FILES.filter((file) => sharedPattern.test(file));
  // `BulkEditSelect` is the Recipe Studio's alone and is routed to the recipe frames by its own
  // pattern (issue 1371 r16-list); `InspectorPanel` joined at issue 2500, as every bulk dock.
  assert.equal(
    claimed.length,
    5,
    `expected the five shared bulk surfaces, got ${JSON.stringify(claimed)}`
  );

  const targetedPaths = new Set(primitivePathsByEvidence('targeted'));
  for (const file of claimed) {
    assert.ok(
      targetedPaths.has(file),
      `${file} is routed to the bulk frames by scripts/ui-pr-screenshot-evidence.mjs but is not ` +
        "an evidence: 'targeted' row in the manifest. The two registries now disagree about " +
        'what evidence a change to it requires: one sends it to named frames, the other to the ' +
        'representative pair.'
    );
  }
});

test('every recorded library name is spelled as library.html spells it', () => {
  // The `library` column and the whole `RULED_OUT` register are hand-typed mirrors of
  // `openspec/specs/design-system/library.html`, and a hand-maintained mirror with nothing checking
  // it rots — which is this change's own thesis, so shipping one unguarded inside it would be
  // self-refuting.
  const library = readFileSync(
    path.join(REPO_ROOT, 'openspec/specs/design-system/library.html'),
    'utf8'
  );
  const spelled = (name) => name.replace('<', '&lt;').replace('>', '&gt;');

  const named = MANIFEST_ROWS.filter((row) => row.library !== null);
  assert.ok(named.length > 0, 'no row records a library name, so this property has no domain');
  for (const row of named) {
    assert.ok(
      library.includes(spelled(row.library)),
      `${row.path} records library entry ${row.library}, which library.html does not contain`
    );
  }

  assert.ok(RULED_OUT.length > 0, 'the ruled-out register is empty, so this half has no domain');
  for (const entry of RULED_OUT) {
    assert.ok(
      library.includes(spelled(entry.name)),
      `the ruled-out register names ${entry.name}, which library.html does not contain. That ` +
        'register mirrors the declined candidates the capability records; a name only this file ' +
        'has is a decision the specification never made.'
    );
  }
});

test('the broad-signal components that no frame renders are exactly the known baseline', () => {
  const unphotographed = BROAD_SIGNAL_FILES.filter(
    (file) => file.endsWith('.svelte') && !BROAD_SIGNAL_CASE_OVERRIDES[file]
  );
  assert.deepEqual(
    unphotographed.sort(),
    PRIMITIVES_WITH_NO_FRAME,
    'the set of broad-signal components with no frame that renders them changed. Adding one is ' +
      'a regression: that component now publishes two frames that may not contain it. Removing ' +
      'one means an override was added, which is the direction this list is meant to move.'
  );
});

/* ── (e) the closed vocabulary is closed over the WHOLE UI tree, not one directory ────────── */

/** The UI root every shared Svelte component lives under. */
const UI_ROOT = 'src/ui/svelte/';

/** The flat directory the primitive set has been read as being about. */
const PRIMITIVE_DIRECTORY = 'src/ui/svelte/components/';

/** The bar `spec.md` sets for membership: two or more independent callers. */
const MEMBERSHIP_BAR = 2;

/**
 * Every `.svelte` outside `components/` that clears the membership bar and has no manifest row, on
 * the side `readFile` reads. That is the register's EXCLUSION MECHANISM rather than a list of
 * offenders (issue 1481).
 */
function unregisteredSharedComponents(readFile, files) {
  const sources = files.filter((file) => file.startsWith('src/'));
  const graph = importGraph(sources, (file) => readFile(file) ?? '');
  const registered = new Set(manifestRows(readFile).map((row) => row.path));
  return sources.filter(
    (file) =>
      file.startsWith(UI_ROOT) &&
      file.endsWith('.svelte') &&
      !file.startsWith(PRIMITIVE_DIRECTORY) &&
      !registered.has(file) &&
      graph.importersOf(file).length >= MEMBERSHIP_BAR
  );
}

/**
 * Its trigger set is the whole import graph under `src/` and the manifest. A marker at a file's
 * head excuses the file only when it newly crosses the bar.
 */
const UNREGISTERED_GATE = Object.freeze({
  include: (file) => file.startsWith('src/') || MANIFEST_CORPUS.include(file),
  measure: (readFile, listFiles) =>
    unregisteredSharedComponents(readFile, listFiles()).map((file) => ({
      file,
      id: 'unregistered shared component',
    })),
  siteMarkers: false,
  headMarkers: true,
});

test('(e) no shared component crosses the membership bar without a manifest row', (t) => {
  const domain = RENDER_FILES.filter(
    (file) =>
      file.startsWith(UI_ROOT) &&
      file.endsWith('.svelte') &&
      !file.startsWith(PRIMITIVE_DIRECTORY) &&
      IMPORTERS.importersOf(file).length >= MEMBERSHIP_BAR
  );

  // Non-vacuity in the direction that matters.
  assert.ok(
    domain.length >= 50,
    `only ${domain.length} components outside ${PRIMITIVE_DIRECTORY} clear the ${MEMBERSHIP_BAR}-` +
      'caller bar, against the 65 this tree holds. With none, the register is empty and this ' +
      'property is satisfied by a broken scan.'
  );
  assert.ok(
    domain.some((file) => MANIFEST_ROWS.some((row) => row.path === file)),
    'no component outside the primitive directory carries a manifest row, so the exclusion ' +
      'mechanism this register relies on is not being exercised by the tree at all'
  );

  checkGate(
    t,
    UNREGISTERED_GATE,
    'A component with two or more independent callers is a candidate for the shared vocabulary, ' +
      'wherever it lives — see the "primitive set is a closed, versioned vocabulary" requirement ' +
      'in `openspec/specs/design-system/spec.md`, which sets the bar by CALLER COUNT and not by ' +
      'directory. A component arriving here crossed the bar without anyone deciding: promote it, ' +
      'with its `library` adjudication and its `evidence` derivation; record it on ' +
      '`notAPrimitive` with the measurement that put it there; or, for a composition of existing ' +
      'members, write `<!-- ratchet-exempt(design-system): <reason> -->` at the head of its file.'
  );
});

test('(e) the register gate reads the import graph and the manifest on each side', (t) => {
  const SHARED = `${UI_ROOT}apps/Shared.svelte`;
  const importer = (name) => `<script>import Shared from './${name}.svelte';</script>\n`;
  const manifest = (...paths) =>
    `${JSON.stringify({ designSystemPrimitives: paths.map((file) => ({ path: file })), notAPrimitive: [] })}\n`;
  const base = {
    [SHARED]: '<div></div>\n',
    [`${UI_ROOT}apps/One.svelte`]: importer('Shared'),
    [MANIFEST_PATH]: manifest(),
    'README.md': 'x\n',
  };
  const second = { [`${UI_ROOT}apps/Two.svelte`]: importer('Shared') };
  assertGateCases(t, UNREGISTERED_GATE, base, [
    { head: second, failures: [`${SHARED}: unregistered shared component is new (1)`] },
    { head: { ...second, [MANIFEST_PATH]: manifest(SHARED) }, failures: [] },
    {
      head: {
        ...second,
        [SHARED]: '<!-- ratchet-exempt(design-system): a composition -->\n<div></div>\n',
      },
      failures: [],
    },
    { head: { 'README.md': 'y\n' }, skipped: 'corpus-unchanged' },
  ]);
});

test('(e) exactly seven shared member rows live outside the primitive directory', () => {
  assert.deepEqual(
    MANIFEST_ROWS.filter(
      (row) => row.scope === 'shared' && !row.path.startsWith(PRIMITIVE_DIRECTORY)
    ).map((row) => row.path),
    [
      'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
      'src/ui/svelte/apps/crafting/detail/CheckEvidenceRows.svelte',
      'src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte',
      'src/ui/svelte/apps/crafting/detail/ProgressiveStageBand.svelte',
      'src/ui/svelte/apps/journal/iterative/ActionCard.svelte',
      'src/ui/svelte/apps/journal/iterative/SessionsTable.svelte',
      'src/ui/svelte/apps/journal/iterative/AttemptLedger.svelte',
    ],
    'the design-system spec names this set; a promotion or a new shared row outside ' +
      `${PRIMITIVE_DIRECTORY} must update that sentence with it`
  );
});

const APP_DIRECTORY = 'src/ui/svelte/apps/';

test('(f) no file under components/ imports from the application tree', () => {
  // The dependency graph inverted rather than a source pin: `importersOf` is measured, so this adds
  // no pin to `tests/source-pin-ratchet.test.js` and no specifier's spelling can satisfy it.
  const appRenderFiles = RENDER_FILES.filter((file) => file.startsWith(APP_DIRECTORY));
  assert.ok(
    appRenderFiles.length >= 200,
    `only ${appRenderFiles.length} files walked under ${APP_DIRECTORY}, against the 333 this tree ` +
      'holds. With none, the property below is satisfied by a broken walk.'
  );

  const inversions = appRenderFiles
    .flatMap((file) =>
      IMPORTERS.importersOf(file)
        .filter((importer) => importer.startsWith(PRIMITIVE_DIRECTORY))
        .map((importer) => `${importer} imports ${file}`)
    )
    .sort();

  assert.deepEqual(
    inversions,
    [],
    'a shared primitive imports from the application tree. The set is the layer every application ' +
      'depends on, so an edge in this direction makes one primitive unusable without the manager ' +
      'and reverses the dependency the `design-system` capability specifies. Move the imported ' +
      'file into the primitive directory, or take the dependency out of the primitive.'
  );
});

/** The twelve files issue 2510 moved out of the manager recipe directory, by basename. */
const MOVED_FROM_RECIPE = [
  'PickerRow.svelte',
  'PickerRowNameField.svelte',
  'PickerRowAmount.svelte',
  'PickerRowKindMenu.svelte',
  'PickerRowRewardBody.svelte',
  'PickerRowRangeCell.svelte',
  'ChoiceGroup.svelte',
  'ChoiceGroupAwardHeader.svelte',
  'KindAdder.svelte',
  'pickerRowKinds.js',
  'resultGroupEdits.js',
  'resultRows.js',
];

test('(g) no tracked file under scripts, src, openspec, tests or docs names a moved file by its old path', () => {
  // Each needle is built from parts so this clause's own file does not hold it, and each moved
  // basename is searched both as written and regex-escaped, as a `sourceMatches` pattern spells it.
  const recipeNeedles = MOVED_FROM_RECIPE.map((base) => ['recipe', base].join('/'));
  const needles = [
    ['apps/manager', 'RollDataExpressionInput'].join('/'),
    ...recipeNeedles,
    ...recipeNeedles.map((needle) => needle.replaceAll(/[/.]/g, (char) => `\\${char}`)),
  ];
  const tracked = execFileSync(
    'git',
    ['ls-files', '-z', '--', 'scripts', 'src', 'openspec', 'tests', 'docs'],
    { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  )
    .split('\0')
    .filter(Boolean);
  assert.ok(tracked.length > 1000, `only ${tracked.length} tracked files walked`);

  const stale = tracked.flatMap((file) => {
    const text = readFileSync(path.join(REPO_ROOT, file));
    return needles.filter((needle) => text.includes(needle)).map((needle) => `${file}: ${needle}`);
  });
  assert.deepEqual(
    stale,
    [],
    `these name a file where it stood before issues 2465 and 2510 moved it into ${PRIMITIVE_DIRECTORY}; ` +
      'point them at the new path, including any prose that names it'
  );

  // An alternation spells no needle, so each pattern is also run on every old path. A probe in the
  // same directory spares a directory-wide pattern, which names no one file.
  const namesOldPath = VIEW_LAB_CASES.flatMap((viewCase) =>
    viewCase.sourceMatches.flatMap((pattern) =>
      recipeNeedles
        .filter((needle) => {
          const probe = `${APP_DIRECTORY}manager/recipe/Zzprobe${path.extname(needle)}`;
          return pattern.test(`${APP_DIRECTORY}manager/${needle}`) && !pattern.test(probe);
        })
        .map((needle) => `${viewCase.id}: ${pattern} matches ${needle}`)
    )
  );
  assert.deepEqual(
    namesOldPath,
    [],
    'a sourceMatches pattern still names a moved file by its old path; point it at the new path'
  );
});

/** A `file:line` cite, a prototype `proto:N` cite, or a bare `:N` continuation of either. */
const LINE_CITE = /\b[\w.-]+\.(?:html|css|js|mjs|svelte|md):\d+|\bproto:\d+|(?<![\w.]):\d{2,}/g;

const lineCitesIn = (text) => [...text.matchAll(LINE_CITE)].map((match) => match[0]);

test('the line-cite pattern sees every cite shape and no contrast ratio', () => {
  assert.deepEqual(
    lineCitesIn('`library.html:12`, `Callout.svelte:122`, `proto:4741` and `:1406`'),
    ['library.html:12', 'Callout.svelte:122', 'proto:4741', ':1406']
  );
  assert.deepEqual(lineCitesIn('4.5:1 against 3.01-3.98:1'), []);
});

test('no register row cites a line number', () => {
  const offenders = Object.entries({
    designSystemPrimitives: DESIGN_SYSTEM_PRIMITIVES,
    notAPrimitive: NOT_A_PRIMITIVE,
    ruledOut: RULED_OUT,
  }).flatMap(([table, rows]) =>
    rows.flatMap((row) =>
      Object.entries(row).flatMap(([field, value]) =>
        [value]
          .flat()
          .filter((text) => typeof text === 'string')
          .flatMap(lineCitesIn)
          .map((cite) => `${table} ${row.path ?? row.name} ${field}: ${cite}`)
      )
    )
  );
  assert.deepEqual(
    offenders,
    [],
    'AGENTS.md allows no line-number code citations: name the library entry, selector or symbol ' +
      'instead, because a line number is stale the moment the file is edited'
  );
});
