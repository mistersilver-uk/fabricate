/** The complications section's mounted-harness module closure, shared by its suites. */
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';

export const COMPLICATIONS_SECTION_PATH =
  'src/ui/svelte/apps/manager/component/ComponentComplicationsSection.svelte';

export const COMPLICATIONS_SECTION_RAW_MODULES = Object.freeze([
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  ...LOCALIZE_OR_RAW_MODULES,
  'src/ui/svelte/util/listReorderAnnouncement.js',
  'src/ui/svelte/util/dropUtils.js',
  'src/ui/svelte/util/iconPickerPopover.js',
  'src/ui/svelte/util/listboxNavigation.js',
  'src/ui/svelte/util/pickerOptionModel.js',
  'src/ui/svelte/util/appLocalizer.js',
  'src/ui/svelte/util/overlayHost.js',
  'src/ui/svelte/actions/dragDrop.js',
  'src/ui/svelte/actions/dismissOnOutsideClick.js',
  'src/ui/svelte/actions/portal.js',
  'src/ui/svelte/actions/anchoredPopover.js',
  'src/ui/svelte/util/overlayBounds.js',
  'src/utils/componentComplications.js',
  'src/ui/model/complicationSummary.js',
  'src/ui/svelte/apps/manager/component/complicationActivityCopy.js',
  'src/ui/model/macroReference.js',
  'src/systems/characterPrerequisites.js',
  // The one derivation of a `<Stepper>`'s three accessible names from its field label;
  // the roll condition's comparand reaches it.
  'src/ui/svelte/components/stepperLabels.js',
]);

export const COMPLICATIONS_SECTION_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/EmptyState.svelte',
  'src/ui/svelte/components/ItemDropZone.svelte',
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/components/SearchablePopover.svelte',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte',
  // The trigger clause and the dice-condition comparator render `Select.svelte`; an
  // unregistered rendered component hangs its harness rather than failing it.
  'src/ui/svelte/components/Select.svelte',
  'src/ui/svelte/components/Field.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/apps/manager/ComplicationEffectRow.svelte',
  'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/StatusToggle.svelte',
  'src/ui/svelte/components/SelectionCheckbox.svelte',
  'src/ui/svelte/components/RowDisclosure.svelte',
  // The roll condition's comparand is the shared signed-integer stepper.
  'src/ui/svelte/components/Stepper.svelte',
  COMPLICATIONS_SECTION_PATH,
]);
