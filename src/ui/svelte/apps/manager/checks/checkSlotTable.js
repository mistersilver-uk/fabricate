/**
 * The Checks Studio's staged slots, one row each: the activity it saves with, the sub-config a
 * slot-less lead does not name, the store save, the clone every copy goes through, and the read
 * of its value from a system. The route model makes one draft per row, and
 * `checkSettingFields.js` names every setting a row can save.
 */
import { normalizeIterativeCheck } from '../../../../../systems/normalize/iterativeCheck.js';
import { cloneJson } from '../../../../../utils/scalars.js';

import {
  cloneProgressiveCheck,
  cloneCraftingRoutedCheck,
  cloneRoutedCheck,
  cloneSimpleCheck,
  readCheckActive,
} from './checkDraftClone.js';
import { GATHERING_DRAFT_SLOTS } from './gathering/gatheringDraftSlots.js';

const keepValue = (value) => value;

/**
 * Every staged slot, in save order within its activity. A `slot` names the sub-config the activity
 * rolls; a slot-less entry is persisted first, whenever it is dirty, before the active slot draft.
 */
export const CHECK_SLOTS = Object.freeze([
  // The iterative check's switch and Landing Outcome, in the library.
  {
    key: 'iterativeCheck',
    activity: 'crafting',
    save: (store, draft) => store?.iterative?.saveCheck?.(draft),
    clone: cloneJson,
    // Normalized, so an absent check reads as the on switch it is and off-then-on is clean.
    read: (system) => normalizeIterativeCheck(system?.iterative?.check),
  },
  {
    key: 'alchemyCheckMode',
    activity: 'crafting',
    save: 'setAlchemyCheckMode',
    clone: keepValue,
    read: (system) => system?.alchemy?.checkMode || 'none',
  },
  {
    key: 'craftingCheckActive',
    activity: 'crafting',
    save: 'saveCraftingCheckActive',
    clone: keepValue,
    read: (system) => readCheckActive(system?.craftingCheck),
  },
  {
    key: 'checkRouted',
    activity: 'crafting',
    slot: 'routed',
    save: 'saveCraftingCheckRouted',
    clone: cloneCraftingRoutedCheck,
    read: (system) => system?.craftingCheck?.routed,
  },
  {
    key: 'checkSimple',
    activity: 'crafting',
    slot: 'simple',
    save: 'saveCraftingCheckSimple',
    clone: cloneSimpleCheck,
    read: (system) => system?.craftingCheck?.simple,
  },
  {
    key: 'checkProgressive',
    activity: 'crafting',
    slot: 'progressive',
    save: 'saveCraftingCheckProgressive',
    clone: cloneProgressiveCheck,
    read: (system) => system?.craftingCheck?.progressive,
  },
  {
    key: 'salvageCheckActive',
    activity: 'salvage',
    save: 'saveSalvageCheckActive',
    clone: keepValue,
    read: (system) => readCheckActive(system?.salvageCraftingCheck),
  },
  {
    key: 'salvageRouted',
    activity: 'salvage',
    slot: 'routed',
    save: 'saveSalvageCheckRouted',
    clone: cloneRoutedCheck,
    read: (system) => system?.salvageCraftingCheck?.routed,
  },
  {
    key: 'salvageProgressive',
    activity: 'salvage',
    slot: 'progressive',
    save: 'saveSalvageCheckProgressive',
    clone: cloneProgressiveCheck,
    read: (system) => system?.salvageCraftingCheck?.progressive,
  },
  {
    key: 'salvageSimple',
    activity: 'salvage',
    slot: 'simple',
    save: 'saveSalvageCheckSimple',
    clone: cloneSimpleCheck,
    read: (system) => system?.salvageCraftingCheck?.simple,
  },
  ...GATHERING_DRAFT_SLOTS,
]);
