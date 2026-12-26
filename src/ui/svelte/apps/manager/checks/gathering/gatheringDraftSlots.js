/**
 * The gathering check's staged slots, in the route model's `CHECK_SLOTS` row shape, and the props
 * the manager root spreads onto `ChecksView`. A later slot joins `GATHERING_DRAFT_SLOTS` and the
 * `gatheringCheck` bag, so neither the root nor `ChecksView` needs an edit for it. `read(system,
 * inputs)` takes the route model's inputs too, for a slot stored outside the system, and a row
 * that `follows` is reseeded from it whenever it is clean and its stored value moves.
 */
import { withDcScope } from '../../../../../../systems/gatheringCheckTarget.js';
import { normalizeGatheringEconomy } from '../../../../../../systems/gatheringEconomyConfig.js';
import {
  failureDepletesNode,
  failureStaminaPolicy,
} from '../../../../../../systems/gatheringFailureCosts.js';
import { withAwardStages } from '../../../../../../systems/gatheringProgressiveStages.js';
import {
  cloneProgressiveCheck,
  cloneD100Rule,
  cloneRoutedCheck,
  cloneSimpleCheck,
  readCheckActive,
} from '../checkDraftClone.js';

const keepValue = (value) => value;
// What a failed attempt spends, as the engine reads it, so an absent field stages its default.
const failureCosts = (check) => ({
  failureStamina: failureStaminaPolicy(check),
  failureDepletesNode: failureDepletesNode(check),
});

export const GATHERING_DRAFT_SLOTS = Object.freeze([
  // A mode change in Gathering settings also turns the check on or off.
  {
    key: 'gatheringCheckActive',
    activity: 'gathering',
    follows: true,
    save: 'saveGatheringCheckActive',
    clone: keepValue,
    read: (system) => readCheckActive(system?.gatheringCraftingCheck),
  },
  // Modifier mode lives in the gathering rules, which Gathering settings › Rules also writes.
  {
    key: 'gatheringDropModifierMode',
    activity: 'gathering',
    follows: true,
    save: (store, mode, systemId) =>
      store?.updateGatheringRules?.(systemId, { dropModifierMode: mode }),
    clone: keepValue,
    read: (_system, inputs) => inputs?.gatheringConfig?.()?.rules?.dropModifierMode || 'additive',
  },
  // d100's failure rule and triggers, a rule block rather than a check slot; `slot` is the mode's.
  {
    key: 'gatheringD100',
    activity: 'gathering',
    slot: 'd100',
    save: 'saveGatheringCheckD100',
    clone: cloneD100Rule,
    read: (system) => system?.gatheringCraftingCheck?.d100,
  },
  {
    key: 'gatheringFailureCosts',
    activity: 'gathering',
    save: 'saveGatheringCheckFailureCosts',
    clone: failureCosts,
    read: (system) => system?.gatheringCraftingCheck,
  },
  {
    key: 'gatheringRouted',
    activity: 'gathering',
    slot: 'routed',
    save: 'saveGatheringCheckRouted',
    clone: (routed) => withDcScope(cloneRoutedCheck(routed), routed),
    read: (system) => system?.gatheringCraftingCheck?.routed,
  },
  {
    key: 'gatheringProgressive',
    activity: 'gathering',
    slot: 'progressive',
    save: 'saveGatheringCheckProgressive',
    clone: (progressive) => withAwardStages(cloneProgressiveCheck(progressive), progressive),
    read: (system) => system?.gatheringCraftingCheck?.progressive,
  },
  {
    key: 'gatheringSimple',
    activity: 'gathering',
    slot: 'simple',
    save: 'saveGatheringCheckSimple',
    clone: (simple) => withDcScope(cloneSimpleCheck(simple), simple),
    read: (system) => system?.gatheringCraftingCheck?.simple,
  },
]);

const WRITERS = new WeakMap();

/**
 * The gathering slots' draft writers, made once per drafts object: the route model's handlers and
 * {@link gatheringCheckProps} hand out these same functions, so their identity holds across edits.
 */
export function gatheringDraftWriters(drafts) {
  if (!WRITERS.has(drafts)) {
    const writer = (key) => (next) => {
      drafts[key].draft = next;
    };
    WRITERS.set(
      drafts,
      Object.freeze({
        onUpdateGatheringCheckRouted: writer('gatheringRouted'),
        onUpdateGatheringCheckProgressive: writer('gatheringProgressive'),
        onUpdateGatheringD100: writer('gatheringD100'),
        onUpdateGatheringDropModifierMode: writer('gatheringDropModifierMode'),
        onUpdateGatheringCheckSimple: writer('gatheringSimple'),
        onUpdateGatheringFailureCosts: writer('gatheringFailureCosts'),
      })
    );
  }
  return WRITERS.get(drafts);
}

/** The props `ChecksView` takes for the gathering check, read from the route model's drafts, the
 * selected `system` and the route's `inputs`, which hold the system's gathering config: the tasks,
 * components and rules d100's odds read, and the economy limits On failure reads. */
/** What a gathering check's forced events are graded against: the library and its places. */
export function forcedEventReach(inputs) {
  return {
    events: inputs?.gatheringConfig?.()?.events ?? [],
    environments: inputs?.environments?.() ?? [],
    tasks: inputs?.gatheringTasks?.() ?? [],
  };
}

/** Every staged gathering slot, as the sandbox's system reads them. */
export function stagedGatheringSlots(drafts) {
  return {
    active: drafts.gatheringCheckActive.draft,
    failureCosts: drafts.gatheringFailureCosts.draft,
    simple: drafts.gatheringSimple.draft,
    routed: drafts.gatheringRouted.draft,
    progressive: drafts.gatheringProgressive.draft,
    d100: drafts.gatheringD100.draft,
    dropModifierMode: drafts.gatheringDropModifierMode.draft,
  };
}

export function gatheringCheckProps(drafts, system, inputs) {
  const writers = gatheringDraftWriters(drafts);
  const economy = normalizeGatheringEconomy(inputs?.gatheringConfig?.()?.economy ?? null);
  return {
    gatheringCheckRouted: drafts.gatheringRouted.draft,
    gatheringCheckProgressive: drafts.gatheringProgressive.draft,
    gatheringFailureResultPolicy:
      system?.gatheringCraftingCheck?.failureResultPolicy || 'perRecord',
    ...writers,
    gatheringCheck: {
      drafts: {
        simple: drafts.gatheringSimple.draft,
        d100: drafts.gatheringD100.draft,
        dropModifierMode: drafts.gatheringDropModifierMode.draft,
        failureCosts: drafts.gatheringFailureCosts.draft,
      },
      update: {
        simple: writers.onUpdateGatheringCheckSimple,
        d100: writers.onUpdateGatheringD100,
        dropModifierMode: writers.onUpdateGatheringDropModifierMode,
        failureCosts: writers.onUpdateGatheringFailureCosts,
      },
      limits: { stamina: economy.stamina.enabled, nodes: economy.nodes.enabled },
      forcedEvents: forcedEventReach(inputs),
      sandbox: inputs?.gatheringSandbox ?? null,
      odds: {
        tasks: inputs?.gatheringTasks?.() ?? [],
        components: inputs?.components?.() ?? [],
        rules: inputs?.gatheringConfig?.()?.rules ?? {},
      },
    },
  };
}
