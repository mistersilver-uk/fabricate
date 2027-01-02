/**
 * The Checks Studio's staged drafts and its rail group. Every check slot holds a draft
 * beside its saved baseline; the header Save persists each dirty activity, and the route-exit guard
 * discards them. Every input is a thunk read at call time. The model owns no effect: the root runs
 * `reseed()` from its own `$effect`.
 */
import { untrack } from 'svelte';
import { fromStore } from 'svelte/store';

import {
  buildCheckModifierContext,
  resolveActiveCraftingCheckFormula,
  resolveActiveGatheringCheckFormula,
  resolveActiveSalvageCheckFormula,
} from '../../../../../systems/checkModifierResolver.js';
import { normalizeIterativeCheck } from '../../../../../systems/normalize/iterativeCheck.js';

import { readCheckActive } from './checkDraftClone.js';
import { createDraftSlot } from './checkDraftSlot.svelte.js';
import { confirmChecksLeave } from './checksLeavePrompt.js';
import { CHECK_SLOTS } from './checkSlotTable.js';
import {
  activeChecksTab as resolveActiveChecksTab,
  buildChecksNavItems,
  checksNavIssueTotal,
} from './checksNav.js';
import { evaluateCheckReadiness, readinessModeForSlot } from './checksReadiness.js';
import {
  forcedEventReach,
  gatheringCheckProps,
  stagedGatheringSlots,
  gatheringDraftWriters,
} from './gathering/gatheringDraftSlots.js';
import { createGatheringSandboxRoute } from './gathering/gatheringSandboxRoute.svelte.js';
import { gatheringActivation } from './gatheringCheckActivation.js';
import { iterativeActivation } from './iterative/iterativeCheckSections.js';

const ACTIVITIES = Object.freeze(['crafting', 'salvage', 'gathering']);

/** `inputs` with the selected system's environments, read live from the store's view state. */
function withEnvironments(inputs) {
  const viewState = inputs.store?.()?.viewState;
  const shown = viewState?.subscribe ? fromStore(viewState) : null;
  return { environments: () => shown?.current?.environments ?? [], ...inputs };
}

function createCheckDrafts(system, inputs) {
  return Object.fromEntries(
    CHECK_SLOTS.map(({ key, clone, read }) => [key, createDraftSlot(clone, read(system, inputs))])
  );
}

/**
 * Run one slot's store save of the merged whole, built from `readStored()` at write time, and
 * answer whether it landed; `false` keeps the baseline. A save with nothing to write writes
 * nothing, and a conflict held back is not a failure: the rest of the slot still saves.
 */
async function persistSlot(slot, save, readStored) {
  slot.saving = true;
  try {
    const staged = slot.stage(readStored());
    if (staged.writes && (await save(staged.merged)) === false) return false;
    staged.landed(readStored());
    return true;
  } catch (error) {
    console.error('Failed to save check draft', error);
    return false;
  } finally {
    slot.saving = false;
  }
}

/** One activity's slots, dirty and saving flags, and its save; `slotName` names the rolled slot. */
function createCheckActivity(activity, { drafts, slotName, store, selectedSystemId, readStored }) {
  const specs = CHECK_SLOTS.filter((spec) => spec.activity === activity);
  const leads = specs.filter((spec) => !spec.slot);
  const slotSpec = () => {
    const name = slotName?.();
    return specs.find((spec) => spec.slot && spec.slot === name) ?? null;
  };
  const dirty = $derived.by(() => {
    if (leads.some((spec) => drafts[spec.key].dirty)) return true;
    const spec = slotSpec();
    return spec !== null && drafts[spec.key].dirty;
  });
  const saving = $derived(specs.some((spec) => drafts[spec.key].saving));
  // Each setting held back in a slot this activity saves, named by its activity and slot.
  const clash = $derived(
    [...leads, slotSpec()]
      .filter(Boolean)
      .flatMap((spec) =>
        drafts[spec.key].clash.map((entry) => ({ ...entry, activity, slot: spec.key }))
      )
  );
  const partial = $derived([...leads, slotSpec()].some((spec) => spec && drafts[spec.key].partial));

  const persist = (spec) =>
    persistSlot(
      drafts[spec.key],
      (draft) =>
        typeof spec.save === 'function'
          ? spec.save(store?.(), draft, selectedSystemId?.())
          : store?.()?.[spec.save]?.(draft),
      () => readStored(spec)
    );

  // Each slot is guarded on its own dirty flag, because a moved lead alone dirties the activity.
  async function save() {
    if (!selectedSystemId?.() || saving || !dirty) return true;
    let saved = true;
    for (const spec of leads) {
      if (drafts[spec.key].dirty) saved = (await persist(spec)) && saved;
    }
    const spec = slotSpec();
    if (spec && drafts[spec.key].dirty) return (await persist(spec)) && saved;
    return saved;
  }

  return {
    get dirty() {
      return dirty;
    },
    get saving() {
      return saving;
    },
    get clash() {
      return clash;
    },
    get partial() {
      return partial;
    },
    save,
    discard() {
      for (const spec of specs) drafts[spec.key].discard();
    },
  };
}

/** The crafting Active card's state; an iterative system's switch is its library's. */
function craftingActivation(system, drafts, store) {
  const mode = system?.resolutionMode || 'simple';
  if (mode === 'iterative') {
    return iterativeActivation({
      check: drafts.iterativeCheck.draft,
      routed: drafts.checkRouted.draft,
      actions: system?.iterative?.actions,
      recipes: () => store?.()?.iterative?.systemRecipes?.() ?? [],
    });
  }
  const alchemyCheckMode = drafts.alchemyCheckMode.draft;
  return {
    mode,
    // Optional in simple and routedByIngredients, and in alchemy unless tiered.
    optional:
      mode === 'alchemy'
        ? alchemyCheckMode !== 'tiered'
        : ['simple', 'routedByIngredients'].includes(mode),
    enabled: mode === 'alchemy' ? alchemyCheckMode !== 'none' : drafts.craftingCheckActive.draft,
  };
}

/** The per-activity state the rail's Active card renders. */
function activationFor(system, drafts, gathering, store) {
  return {
    crafting: craftingActivation(system, drafts, store),
    salvage: {
      mode: system?.salvageResolutionMode || 'simple',
      optional: (system?.salvageResolutionMode || 'simple') === 'simple',
      enabled: drafts.salvageCheckActive.draft,
    },
    // The d100 lock reads the stored flag, so a staged change stays undoable before Save.
    gathering: gatheringActivation({
      ...gathering,
      active: drafts.gatheringCheckActive.draft,
      stored: readCheckActive(system?.gatheringCraftingCheck),
    }),
  };
}

/** The crafting slot this system rolls, resolved from the staged alchemy mode. */
function craftingSlotFor(system, alchemyCheckMode) {
  return resolveActiveCraftingCheckFormula(
    system?.resolutionMode === 'alchemy'
      ? { ...system, alchemy: { ...system?.alchemy, checkMode: alchemyCheckMode } }
      : system
  ).slot;
}

function draftForSlot(slot, drafts) {
  return slot ? (drafts[slot] ?? null) : null;
}

/** A switched-off check reports no issues, by the predicate `ChecksView`'s `routeIsOff` uses. */
function checksActivityIsOff(activation, activity) {
  const state = activation?.[activity];
  if (!state || state.enabled === true) return false;
  if (activity === 'gathering') return !state.locked;
  return state.optional === true;
}

function checksIssueCount({
  activation,
  draftSystem,
  activity,
  slot,
  drafts,
  components,
  gatheringTasks,
  forcedEvents,
  noModifiers,
}) {
  if (checksActivityIsOff(activation, activity)) return 0;
  // No `previewActor`, deliberately: a transient warning must never reach the nav badge.
  return evaluateCheckReadiness(draftForSlot(slot, drafts) || {}, {
    mode: readinessModeForSlot(slot),
    modifierContext: noModifiers ? null : buildCheckModifierContext(draftSystem, activity, null),
    activity,
    components,
    gatheringTasks,
    forcedEvents,
  }).issues.length;
}

/** The Checks rail group: one slot per activity decides which draft each badge evaluates. */
function createChecksRail({ drafts, activation, craftingCheckMode, activities, inputs }) {
  const { selectedSystem, salvageResolutionMode, gatheringResolutionMode } = inputs;
  const checksDraftSystem = $derived({
    modifiers: inputs.selectedSystemModifiers?.(),
    craftingCheck: selectedSystem?.()?.craftingCheck || {},
    salvageCraftingCheck: selectedSystem?.()?.salvageCraftingCheck || {},
    gatheringCraftingCheck: selectedSystem?.()?.gatheringCraftingCheck || {},
  });
  const salvageDrafts = $derived({
    simple: drafts.salvageSimple.draft,
    routed: drafts.salvageRouted.draft,
    progressive: drafts.salvageProgressive.draft,
  });
  const gatheringDrafts = $derived({
    progressive: drafts.gatheringProgressive.draft,
    routed: drafts.gatheringRouted.draft,
    simple: drafts.gatheringSimple.draft,
  });
  const salvageCheckSlot = $derived(
    resolveActiveSalvageCheckFormula({
      salvageResolutionMode: salvageResolutionMode?.(),
      salvageCraftingCheck: salvageDrafts,
    }).slot
  );
  const gatheringCheckSlot = $derived(
    resolveActiveGatheringCheckFormula(
      { gatheringCraftingCheck: gatheringDrafts },
      gatheringResolutionMode?.()
    ).slot
  );
  const issueCount = (activity, slot, slotDrafts, { noModifiers = false } = {}) => {
    const reach = activity === 'gathering' ? forcedEventReach(inputs) : null;
    return checksIssueCount({
      noModifiers,
      activation: activation(),
      draftSystem: checksDraftSystem,
      activity,
      slot,
      drafts: slotDrafts,
      components: activity === 'salvage' ? inputs.components?.() : undefined,
      gatheringTasks: reach?.tasks,
      forcedEvents: reach ?? undefined,
    });
  };
  const checksIssueCounts = $derived({
    crafting: issueCount('crafting', craftingCheckMode(), {
      simple: drafts.checkSimple.draft,
      routed: drafts.checkRouted.draft,
      progressive: drafts.checkProgressive.draft,
    }),
    salvage: issueCount('salvage', salvageCheckSlot, salvageDrafts),
    gathering: issueCount('gathering', gatheringCheckSlot, gatheringDrafts, {
      // A d100 attempt rolls no formula, so a kept selection reaches nothing and raises nothing.
      noModifiers: gatheringResolutionMode?.() === 'd100',
    }),
  });
  const checksNavArgs = $derived({
    features: selectedSystem?.()?.features || {},
    resolutionMode: selectedSystem?.()?.resolutionMode || 'simple',
    salvageResolutionMode: salvageResolutionMode?.(),
    gatheringResolutionMode: gatheringResolutionMode?.(),
    issueCounts: checksIssueCounts,
    dirtyActivities: {
      crafting: activities.crafting.dirty,
      salvage: activities.salvage.dirty,
      gathering: activities.gathering.dirty,
    },
    clashActivities: {
      crafting: activities.crafting.clash.length > 0,
      salvage: activities.salvage.clash.length > 0,
      gathering: activities.gathering.clash.length > 0,
    },
  });
  const checksNavItems = $derived(buildChecksNavItems(checksNavArgs));
  // The parent badge sums the three activity children only; Validation's badge restates that total.
  const checksNavCount = $derived(checksNavIssueTotal(checksNavItems));
  const checksActiveTab = $derived(resolveActiveChecksTab(inputs.currentView?.()) || 'crafting');
  return {
    get checksNavArgs() {
      return checksNavArgs;
    },
    get checksNavItems() {
      return checksNavItems;
    },
    get checksNavCount() {
      return checksNavCount;
    },
    get checksActiveTab() {
      return checksActiveTab;
    },
  };
}

/** The staged drafts `ChecksView` renders, under the names the route passes them by. */
function draftAccessors(drafts, inputs) {
  return {
    get alchemyCheckModeDraft() {
      return drafts.alchemyCheckMode.draft;
    },
    onSetAlchemyCheckMode(mode) {
      drafts.alchemyCheckMode.draft = mode;
    },
    get checkRoutedDraft() {
      return drafts.checkRouted.draft;
    },
    get checkSimpleDraft() {
      return drafts.checkSimple.draft;
    },
    get checkProgressiveDraft() {
      return drafts.checkProgressive.draft;
    },
    get salvageSimpleDraft() {
      return drafts.salvageSimple.draft;
    },
    get salvageRoutedDraft() {
      return drafts.salvageRouted.draft;
    },
    get salvageProgressiveDraft() {
      return drafts.salvageProgressive.draft;
    },
    get gatheringProgressiveDraft() {
      return drafts.gatheringProgressive.draft;
    },
    get gatheringRoutedDraft() {
      return drafts.gatheringRouted.draft;
    },
    get gatheringCheckProps() {
      return gatheringCheckProps(drafts, inputs.selectedSystem?.(), inputs);
    },
  };
}

/** The editors' update callbacks, the rail's Active switch, and the live alchemy-flag write. */
function draftHandlers(drafts, { store, selectedSystem }) {
  const writer = (key) => (next) => {
    drafts[key].draft = next;
  };
  return {
    onUpdateCraftingCheck: writer('checkRouted'),
    onUpdateCraftingCheckSimple: writer('checkSimple'),
    onUpdateCraftingCheckProgressive: writer('checkProgressive'),
    onUpdateSalvageCheckSimple: writer('salvageSimple'),
    onUpdateSalvageCheckRouted: writer('salvageRouted'),
    onUpdateSalvageCheckProgressive: writer('salvageProgressive'),
    ...gatheringDraftWriters(drafts),
    onToggleCheckActive(kind, enabled, patch = {}) {
      const on = enabled === true;
      if (kind === 'crafting' && selectedSystem?.()?.resolutionMode === 'iterative') {
        drafts.iterativeCheck.draft = {
          ...normalizeIterativeCheck(drafts.iterativeCheck.draft),
          ...patch,
          enabled: on,
        };
        return;
      }
      if (kind === 'crafting' && selectedSystem?.()?.resolutionMode === 'alchemy') {
        // `simple` is the only mode "on" can mean here: tiered is not optional, so it renders the
        // locked indicator and never reaches this handler.
        drafts.alchemyCheckMode.draft = on ? 'simple' : 'none';
        return;
      }
      if (ACTIVITIES.includes(kind)) drafts[`${kind}CheckActive`].draft = on;
    },
    // Alchemy behaviour flags persist live rather than staging.
    onUpdateAlchemyFlags(patch) {
      const current = selectedSystem?.()?.alchemy || {};
      store?.()?.saveAlchemyConfig?.({
        checkMode: current.checkMode,
        learnOnCraft: current.learnOnCraft === true,
        consumeOnFail: current.consumeOnFail !== false,
        showAttemptHistoryToPlayers: current.showAttemptHistoryToPlayers !== false,
        ...patch,
      });
    },
  };
}

/** Copy each part's accessors onto one object; a spread would read every getter once instead. */
function composeModel(...parts) {
  const model = {};
  for (const part of parts) {
    Object.defineProperties(model, Object.getOwnPropertyDescriptors(part));
  }
  return model;
}

/**
 * A system switch reseeds every draft; a same-system resolution-mode change reseeds crafting only.
 * A refresh of the same system reseeds nothing: every slot follows the value stored elsewhere,
 * which a clean slot takes and an edited one compares against, so a save never clobbers a draft.
 */
function createReseed(drafts, inputs) {
  const { selectedSystem, selectedSystemId } = inputs;
  let lastChecksSystemId = selectedSystem?.()?.id || '';
  let lastChecksResolutionMode = selectedSystem?.()?.resolutionMode || 'simple';
  return function reseed() {
    const system = selectedSystem?.();
    const systemId = selectedSystemId?.();
    const resolutionMode = system?.resolutionMode || 'simple';
    const systemChanged = systemId !== lastChecksSystemId;
    const modeChanged = resolutionMode !== lastChecksResolutionMode;
    lastChecksSystemId = systemId;
    lastChecksResolutionMode = resolutionMode;
    const stored = CHECK_SLOTS.map(({ read }) => read(system, inputs));
    // Only the stored values drive the effect: a follow reads and writes the drafts it settles.
    untrack(() => {
      for (const [index, { key, activity }] of CHECK_SLOTS.entries()) {
        if (systemChanged || (modeChanged && activity === 'crafting')) {
          drafts[key].reseed(stored[index]);
        } else drafts[key].follow(stored[index]);
      }
    });
  };
}

/**
 * A slot's value as storage holds it now, through the slot's own read: the system the manager
 * holds, and the gathering config as stored, rather than the shown copies a refresh has yet to
 * reach.
 */
function storedReader(inputs) {
  const liveInputs = {
    ...inputs,
    gatheringConfig: () => {
      const id = inputs.selectedSystemId?.();
      const stored = inputs.services?.()?.getSetting?.('gatheringConfig')?.systems?.[id];
      return stored ?? inputs.gatheringConfig?.();
    },
  };
  return (spec) => {
    const id = inputs.selectedSystemId?.();
    const manager = inputs.services?.()?.getCraftingSystemManager?.();
    const system = manager?.getSystem?.(id) ?? inputs.selectedSystem?.();
    return spec.read(system, liveInputs);
  };
}

/** The route-exit prompt over the activities left unsaved and any setting held back. */
function leavePrompt(inputs, read) {
  return () => {
    const [activities, clash] = read();
    return confirmChecksLeave({
      store: inputs.store?.(),
      services: inputs.services?.(),
      activities,
      clash,
    });
  };
}

/**
 * The settings every activity holds back, and the one choice that settles them all: null when
 * none is held. `partial` says a save wrote the rest beside them.
 */
function clashOf(drafts, activities) {
  const entries = ACTIVITIES.flatMap((activity) => activities[activity].clash);
  if (entries.length === 0) return null;
  const slots = [...new Set(entries.map((entry) => entry.slot))];
  return {
    entries,
    partial: ACTIVITIES.some((activity) => activities[activity].partial),
    useTheirs() {
      for (const slot of slots) drafts[slot].useTheirs();
    },
    keepMine() {
      for (const slot of slots) drafts[slot].keepMine();
    },
  };
}

function createCheckActivities(drafts, craftingCheckMode, inputs) {
  const { store, selectedSystemId, salvageResolutionMode, gatheringResolutionMode } = inputs;
  const readStored = storedReader(inputs);
  const slotNames = {
    crafting: craftingCheckMode,
    salvage: salvageResolutionMode,
    gathering: gatheringResolutionMode,
  };
  return Object.fromEntries(
    ACTIVITIES.map((activity) => [
      activity,
      createCheckActivity(activity, {
        drafts,
        slotName: slotNames[activity],
        store,
        selectedSystemId,
        readStored,
      }),
    ])
  );
}

export function createChecksRouteModel(given = {}) {
  const inputs = withEnvironments(given);
  const { selectedSystem } = inputs;
  const drafts = createCheckDrafts(selectedSystem?.(), inputs);
  inputs.gatheringSandbox = createGatheringSandboxRoute(inputs, () => stagedGatheringSlots(drafts));
  // Which section a deep link asked for, and the request's identity, bumped on every deep link.
  let checksActiveSection = $state('');
  let checksSectionRequestNonce = $state(0);

  const checkActivation = $derived(
    activationFor(
      selectedSystem?.(),
      drafts,
      {
        mode: inputs.gatheringResolutionMode?.(),
        fromSystem: inputs.gatheringModeFromSystem?.() === true,
      },
      inputs.store
    )
  );
  const craftingCheckMode = $derived(
    craftingSlotFor(selectedSystem?.(), drafts.alchemyCheckMode.draft)
  );
  const activities = createCheckActivities(drafts, () => craftingCheckMode, inputs);
  const checksDirtyActivities = $derived(
    ACTIVITIES.filter((activity) => activities[activity].dirty)
  );
  const checksDirty = $derived(checksDirtyActivities.length > 0);
  const checksSaving = $derived(ACTIVITIES.some((activity) => activities[activity].saving));
  const checksClash = $derived(clashOf(drafts, activities));
  // Readiness's raw override records. The rail's nav badge reads these on every
  // view, not only an open Checks route, so `$derived` is what keeps the walk cheap: each thunk
  // runs again only when a tracked dependency changes, never once per unrelated re-render.
  const checksComponents = $derived(inputs.components?.() ?? []);
  const checksGatheringTasks = $derived(inputs.gatheringTasks?.() ?? []);
  const rail = createChecksRail({
    drafts,
    activation: () => checkActivation,
    craftingCheckMode: () => craftingCheckMode,
    activities,
    inputs,
  });

  // The header Save persists every dirty activity, not only the route in view.
  async function saveChecks() {
    let saved = true;
    for (const activity of ACTIVITIES) {
      if (activities[activity].dirty) saved = (await activities[activity].save()) && saved;
    }
    return saved;
  }

  return composeModel(draftAccessors(drafts, inputs), draftHandlers(drafts, inputs), rail, {
    get checkActivation() {
      return checkActivation;
    },
    get craftingCheckMode() {
      return craftingCheckMode;
    },
    get checksDirtyActivities() {
      return checksDirtyActivities;
    },
    get checksDirty() {
      return checksDirty;
    },
    get checksSaving() {
      return checksSaving;
    },
    /** Every setting held back, `{ entries, partial, useTheirs, keepMine }`, or null. */
    get checksClash() {
      return checksClash;
    },
    get checksComponents() {
      return checksComponents;
    },
    get checksGatheringTasks() {
      return checksGatheringTasks;
    },
    get checksActiveSection() {
      return checksActiveSection;
    },
    get checksSectionRequestNonce() {
      return checksSectionRequestNonce;
    },
    requestSection(section) {
      checksActiveSection = section || 'roll';
      checksSectionRequestNonce += 1;
    },
    reseed: createReseed(drafts, inputs),
    confirmLeave: leavePrompt(inputs, () => [checksDirtyActivities, checksClash]),
    saveChecks,
    discardChecksDrafts() {
      for (const activity of ACTIVITIES) activities[activity].discard();
    },
  });
}
