/**
 * A mounted-component harness over `ChoiceGroup` alone, for the suites that mount the group itself,
 * or over one component of its tree named by `componentPath`.
 */
import { resolve } from 'node:path';

import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import {
  CHOICE_GROUP_COMPILED_MODULES,
  CHOICE_GROUP_RAW_MODULES,
  createMountedComponentHarness,
} from './svelte-component-harness.js';

export const CHOICE_GROUP = 'src/ui/svelte/components/ChoiceGroup.svelte';

export function choiceGroupHarness(tmpPrefix, componentPath = CHOICE_GROUP) {
  return createMountedComponentHarness({
    repoRoot: resolve(import.meta.dirname, '../..'),
    tmpPrefix,
    rawModules: [
      ...FOUNDRY_BRIDGE_RAW_MODULES,
      ...LOCALIZE_OR_RAW_MODULES,
      ...CHOICE_GROUP_RAW_MODULES,
      'src/ui/svelte/actions/anchoredPopover.js',
      'src/ui/svelte/actions/dismissOnOutsideClick.js',
      'src/ui/svelte/actions/portal.js',
      'src/ui/svelte/actions/typeaheadPanel.js',
      'src/ui/svelte/util/actionMenuLayout.js',
      'src/ui/svelte/util/appLocalizer.js',
      'src/ui/svelte/util/iconPickerPopover.js',
      'src/ui/svelte/util/listboxNavigation.js',
      'src/ui/svelte/util/overlayBounds.js',
      'src/ui/svelte/util/overlayHost.js',
      'src/ui/svelte/util/pickerOptionModel.js',
    ],
    runeModules: ['src/ui/svelte/util/typeaheadCombobox.svelte.js'],
    compiledModules: [
      ...CHOICE_GROUP_COMPILED_MODULES,
      'src/ui/svelte/components/ActionMenu.svelte',
      'src/ui/svelte/components/EmptyState.svelte',
      'src/ui/svelte/components/IconButton.svelte',
      'src/ui/svelte/components/Kicker.svelte',
      'src/ui/svelte/components/PickerRowKindMenu.svelte',
      'src/ui/svelte/components/PickerRowNameField.svelte',
      'src/ui/svelte/components/PickerRowRewardBody.svelte',
      'src/ui/svelte/components/SearchablePopover.svelte',
      'src/ui/svelte/components/SearchablePopoverPanel.svelte',
      'src/ui/svelte/components/Select.svelte',
      'src/ui/svelte/components/PickerRow.svelte',
      CHOICE_GROUP,
    ],
    componentPath,
  });
}
