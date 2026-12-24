/**
 * The gathering check's staged slots, in the route model's `CHECK_SLOTS` row shape, and the props
 * the manager root spreads onto `ChecksView`. A later slot joins `GATHERING_DRAFT_SLOTS` and the
 * `gatheringCheck` bag, so neither the root nor `ChecksView` needs an edit for it.
 */
import { cloneProgressiveCheck, cloneRoutedCheck, readCheckActive } from '../checkDraftClone.js';

const keepValue = (value) => value;

export const GATHERING_DRAFT_SLOTS = Object.freeze([
  {
    key: 'gatheringCheckActive',
    activity: 'gathering',
    save: 'saveGatheringCheckActive',
    clone: keepValue,
    read: (system) => readCheckActive(system?.gatheringCraftingCheck),
  },
  // d100 has no editable slot draft, so its Active flag is all a d100 gathering check persists.
  {
    key: 'gatheringRouted',
    activity: 'gathering',
    slot: 'routed',
    save: 'saveGatheringCheckRouted',
    clone: cloneRoutedCheck,
    read: (system) => system?.gatheringCraftingCheck?.routed,
  },
  {
    key: 'gatheringProgressive',
    activity: 'gathering',
    slot: 'progressive',
    save: 'saveGatheringCheckProgressive',
    clone: cloneProgressiveCheck,
    read: (system) => system?.gatheringCraftingCheck?.progressive,
  },
]);

/** The props `ChecksView` takes for the gathering check, read from the route model's drafts. */
export function gatheringCheckProps(drafts) {
  const writer = (key) => (next) => {
    drafts[key].draft = next;
  };
  return {
    gatheringCheckRouted: drafts.gatheringRouted.draft,
    gatheringCheckProgressive: drafts.gatheringProgressive.draft,
    onUpdateGatheringCheckRouted: writer('gatheringRouted'),
    onUpdateGatheringCheckProgressive: writer('gatheringProgressive'),
    gatheringCheck: { drafts: {}, update: {} },
  };
}
