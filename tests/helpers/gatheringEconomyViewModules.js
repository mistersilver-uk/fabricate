/** The closure `GatheringEconomyView` renders, less what its implied-module entry adds. */
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';
import {
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
} from './svelte-component-harness.js';

const COMPONENTS = 'src/ui/svelte/components';

export const ECONOMY_VIEW_MODULES = Object.freeze({
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    `${COMPONENTS}/stepperLabels.js`,
  ],
  compiledModules: [
    ...PAGINATION_COMPILED_MODULES,
    ...SELECT_COMPILED_MODULES,
    ...['Stepper', 'Chip', 'Medallion', 'InspectorCard', 'Kicker', 'SearchField', 'Well'].map(
      (name) => `${COMPONENTS}/${name}.svelte`
    ),
    `${COMPONENTS}/IconButton.svelte`,
  ],
});
