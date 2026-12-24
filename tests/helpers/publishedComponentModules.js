/**
 * What the published-component mounted suites share: the harness lists of the seam,
 * its adapter and every shipped entry's import closure, and the target helpers. Each list is
 * one frozen literal with no nested bracket, because
 * `tests/components/mounted-harness-primitive-allowlist.test.js` reads a roster's paths as text.
 */
import assert from 'node:assert/strict';

import { PUBLISHED_COMPONENT_MANIFEST } from '../../src/ui/publishedComponentManifest.js';

export const PUBLISHED_SEAM = 'src/ui/publishedComponentSeam.js';
export const PUBLISHED_ADAPTER = 'src/ui/publishedComponents.svelte.js';

/** The first argument of the seam's report of a contained fault, and of a callback failure. */
export const FAULT_REPORT = 'Fabricate | Published component render failed:';
export const CALLBACK_REPORT = 'Fabricate | Published component callback failed:';

export const PUBLISHED_RAW_MODULES = Object.freeze([
  'src/ui/publishedComponentSeam.js',
  'src/ui/publishedComponentLoading.js',
  'src/ui/deferredChunkFailureReport.js',
  'src/utils/deferredEntryNotice.js',
  'src/utils/localizeWithFallback.js',
  'src/ui/publishedComponentProps.js',
  'src/ui/publishedComponentCallbacks.js',
  'src/ui/publishedComponentValues.js',
  'src/ui/publishedComponentManifest.js',
  'src/ui/publishedRequirementEditorManifest.js',
  'src/ui/publishedTableManifest.js',
  'src/ui/publishedListManifest.js',
  'src/ui/publishedOrderedManifest.js',
  'src/ui/publishedHeaderManifest.js',
  'src/ui/publishedComponentItemSlots.js',
  'src/ui/publishedComponentOverlays.js',
  'src/ui/publishedComponentStandaloneRoot.js',
  'src/ui/svelte/util/overlayHost.js',
  'src/ui/theme.js',
  'src/ui/svelte/util/dropRateTier.js',
  'src/ui/svelte/actions/anchoredPopover.js',
  'src/ui/svelte/actions/typeaheadPanel.js',
  'src/ui/svelte/actions/portal.js',
  'src/ui/svelte/util/modalFocus.js',
  'src/ui/svelte/actions/scrim.js',
  'src/ui/svelte/actions/dismissOnOutsideClick.js',
  'src/ui/svelte/util/overlayBounds.js',
  'src/ui/svelte/util/iconPickerPopover.js',
  'src/ui/svelte/util/listboxNavigation.js',
  'src/ui/svelte/util/pickerOptionModel.js',
  'src/ui/svelte/util/appLocalizer.js',
  'src/ui/svelte/util/foundryTooltip.js',
  'src/utils/fillPlaceholders.js',
  'src/ui/svelte/util/essenceIcons.js',
  'src/ui/labelInName.js',
  'src/ui/svelte/util/foundryIconVocabulary.js',
  'src/ui/svelte/util/foundryIconCatalogue.js',
  'src/ui/svelte/util/foundryIconCatalogue.json',
  'src/ui/svelte/util/actionMenuLayout.js',
  'src/ui/svelte/actions/watchFocusable.js',
  'src/ui/svelte/actions/followAnchor.js',
  'src/ui/svelte/actions/popoverFocus.js',
  'src/ui/svelte/util/popoverLayout.js',
  'src/ui/svelte/util/managerColorTokens.js',
  'src/ui/svelte/util/announceAfterFocus.js',
  'src/ui/svelte/components/pickerRowKinds.js',
  'src/utils/scalars.js',
  'src/utils/choiceGroupShape.js',
  'src/ui/svelte/util/pendingFocus.js',
  'src/ui/svelte/components/resultGroupEdits.js',
  'src/ui/svelte/components/resultAllOfActions.js',
  'src/ui/svelte/components/resultRows.js',
  'src/ui/presenters/recipeCurrency.js',
  'src/utils/rollFormulaRollability.js',
  'src/ui/svelte/util/recipeDuration.js',
  'src/ui/svelte/components/durationFieldValue.js',
  'src/ui/svelte/util/localizeOrWith.js',
  'src/ui/svelte/util/dataTableCells.js',
  'src/ui/svelte/util/logListEntries.js',
  'src/ui/svelte/util/listReorderSentence.js',
  'src/ui/svelte/actions/dropListener.js',
  'src/ui/svelte/util/dragPayload.js',
  'src/ui/svelte/util/dropUtils.js',
  'src/ui/svelte/util/treeTableRows.js',
  'src/ui/svelte/util/treeTableWords.js',
  'src/ui/svelte/util/treeTableIds.js',
  'src/ui/svelte/util/treeTableMoves.js',
]);

export const PUBLISHED_RUNE_MODULES = Object.freeze([
  'src/ui/publishedComponents.svelte.js',
  'src/ui/svelte/util/typeaheadCombobox.svelte.js',
  'src/ui/svelte/util/treeTableMover.svelte.js',
]);

export const PUBLISHED_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/published/PublishedComponentHost.svelte',
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/TierTrack.svelte',
  'src/ui/svelte/components/Avatar.svelte',
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/components/FillBar.svelte',
  'src/ui/svelte/components/Meter.svelte',
  'src/ui/svelte/components/BandedBar.svelte',
  'src/ui/svelte/components/StatBox.svelte',
  'src/ui/svelte/components/InfoStrip.svelte',
  'src/ui/svelte/components/Rail.svelte',
  'src/ui/svelte/components/InspectorCard.svelte',
  'src/ui/svelte/components/EmptyState.svelte',
  'src/ui/svelte/components/Notice.svelte',
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/components/StatusToggle.svelte',
  'src/ui/svelte/components/Stepper.svelte',
  'src/ui/svelte/components/SearchField.svelte',
  'src/ui/svelte/components/Field.svelte',
  'src/ui/svelte/components/Select.svelte',
  'src/ui/svelte/components/SearchablePopover.svelte',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte',
  'src/ui/svelte/components/StageBars.svelte',
  'src/ui/svelte/components/Well.svelte',
  'src/ui/svelte/components/Callout.svelte',
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/EditorTabs.svelte',
  'src/ui/svelte/components/RadioCardGroup.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/components/Pagination.svelte',
  'src/ui/svelte/components/IconPicker.svelte',
  'src/ui/svelte/components/ActionMenu.svelte',
  'src/ui/svelte/components/Modal.svelte',
  'src/ui/svelte/components/ListRow.svelte',
  'src/ui/svelte/components/ToggleCard.svelte',
  'src/ui/svelte/components/SelectionCheckbox.svelte',
  'src/ui/svelte/components/Disclosure.svelte',
  'src/ui/svelte/components/Typeahead.svelte',
  'src/ui/svelte/components/Popover.svelte',
  'src/ui/svelte/components/TintSwatches.svelte',
  'src/ui/svelte/components/PickerRow.svelte',
  'src/ui/svelte/components/KindAdder.svelte',
  'src/ui/svelte/components/PickerRowAmount.svelte',
  'src/ui/svelte/components/PickerRowKindMenu.svelte',
  'src/ui/svelte/components/PickerRowNameField.svelte',
  'src/ui/svelte/components/PickerRowRewardBody.svelte',
  'src/ui/svelte/components/PickerRowTagField.svelte',
  'src/ui/svelte/components/RollDataExpressionInput.svelte',
  'src/ui/svelte/components/PickerRowRangeCell.svelte',
  'src/ui/svelte/components/ChoiceGroupAwardHeader.svelte',
  'src/ui/svelte/components/ChoiceGroupIngredient.svelte',
  'src/ui/svelte/components/ChoiceGroup.svelte',
  'src/ui/svelte/components/DurationField.svelte',
  'src/ui/svelte/components/EditorValidationSurface.svelte',
  'src/ui/svelte/components/DataTable.svelte',
  'src/ui/svelte/components/SetPicker.svelte',
  'src/ui/svelte/components/ArmedDangerButton.svelte',
  'src/ui/svelte/components/LogList.svelte',
  'src/ui/svelte/components/WorldClockChip.svelte',
  'src/ui/svelte/components/FilterBar.svelte',
  'src/ui/svelte/components/ListState.svelte',
  'src/ui/svelte/components/Caption.svelte',
  'src/ui/svelte/components/RowDisclosure.svelte',
  'src/ui/svelte/components/SortableList.svelte',
  'src/ui/svelte/components/ItemDropZone.svelte',
  'src/ui/svelte/components/TreeTable.svelte',
  'src/ui/svelte/components/PageHeader.svelte',
  'src/ui/svelte/components/KickerHeading.svelte',
]);

/** Past Svelte's flush and the boundary's `onerror` microtask, and the deferred unmount after it. */
export const settle = () => new Promise((done) => setTimeout(done, 0));

/** An empty target in a shell carrying `classes`, a Fabricate window frame's by default; `shells` collects it for removal. */
export function fabricateTarget(shells, classes = 'fabricate') {
  const shell = document.createElement('section');
  shell.className = classes;
  const target = document.createElement('div');
  shell.append(target);
  document.body.append(shell);
  shells.push(shell);
  return target;
}

/** An empty target in a companion's own shell, under no Fabricate root; `shells` collects it for removal. */
export function companionTarget(shells) {
  const target = fabricateTarget(shells, 'companion-sheet');
  assert.ok(!target.closest('.fabricate, .fabricate-app, .fabricate-manager'), 'no app root');
  return target;
}

/** The standalone style root a mount wrote in `target`, asserted the only element there. */
export function standaloneRootIn(target) {
  assert.equal(target.children.length, 1, 'one element in target');
  const root = target.firstElementChild;
  assert.equal(root.className, 'fabricate fabricate-standalone-root');
  assert.equal(root.style.display, 'contents');
  return root;
}

/** Runs `run` with `css` in the document and a theme named on its root, then removes both. */
export async function underSheet(css, run) {
  const root = document.documentElement;
  const sheet = document.createElement('style');
  sheet.textContent = css;
  document.head.append(sheet);
  root.setAttribute('data-fabricate-theme', 'probe');
  try {
    await run();
  } finally {
    root.removeAttribute('data-fabricate-theme');
    sheet.remove();
  }
}

/**
 * Passes `record` every error thrown past the seam until the returned function is called: Node's
 * uncaught exceptions and unhandled rejections, and those happy-dom traps in its timers and
 * microtasks and reports on its own window, which never reach `process`.
 */
export function recordEscapes(record) {
  const view = document.defaultView;
  const trapped = (event) => record(event.error);
  process.on('uncaughtException', record);
  process.on('unhandledRejection', record);
  view.addEventListener('error', trapped);
  return () => {
    process.off('uncaughtException', record);
    process.off('unhandledRejection', record);
    view.removeEventListener('error', trapped);
  };
}

const LAZY_ENTRIES = PUBLISHED_COMPONENT_MANIFEST.filter((entry) => entry.lazy === true);

/** A loader for each lazy path that rejects, for a suite that never loads one. */
const UNLOADED = Object.freeze(
  Object.fromEntries(
    LAZY_ENTRIES.map(({ path }) => [
      path,
      () => Promise.reject(new Error(`this suite injects no loader for ${path}`)),
    ])
  )
);

/**
 * A fresh seam over the shipped manifest, registered with the adapter's own `components` table and
 * the suite's `loaders`, since no suite resolves the adapter's own `import()`.
 */
export function shippedSeam({
  createPublishedComponents,
  runtime,
  components,
  loaders = UNLOADED,
  report,
}) {
  const instance = createPublishedComponents({ isReady: () => true, report });
  instance.register({ ...runtime, components, loaders });
  return instance.publicApi;
}

/** Each lazy manifest path's loader, resolving the component the harness compiled for it. */
export function harnessLoaders(harness) {
  const loadDefault = async (path) => (await harness.loadRuneModule(path)).default;
  return Object.fromEntries(LAZY_ENTRIES.map(({ path }) => [path, () => loadDefault(path)]));
}

export function assertClipped(element, what) {
  const style = getComputedStyle(element);
  assert.equal(style.position, 'absolute', `${what} is taken out of flow`);
  assert.equal(style.overflow, 'hidden', what);
  assert.equal(style.width, '1px', what);
  assert.equal(style.height, '1px', what);
  assert.equal(style.clipPath, 'inset(50%)', what);
  assert.equal(style.padding, '0px', what);
  assert.equal(style.margin, '-1px', what);
  assert.equal(style.whiteSpace, 'nowrap', what);
  assert.equal(style.borderWidth, '0px', what);
}
