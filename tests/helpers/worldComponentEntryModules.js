/**
 * The raw and compiled modules the world Component entry's mounted suite adds beyond the shared
 * component-scope closures. A `.svelte` the entry imports statically but the roster omits hangs
 * the suite and reports `# cancelled`, never `# fail`.
 */

// One quoted path per line, so the primitive guard can read these rosters: it follows a suite's
// `compiledExtras` and checks the shared scope tier, its `componentPath` and these extras together.
export const WORLD_COMPONENT_ENTRY_RAW_MODULES = Object.freeze([
  // `ArmedDangerButton`'s confirm row asks which overlays a node opened.
  'src/ui/svelte/util/overlayHost.js',
  'src/ui/svelte/actions/dragDrop.js',
  'src/ui/svelte/util/dropUtils.js',
  'src/ui/svelte/apps/manager/scoped/scopedEntryDraft.js',
  'src/ui/model/essenceValidation.js',
]);

export const WORLD_COMPONENT_ENTRY_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/apps/manager/scoped/WorldComponentEntrySourceCard.svelte',
  'src/ui/svelte/apps/manager/scoped/ScopedEntrySystemsCard.svelte',
  'src/ui/svelte/apps/manager/scoped/WorldComponentEntryPreviewRail.svelte',
  'src/ui/svelte/apps/manager/components/EssenceQuantityCard.svelte',
  'src/ui/svelte/components/Stepper.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/apps/manager/scoped/ScopedEntityPreview.svelte',
  'src/ui/svelte/apps/manager/scoped/ScopedValidationTab.svelte',
  'src/ui/svelte/components/ArmedDangerButton.svelte',
  'src/ui/svelte/components/Callout.svelte',
  'src/ui/svelte/components/EditorTabs.svelte',
  'src/ui/svelte/components/EditorValidationSurface.svelte',
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/apps/manager/IconFactRow.svelte',
  'src/ui/svelte/components/ItemDropZone.svelte',
  'src/ui/svelte/components/SearchablePopover.svelte',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte',
  'src/ui/svelte/components/InspectorCard.svelte',
]);
