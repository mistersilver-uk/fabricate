/** Shared fixtures for the component bulk edit panel suites: module closure, copy helpers and selectors. */
import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { createComponentBulkDraft } from '../../src/ui/model/componentBulkEditModel.js';

import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import { localized, rendered } from './localizedCopy.js';

export const PANEL_RAW_MODULES = [
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  ...LOCALIZE_OR_RAW_MODULES,
  // `ArmedDangerButton`'s confirm row asks which overlays a node opened.
  'src/ui/svelte/util/overlayHost.js',
  'src/ui/svelte/util/listReorderAnnouncement.js',
  // The remove leg's focus/announce ordering rule, ported from `BulkDeleteCard`.
  'src/ui/svelte/util/announceAfterFocus.js',
  'src/utils/componentCategories.js',
  // The one implementation behind both category shims; imports nothing.
  'src/utils/categoryNormalization.js',
  'src/systems/categoryTree.js',
  'src/ui/model/categoryTreeOptions.js',
  'src/ui/svelte/apps/manager/categoryViewOptions.js',
  'src/utils/categoryIcons.js',
  'src/utils/recipeCategories.js',
  // The pure selection + staging model, and the inset pager and `n/N` counts beside it.
  'src/ui/model/componentBulkEditModel.js',
  // Its shared leaf: a static import of that module.
  'src/utils/bulkSelectionModel.js',
  // The add-new essence offer projection.
  'src/ui/model/essenceValidation.js',
  'src/utils/scalars.js',
  // The impact note's copy builder.
  'src/ui/svelte/apps/manager/components/componentDeleteImpactCopy.js',
];

export const PANEL_COMPILED_MODULES = [
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/Well.svelte',
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/Callout.svelte',
  'src/ui/svelte/components/Stepper.svelte',
  // The shared inset's `stepper` rows lead with a `Medallion` tile.
  'src/ui/svelte/components/Medallion.svelte',
  // The `check` rows' decorative box.
  'src/ui/svelte/components/SelectionCheckbox.svelte',
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/apps/manager/BulkEditPanelShell.svelte',
  'src/ui/svelte/apps/manager/InspectorPanel.svelte',
  'src/ui/svelte/components/Notice.svelte',
  'src/ui/svelte/apps/manager/BulkEditSection.svelte',
  // The three insets and the dock's danger control. Both are static
  // imports of the component under test; omitting either HANGS this suite as `# cancelled`.
  'src/ui/svelte/apps/manager/BulkStagingInset.svelte',
  'src/ui/svelte/components/ArmedDangerButton.svelte',
  'src/ui/svelte/apps/manager/components/ComponentBulkEditPanel.svelte',
];

export const PANEL_PATH = 'src/ui/svelte/apps/manager/components/ComponentBulkEditPanel.svelte';

export const ESSENCES = [
  { id: 'fire', name: 'Fire', icon: 'fas fa-fire' },
  { id: 'earth', name: 'Earth', icon: 'fas fa-mountain' },
];

export const SYSTEM = 'Mythwright Forge';
export const BULK = 'FABRICATE.Admin.Manager.Component.BulkEdit';
export const GEN = 'FABRICATE.Admin.Manager.BulkEdit';
export const COUNT = 3;
/** The Apply label for the named axes, joined the way the panel joins them. */
export const footApply = (...axes) =>
  rendered(`${BULK}.FootApply`, {
    axes: axes.map((axis) => localized(`${BULK}.Axis${axis}`)).join(localized(`${BULK}.AxisJoin`)),
    count: COUNT,
  });
export const removeNoteOf = (...rest) =>
  [rendered(`${BULK}.RemoveNote`, { system: SYSTEM }), ...rest].join(' ');
export const range = (start, end, total) => rendered(`${GEN}.InsetRange`, { start, end, total });
export const carried = (count) => rendered(`${BULK}.Carried`, { count, total: COUNT });

export function impactOf(overrides = {}) {
  return {
    deletable: 3,
    deletableIds: ['c1', 'c2', 'c3'],
    recipesRewritten: 0,
    recipesDisabled: 0,
    ...overrides,
  };
}

/** Mount the panel the way the manager root drives it: the caller owns the draft. */
export async function mountPanel(panel, props = {}) {
  const state = {
    draft: props.draft || createComponentBulkDraft(),
    applies: 0,
    clears: 0,
    armed: 0,
    disarmed: 0,
    deleted: [],
  };
  const root = await panel.mount({
    count: 3,
    systemName: SYSTEM,
    categoryOptions: [
      { name: 'Metal', count: 2 },
      { name: 'general', count: 1 },
    ],
    tags: ['metal', 'rune'],
    essenceDefinitions: ESSENCES,
    showEssences: true,
    selectedCards: [],
    deleteImpact: impactOf(),
    ...props,
    draft: state.draft,
    onDraftChange: async (next) => {
      state.draft = next;
      await panel.setProps({ draft: next });
    },
    onApply: () => {
      state.applies += 1;
    },
    onClearSelection: () => {
      state.clears += 1;
    },
    onArmDelete: () => {
      state.armed += 1;
    },
    onDisarmDelete: () => {
      state.disarmed += 1;
    },
    onDelete: (ids) => {
      state.deleted.push(ids);
    },
  });
  return { root, state };
}

export const tagRow = (root, tag) => root.querySelector(`[data-bulk-tag="${tag}"]`);
export const tagState = (root, tag) => tagRow(root, tag).getAttribute('data-bulk-tag-state');
export const categoryRow = (root, name) =>
  root.querySelector(`[data-component-bulk-category-option="${name}"]`);
export const essenceRow = (root, id) => root.querySelector(`[data-component-edit-essence="${id}"]`);
export const essenceInput = (root, id) =>
  essenceRow(root, id).querySelector('[data-stepper-input]');
export const applyButton = (root) => root.querySelector('[data-component-bulk-apply]');
export const removeButton = (root) =>
  root.querySelector(':scope [data-component-bulk-remove] [data-arm-token="delete-components"]');
export const removeNote = (root) => root.querySelector('[data-component-bulk-remove-note]');
export const announce = (root) => root.querySelector('[data-component-bulk-delete-announce]');
export const inset = (root, id) => root.querySelector(`[data-bulk-inset="${id}"]`);
export const rangeOf = (root, id) =>
  root.querySelector(`[data-bulk-inset-range="${id}"]`).textContent.trim();

export function click(node) {
  node.click();
  flushSync();
}

export function type(input, value) {
  input.value = value;
  input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
  flushSync();
}
