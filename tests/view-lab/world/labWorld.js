// ratchet-exempt(file-size): the lab world's one assembly point; this round added the Duration card's odd and invalid stored values its seed wires
/** Assemble the View Lab's world and boot the REAL Fabricate runtime against it. */
import { installFoundryShim, settingsKey } from '../foundry/installFoundryShim.js';
import { createLocalizer, toI18nStub } from '../labI18n.js';
import { JOURNAL_RUN_SOCKET_KIND } from '../../../src/systems/journalRunCommands.js';
import { JOURNAL_RUN_CLAIM_PAGE_ID } from '../../../src/systems/journalRunAuthority.js';

import { buildLabActors, buildDocumentIndex, seedLearnableBook } from './labActors.js';
import {
  buildLabContent,
  ICON_BASE,
  LAB_SYSTEM_IDS,
  seedJournalNoCheckFixture,
  seedTimeOfDayBar,
} from './labContent.js';
import { seedCheckPreviewState } from './labCheckPreviews.js';
import { DISCLOSURE_RESULT_ROW_STATES, seedDisclosureWorld } from './labDisclosure.js';
import {
  holdGatheringModeUpgrade,
  restoreNonRegeneratingPoolAfterBoot,
  seedGatheringSystemMode,
} from './labGatheringSystemMode.js';
import { seedLabInteractables } from './labInteractables.js';
import { seedIterativeRecipes, seedIterativeState } from './labIterative.js';
import { seedWorkpieceJourney } from './labIterativeRuns.js';
import {
  REDACTED_STAGE_STATES,
  journalPrototypeRecipeId,
  stockJournalPrototype,
} from './labJournalPrototype.js';
import { LAB_MACRO_UUIDS, registerLabMacros } from './labMacros.js';
import { RECENT_CRAFTS_RESULT_ROW_STATES, seedRecentCrafts } from './labRecentCrafts.js';
import { recipeAndSystem } from './labRecipeLookup.js';
import { ALL_OF_RESULT_ROW_STATES } from './labResultAllOf.js';
import { installUpdateSemantics, makeGetFlag, seedFabricateFlag } from './labFlags.js';
import {
  buildLabBlindRunSecret,
  buildLabRunStates,
  createLabJournalCaseController,
  installLabRunStates,
  LAB_RETAINED_CLAIM,
} from './labRunStates.js';

const FABRICATE_NAMESPACE = 'fabricate';

// These variants change persisted authoring before the real services initialize. The default
// world remains unchanged, including every existing d100 editor and gathering screenshot.

/** `reward-kinds`: Bend Horseshoe also pays a labelled, rolled bounty and teaches
 *  Forge Longsword, under a Smithing that takes part in currency. */
function seedRewardKinds(content) {
  const { recipe, system } = recipeAndSystem(content, 'sm-r-horseshoe', 'reward-kinds');
  system.requirements = { ...system.requirements, currency: { enabled: true } };
  recipe.resultGroups[0].results.push(
    {
      id: 'sm-r-horseshoe-bounty',
      kind: 'currency',
      unit: 'gp',
      quantity: 5,
      quantityFormula: '2d6',
      label: 'Guild bounty',
      reason: 'Paid by the smiths’ guild for the commission',
    },
    { id: 'sm-r-horseshoe-lore', kind: 'knowledge', recipeId: 'sm-r-longsword', quantity: 1 }
  );
}

/** `currency-generated-id`: Bend Horseshoe also costs 8 of a unit whose id is a
 *  generated string and whose label is "Handfuls", so the Requires row must read the label. */
function seedCurrencyGeneratedId(content) {
  const { recipe, system } = recipeAndSystem(content, 'sm-r-horseshoe', 'currency-generated-id');
  const unitId = 'kB45g8G7uUeiLATc';
  system.requirements = { ...system.requirements, currency: { enabled: true } };
  content.currencyConfig.units = [
    ...content.currencyConfig.units,
    { id: unitId, label: 'Handfuls', actorPath: 'system.currency.handfuls', contains: [] },
  ];
  recipe.ingredientSets[0].ingredientGroups.push({
    id: 's1-currency',
    options: [{ match: { type: 'currency', unit: unitId, amount: 8 } }],
  });
}

/**
 * The three player-side currency states: Bend Horseshoe costs `amount` gp, under a
 * Smithing that takes part in currency. Every lab actor holds 45 gp, so 10 is affordable and 500
 * is not. `unresolvable` blanks the gold unit's `actorPath`, which is a world currency profile the
 * spend strategy cannot read a balance off, so the cost carries no verdict at all.
 */
function seedCurrencyCost(state, { amount, unresolvable = false }) {
  return (content) => {
    const { recipe, system } = recipeAndSystem(content, 'sm-r-horseshoe', state);
    system.requirements = { ...system.requirements, currency: { enabled: true } };
    if (unresolvable) {
      content.currencyConfig.units = content.currencyConfig.units.map((unit) => {
        if (unit.id !== 'gp') return unit;
        const unreadable = { ...unit };
        delete unreadable.actorPath;
        return unreadable;
      });
    }
    recipe.ingredientSets[0].ingredientGroups.push({
      id: 's1-currency',
      options: [{ match: { type: 'currency', unit: 'gp', amount } }],
    });
  };
}

/** `reward-craft`: the `reward-kinds` horseshoe under a knowledge-visibility Smithing, so the craft
 *  clears the pre-flight, also re-teaching itself, which Brenna knows (`seedRewardCraftLearned`). */
function seedRewardCraft(content) {
  seedRewardKinds(content);
  const { recipe, system } = recipeAndSystem(content, 'sm-r-horseshoe', 'reward-craft');
  system.visibilityMode = 'knowledge';
  recipe.resultGroups[0].results.push({
    id: 'sm-r-horseshoe-known',
    kind: 'knowledge',
    recipeId: 'sm-r-horseshoe',
    quantity: 1,
  });
}

/** `reward-duplicate`: Bend Horseshoe's first result listed twice under one id, a repeat save refuses. */
function seedRewardDuplicate(content) {
  const { recipe } = recipeAndSystem(content, 'sm-r-horseshoe', 'reward-duplicate');
  const [first] = recipe.resultGroups[0].results;
  first.id ||= 'sm-r-horseshoe-shoe';
  recipe.resultGroups[0].results.push({ ...first });
}

/** `reward-missing`: the `reward-craft` horseshoe also teaching a recipe Smithing does not hold. */
function seedRewardMissing(content) {
  seedRewardCraft(content);
  const { recipe } = recipeAndSystem(content, 'sm-r-horseshoe', 'reward-missing');
  recipe.resultGroups[0].results.push({
    id: 'sm-r-horseshoe-retired',
    kind: 'knowledge',
    recipeId: 'sm-r-retired-lore',
    quantity: 1,
  });
}

function seedRewardCraftLearned(actors) {
  const brenna = actors.find((actor) => actor.id === 'lab-actor-brenna');
  const learned = brenna?.flags?.fabricate?.fabricate?.learnedRecipes ?? {};
  seedFabricateFlag(brenna, ['fabricate', 'learnedRecipes'], {
    ...learned,
    'sm-r-horseshoe': { sourceItemUuid: null, learnedAt: 1_200_000 },
  });
}

/** `reward-group`: Bend Horseshoe also leaves the player a pick of up to two — an
 *  ingot, a guild bounty or the longsword's recipe — under a knowledge-visibility Smithing that
 *  takes part in currency, so the craft clears the pre-flight and its outputs preview the group. */
function seedRewardGroup(content) {
  const { recipe, system } = recipeAndSystem(content, 'sm-r-horseshoe', 'reward-group');
  system.requirements = { ...system.requirements, currency: { enabled: true } };
  system.visibilityMode = 'knowledge';
  recipe.resultGroups[0].results.push({
    id: 'sm-r-horseshoe-reward',
    awardStrategy: 'upTo',
    awardCount: 2,
    alternatives: [
      { id: 'ingot', componentId: 'sm-iron-ingot', quantity: 2 },
      { id: 'bounty', kind: 'currency', unit: 'gp', quantity: 12, label: 'Guild bounty' },
      { id: 'lore', kind: 'knowledge', recipeId: 'sm-r-longsword', quantity: 1 },
    ],
  });
}

/** A rolled group's member, drawn when its selection roll lands in `from`–`to`. */
const drawn = (id, componentId, quantity, from, to) => ({
  id,
  componentId,
  quantity,
  selectionRange: { from, to },
});

/** `reward-group-rolled`: Bend Horseshoe's outputs also draw by roll — one of two on
 *  a d6 ladder, and up to two of three — so its preview states both rolled captions. */
function seedRewardGroupRolled(content) {
  const { recipe } = recipeAndSystem(content, 'sm-r-horseshoe', 'reward-group-rolled');
  recipe.resultGroups[0].results.push(
    {
      id: 'sm-r-horseshoe-draw',
      chooser: 'rolled',
      selectionFormula: '1d6',
      alternatives: [
        drawn('scrap', 'sm-iron-ingot', 1, 1, 3),
        drawn('bar', 'sm-iron-ingot', 2, 4, 6),
      ],
    },
    {
      id: 'sm-r-horseshoe-draws',
      chooser: 'rolled',
      awardStrategy: 'upTo',
      awardCount: 2,
      selectionFormula: '1d6',
      alternatives: [
        drawn('coal', 'sm-coal', 1, 1, 2),
        drawn('more-coal', 'sm-coal', 2, 3, 4),
        drawn('ingot', 'sm-iron-ingot', 1, 5, 6),
      ],
    }
  );
}

/** `reward-tiers`: the Runeblade's masterwork tier also pays a labelled commission. */
function seedRewardTiers(content) {
  const { recipe, system } = recipeAndSystem(content, 'rw-r-blade', 'reward-tiers');
  system.requirements = { ...system.requirements, currency: { enabled: true } };
  recipe.resultGroups[0].results.push({
    id: 'rw-r-blade-commission',
    kind: 'currency',
    unit: 'gp',
    quantity: 25,
    label: 'Guild commission',
  });
}

/** `unnamed`: the horseshoe recipe's result names no component, as an item-only one does. */
function seedUnnamedResult(content) {
  const recipe = content.recipes.find((entry) => entry.id === 'sm-r-horseshoe');
  const [result] = recipe?.resultGroups?.[0]?.results ?? [];
  if (!result) return;
  delete result.componentId;
  result.itemUuid = 'Item.sm-horseshoe';
}

/** `history-just-resolved-rewards`: the waxed cord's stage also pays a labelled credit, under a
 *  workshop that takes part in currency, so the banner the execute raises states it. */
function seedJustResolvedRewards(content) {
  const id = journalPrototypeRecipeId('cord');
  const { recipe, system } = recipeAndSystem(content, id, 'history-just-resolved-rewards');
  system.requirements = { ...system.requirements, currency: { enabled: true } };
  recipe.resultGroups[0].results.push({
    id: 'jp-cord-fee',
    kind: 'currency',
    unit: 'gp',
    quantity: 3,
    label: 'Chandler’s fee',
  });
}

/** `routed-shared`: the gold route also routes to the Ring, so two sets share it and
 *  nothing reaches the Amulet. */
function seedRoutedShared(content) {
  const { recipe } = recipeAndSystem(content, 'jw-r-cast', 'routed-shared');
  recipe.ingredientSets = recipe.ingredientSets.map((set) =>
    set.id === 'jw-set-gold' ? { ...set, resultGroupId: 'jw-grp-ring' } : set
  );
}

/** `routed-shared-long`: the shared Ring with a silver route named at about forty characters. */
function seedRoutedSharedLong(content) {
  seedRoutedShared(content);
  const { recipe } = recipeAndSystem(content, 'jw-r-cast', 'routed-shared-long');
  recipe.ingredientSets = recipe.ingredientSets.map((set) =>
    set.id === 'jw-set-silver' ? { ...set, name: 'Silver route through the lost-wax mould' } : set
  );
}

/** `routed-unreachable`: a third result set, the Brooch, that no ingredient set names. It is the
 *  first card, so a frame shows it above the fold; both sets name their result set, so the first
 *  card's default route reaches nothing. */
function seedRoutedUnreachable(content) {
  const { recipe } = recipeAndSystem(content, 'jw-r-cast', 'routed-unreachable');
  recipe.resultGroups = [
    { id: 'jw-grp-brooch', name: 'Brooch', results: [{ componentId: 'jw-ring', quantity: 1 }] },
    ...recipe.resultGroups,
  ];
}

/** `routed-default`: neither set names a result set, so both reach the Ring by default. */
function seedRoutedDefault(content) {
  const { recipe } = recipeAndSystem(content, 'jw-r-cast', 'routed-default');
  recipe.ingredientSets = recipe.ingredientSets.map(({ resultGroupId: _routed, ...set }) => set);
}

/** `routed-check-stale`: Runework stops offering a failed tier, and the Standard Blade still lists
 *  it beside a tier id the check does not define. */
function seedRoutedCheckStale(content) {
  const { recipe, system } = recipeAndSystem(content, 'rw-r-blade', 'routed-check-stale');
  system.craftingCheck = { ...system.craftingCheck, failureResultPolicy: 'never' };
  recipe.resultGroups = recipe.resultGroups.map((group) =>
    group.id === 'rw-grp-standard'
      ? { ...group, checkOutcomeIds: ['rw-standard', 'rw-ruined', 'rw-retired'] }
      : group
  );
}

/** `routed-check-no-success`: no Runework tier is a Success and failed checks produce nothing, so
 *  no tier can be offered and each result set states the policy hint where Assign would be. */
function seedRoutedCheckNoSuccess(content) {
  const { system } = recipeAndSystem(content, 'rw-r-blade', 'routed-check-no-success');
  const { craftingCheck } = system;
  const routed = craftingCheck.routed;
  system.craftingCheck = {
    ...craftingCheck,
    failureResultPolicy: 'never',
    routed: {
      ...routed,
      relativeOutcomes: routed.relativeOutcomes.map((tier) => ({ ...tier, success: false })),
    },
  };
}

/** `check-two-sets`: the Runeblade gains a second, unnamed ingredient set. */
function seedCheckTwoSets(content) {
  const { recipe } = recipeAndSystem(content, 'rw-r-blade', 'check-two-sets');
  const [stock] = recipe.ingredientSets;
  recipe.ingredientSets = [
    ...recipe.ingredientSets,
    {
      id: 'rw-set-salvaged',
      name: '',
      ingredientGroups: [{ ...stock.ingredientGroups[0], id: 'rw-set-salvaged-g1' }],
    },
  ];
}

/** `routing-fixed`: Runework rolls fixed tiers with a gap at 15 under `policy`; the
 *  Runeblade's minimum is Standard, and its Standard Blade lists Fine and Standard. */
function seedRoutingFixed(content, state = 'routing-fixed', policy = 'never') {
  const { recipe, system } = recipeAndSystem(content, 'rw-r-blade', state);
  const tier = (id, name, success, start, end) => ({
    id,
    name,
    success,
    breakTools: !success,
    start,
    end,
  });
  system.craftingCheck = {
    ...system.craftingCheck,
    failureResultPolicy: policy,
    routed: {
      ...system.craftingCheck.routed,
      type: 'fixed',
      fixedOutcomes: [
        tier('rw-masterwork', 'Masterwork', true, 18, 20),
        tier('rw-fine', 'Fine', true, 16, 17),
        tier('rw-standard', 'Standard', true, 12, 14),
        tier('rw-rough', 'Rough', true, 8, 11),
        tier('rw-ruined', 'Ruined', false, 1, 7),
      ],
    },
  };
  recipe.minSuccessOutcomeId = 'rw-standard';
  recipe.resultGroups = recipe.resultGroups.map((group) =>
    group.id === 'rw-grp-standard'
      ? { ...group, checkOutcomeIds: ['rw-fine', 'rw-standard'] }
      : group
  );
}

/** `routing-fixed-permitted`: the same under `perRecord`, so Ruined routes on a forced failure. */
function seedRoutingFixedPermitted(content) {
  seedRoutingFixed(content, 'routing-fixed-permitted', 'perRecord');
}

/** `routing-distinct`: each Runework tier reaches its own result set, so no row carries a marker. */
function seedRoutingDistinct(content) {
  const { recipe, system } = recipeAndSystem(content, 'rw-r-blade', 'routing-distinct');
  const tier = (id, name, success, start, end) => ({
    id,
    name,
    success,
    breakTools: !success,
    start,
    end,
  });
  system.craftingCheck = {
    ...system.craftingCheck,
    failureResultPolicy: 'never',
    routed: {
      ...system.craftingCheck.routed,
      type: 'fixed',
      fixedOutcomes: [
        tier('rw-masterwork', 'Masterwork', true, 16, 20),
        tier('rw-standard', 'Standard', true, 8, 15),
        tier('rw-ruined', 'Ruined', false, 1, 7),
      ],
    },
  };
  recipe.minSuccessOutcomeId = 'rw-standard';
  recipe.resultGroups = recipe.resultGroups.map((group) => ({
    ...group,
    checkOutcomeIds: group.id === 'rw-grp-master' ? ['rw-masterwork'] : ['rw-standard'],
  }));
}

/** `routing-multistep`: Runework turns multi-step on and the Runeblade keeps its result sets; its
 *  first step has two that list no tier, and its second has none of its own, so it borrows them. */
function seedRoutingMultistep(content) {
  const { recipe, system } = recipeAndSystem(content, 'rw-r-blade', 'routing-multistep');
  system.features = { ...system.features, multiStepRecipes: true };
  const group = (id, name) => ({
    id,
    name,
    checkOutcomeIds: [],
    results: [{ componentId: 'rw-blade-standard', quantity: 1 }],
  });
  recipe.steps = [
    {
      id: 'rw-step-forge',
      name: 'Forge the blank',
      ingredientSets: recipe.ingredientSets,
      resultGroups: [
        group('rw-grp-step-master', 'Masterwork'),
        group('rw-grp-step-standard', 'Standard'),
      ],
    },
    { id: 'rw-step-etch', name: 'Etch the runes', ingredientSets: [], resultGroups: [] },
  ];
}

/** `routed-failure-set`: Runework's Runeblade gains a failure result set with no line, beside its
 *  two tier-linked sets, for a switch into Iterative from Routed by check. */
function seedRoutedFailureSet(content) {
  const { recipe } = recipeAndSystem(content, 'rw-r-blade', 'routed-failure-set');
  recipe.resultGroups = [
    ...recipe.resultGroups,
    {
      id: 'rw-grp-failure',
      name: 'Cracked Blank',
      role: 'failure',
      results: [{ componentId: 'rw-bar', quantity: 1 }],
    },
  ];
}

const SWAGE_TOOL = Object.freeze({
  id: 'sm-tool-swage',
  name: 'Swage Block',
  registeredItemUuid: 'Item.sm-tool-swage',
  originItemUuid: 'Item.sm-tool-swage',
  img: `${ICON_BASE}/tools/smithing/anvil.webp`,
  aliasItemUuids: [],
  breakage: { mode: 'limitedUses', maxUses: null },
});

/** `tools-any-one-of`: Fold Steel Ingot needs the Hammer and any one of the Forge Tongs or a Swage
 *  Block, which Smithing gains and Brenna does not carry, so its Tools read one Have and one Missing. */
function seedToolsAnyOneOf(content) {
  const { recipe, system } = recipeAndSystem(content, 'sm-r-steel-ingot', 'tools-any-one-of');
  system.tools = [...(system.tools ?? []), structuredClone(SWAGE_TOOL)];
  recipe.toolIds = ['sm-tool-hammer'];
  recipe.toolAlternatives = [
    { id: 'sm-r-steel-ingot-grip', toolIds: ['sm-tool-tongs', 'sm-tool-swage'] },
  ];
}

/** `tools-pair`: Fold Steel Ingot needs the Hammer and either the Forge Tongs or the Swage Block
 *  and the Anvil together, so its Tools read a single, and an option of two Tools each with its own
 *  state. */
function seedToolsPair(content) {
  const { recipe, system } = recipeAndSystem(content, 'sm-r-steel-ingot', 'tools-pair');
  system.tools = [...(system.tools ?? []), structuredClone(SWAGE_TOOL)];
  recipe.toolIds = ['sm-tool-hammer'];
  recipe.toolAlternatives = [
    {
      id: 'sm-r-steel-ingot-grip',
      toolIds: ['sm-tool-tongs'],
      allOf: [{ id: 'sm-r-steel-ingot-swage-anvil', toolIds: ['sm-tool-swage', 'sm-tool-anvil'] }],
    },
  ];
}

/** `failure-policy-never`: Verrin Alchemy produces nothing on a failed check, and the
 *  Elixir of Vigour keeps its failure set, which the editor then draws with the policy note. */
function seedFailurePolicyNever(content) {
  const { system } = recipeAndSystem(content, 'al-r-elixir', 'failure-policy-never');
  system.craftingCheck = { ...system.craftingCheck, failureResultPolicy: 'never' };
}

const RESULT_ROW_STATES = Object.freeze({
  unnamed: seedUnnamedResult,
  'reward-kinds': seedRewardKinds,
  'currency-generated-id': seedCurrencyGeneratedId,
  'currency-affordable': seedCurrencyCost('currency-affordable', { amount: 10 }),
  'currency-unaffordable': seedCurrencyCost('currency-unaffordable', { amount: 500 }),
  'currency-unresolvable': seedCurrencyCost('currency-unresolvable', {
    amount: 10,
    unresolvable: true,
  }),
  'reward-craft': seedRewardCraft,
  'reward-missing': seedRewardMissing,
  'reward-duplicate': seedRewardDuplicate,
  'reward-group': seedRewardGroup,
  'reward-group-rolled': seedRewardGroupRolled,
  ...ALL_OF_RESULT_ROW_STATES,
  ...DISCLOSURE_RESULT_ROW_STATES,
  ...RECENT_CRAFTS_RESULT_ROW_STATES,
  'reward-tiers': seedRewardTiers,
  'routed-shared': seedRoutedShared,
  'routed-shared-long': seedRoutedSharedLong,
  'routed-unreachable': seedRoutedUnreachable,
  'routed-default': seedRoutedDefault,
  'routed-check-stale': seedRoutedCheckStale,
  'routed-check-no-success': seedRoutedCheckNoSuccess,
  'routed-failure-set': seedRoutedFailureSet,
  'check-two-sets': seedCheckTwoSets,
  'routing-fixed': seedRoutingFixed,
  'routing-fixed-permitted': seedRoutingFixedPermitted,
  'routing-distinct': seedRoutingDistinct,
  'routing-multistep': seedRoutingMultistep,
  'failure-policy-never': seedFailurePolicyNever,
  'tools-any-one-of': seedToolsAnyOneOf,
  'tools-pair': seedToolsPair,
});

function seedResultRowState(content, state) {
  RESULT_ROW_STATES[state]?.(content);
}

function seedGatheringTaskMode(content, mode) {
  // Roll-under evaluations: `routed-under` reads Brenna's Intelligence, and
  // `routed-under-fixed` is the fixed ladder whose Journal bands read `≤`; and
  // `routed-count` counts five d10s at 7 or more, exploding once from 9. Declared
  // here because a fixture test evaluates this function's text on its own.
  const underEvaluations = {
    'routed-under': {
      product: 'sum',
      direction: 'under',
      target: { source: 'attribute', expression: '@abilities.int.mod' },
    },
    'routed-under-fixed': { product: 'sum', direction: 'under', target: { source: 'fixed' } },
    'routed-count': {
      product: 'count',
      direction: 'over',
      pool: {
        die: 10,
        base: '5',
        threshold: '7',
        required: 2,
        explode: { enabled: true, faces: { kind: 'from', value: 9 }, once: true },
      },
    },
  };
  // Three Results strips: a Progressive task's ordered steps, a Check task under a check with no
  // tiers, and a d100 task whose two drop rows share a component under a one-drop reward rule.
  // `progressive-empty` holds no step at all, so the start gate refuses it as misconfigured.
  const keepsDrops = {
    progressive: 'progressive',
    'progressive-empty': 'progressive',
    'reward-rule': 'd100',
  };
  const modes = [
    'straight',
    'routed',
    'routed-unmatched',
    // Two sets named after one outcome, which the upgrade assigns to both; an outcome with no name;
    // a second set no outcome names, beside the one Abundant is on; a Failure set kept from Simple.
    'routed-shared',
    'routed-unnamed',
    'routed-second-set',
    'routed-failure-held',
    // Abundant's set pays gold beside its Emberbloom, under a system that takes part in currency.
    'routed-currency',
    'routed-no-tiers',
    // Abundant assigned to a set that holds no results, which Validation warns about (#3886).
    'routed-empty',
    'straight-duplicate',
    ...Object.keys(keepsDrops),
    ...Object.keys(underEvaluations),
  ];
  if (!modes.includes(mode)) return;
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  const task = structuredClone(slice.tasks.find((entry) => entry.id === 'hb-task-slowbloom'));
  const replaceTask = (entry) => (entry.id === task.id ? task : entry);
  // The system stores the case's mode, so the startup election keeps the task as authored.
  const storedMode = keepsDrops[mode] ?? (mode.startsWith('straight') ? 'simple' : 'routed');
  slice.resolutionMode = storedMode;
  system.gatheringCraftingCheck = {
    ...system.gatheringCraftingCheck,
    enabled: storedMode !== 'simple',
  };
  if (keepsDrops[mode]) {
    task.resolutionMode = keepsDrops[mode];
    if (mode === 'reward-rule') {
      task.dropRows.push({ ...task.dropRows[0], id: 'hb-slowbloom-drop-again', dropRate: 20 });
    }
    // Ground Reagent's step shows its gathering complication; Frostcap's crafting one is not shown.
    if (mode === 'progressive') {
      const steps = ['hb-moonleaf', 'hb-mortar-dust', 'hb-frostcap'];
      const results = steps.map((id) => ({ id: `lab-step-${id}`, componentId: id, quantity: 1 }));
      task.resultGroups = [{ id: 'lab-gathering-steps', name: '', results }];
    }
    if (mode === 'progressive-empty') task.resultGroups = [];
    slice.tasks = slice.tasks.map(replaceTask);
    content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(replaceTask);
    return;
  }
  task.resolutionMode = mode.startsWith('straight') ? 'straight' : 'routed';
  task.resultGroups = [
    {
      id: 'lab-gathering-yield',
      name: mode === 'routed-unmatched' ? 'Old abundance name' : 'Abundant',
      ...(mode === 'routed-empty' && { checkOutcomeIds: ['lab-abundant'] }),
      results:
        mode === 'routed-empty'
          ? []
          : [
              { id: 'lab-gathering-emberbloom', componentId: 'hb-emberbloom', quantity: 2 },
              ...(mode === 'routed-currency'
                ? [{ id: 'lab-gathering-gold', kind: 'currency', unit: 'gp', quantity: 25 }]
                : []),
            ],
    },
    ...(mode === 'routed-shared' || mode === 'routed-second-set'
      ? [
          {
            id: 'lab-gathering-yield-too',
            name: mode === 'routed-shared' ? 'abundant' : 'Moonleaf',
            results: [{ id: 'lab-gathering-moonleaf', componentId: 'hb-moonleaf', quantity: 1 }],
          },
        ]
      : []),
    ...(mode === 'routed-failure-held'
      ? [{ id: 'lab-gathering-failure', name: 'Failure', role: 'failure', results: [] }]
      : []),
  ];
  // `straight-duplicate`: the same result listed twice under one id, which Save refuses.
  if (mode === 'straight-duplicate') {
    const [first] = task.resultGroups[0].results;
    task.resultGroups[0].results.push({ ...first });
  }
  // `routed-under`: a roll-under target read from Brenna's Intelligence, difficulty -1.
  if (mode === 'routed-under') task.adjustmentOverride = -1;
  if (mode === 'routed-currency') {
    system.requirements = { ...system.requirements, currency: { enabled: true } };
  }
  if (!mode.startsWith('straight')) {
    const evaluation = underEvaluations[mode];
    system.gatheringCraftingCheck = {
      ...system.gatheringCraftingCheck,
      routed: {
        rollFormula: '1d20',
        dc: 15,
        type: 'relative',
        thresholdMode: 'meet',
        ...(evaluation && { evaluation }),
        relativeOutcomes:
          mode === 'routed-no-tiers'
            ? []
            : [
                {
                  id: 'lab-abundant',
                  name: mode === 'routed-unnamed' ? '' : 'Abundant',
                  success: true,
                  dc: 0,
                },
                { id: 'lab-failed', name: 'Failed', success: false, dc: -15 },
              ],
      },
    };
  }
  slice.tasks = slice.tasks.map(replaceTask);
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(replaceTask);
}

/**
 * An authored custom check-modifier pick on the herbalism salvage component and gathering task,
 * each inside that host's own default set so a case can un-mark one on the Checks
 * tab and leave the other eligible. Every copy is written: the world list and each system's own.
 */
function seedSubjectModifierPicks(content, state) {
  if (state !== 'suppressed' && state !== 'missing') return;
  // `missing` swaps the second pick for an id the catalogue never held, as after a deletion.
  const second = state === 'missing' ? 'hb-mod-deleted' : 'hb-mod-tools';
  const component = { id: 'hb-cracked-alembic', ids: ['hb-mod-medicine', second] };
  const task = { id: 'hb-task-slowbloom', ids: ['hb-mod-nature', second] };
  const pickSalvage = (entry) =>
    entry.id === component.id
      ? { ...entry, salvage: { ...entry.salvage, checkModifierIds: [...component.ids] } }
      : entry;
  const pickTask = (entry) =>
    entry.id === task.id ? { ...entry, checkModifierIds: [...task.ids] } : entry;
  content.components = content.components.map(pickSalvage);
  for (const system of content.systems) {
    if (system.components) system.components = system.components.map(pickSalvage);
  }
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.tasks = slice.tasks.map(pickTask);
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(pickTask);
}

/**
 * Ashfall Runework's routed crafting check graded roll-under: `routed-under` against
 * its fixed DC 12, and `routed-under-multiply` against a character value whose Ruined tier is
 * Otherwise, so the Journal ladder states `≤` bands or labelled multipliers. `routed-count` counts
 * five d10s at 7 or more against two needed, cancelling on the worst face, and
 * `routed-count-unordered` needs three from tiers authored out of order.
 */
export function seedRuneworkCheckMode(content, mode) {
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.RUNEWORK);
  const routed = system?.craftingCheck?.routed;
  if (system && routed && mode === 'salvage-triggers') {
    // The component editor lists complication triggers from a PROGRESSIVE check block,
    // and draws its complications section only when some activity is progressive. Runework
    // authors its triggers on the ROUTED block, so neither holds until salvage is progressive.
    system.salvageResolutionMode = 'progressive';
    system.salvageCraftingCheck = {
      ...system.salvageCraftingCheck,
      progressive: {
        rollFormula: '1d20 + @abilities.int.mod',
        thresholds: { success: 10 },
        awardMode: 'equal',
        checkBreakage: structuredClone(routed.checkBreakage),
      },
    };
    return;
  }
  if (routed && mode?.startsWith('routed-count')) {
    const unordered = mode === 'routed-count-unordered';
    const extra = unordered
      ? { 'rw-masterwork': 1, 'rw-standard': 0, 'rw-ruined': -2 }
      : { 'rw-masterwork': 2, 'rw-standard': 0, 'rw-ruined': -2 };
    const order = unordered ? ['rw-standard', 'rw-ruined', 'rw-masterwork'] : null;
    const outcomes = order
      ? order.map((id) => routed.relativeOutcomes.find((outcome) => outcome.id === id))
      : routed.relativeOutcomes;
    system.craftingCheck = {
      ...system.craftingCheck,
      routed: {
        ...routed,
        evaluation: {
          product: 'count',
          direction: 'over',
          pool: {
            die: 10,
            base: '5',
            threshold: '7',
            required: unordered ? 3 : 2,
            cancel: { enabled: true, faces: { kind: 'worst' } },
          },
        },
        relativeOutcomes: outcomes.map((outcome) => ({ ...outcome, dc: extra[outcome.id] })),
      },
    };
    return;
  }
  if (!routed || !['routed-under', 'routed-under-multiply'].includes(mode)) return;
  const multiply = mode === 'routed-under-multiply';
  const adjustments = { 'rw-masterwork': 0.2, 'rw-standard': 0.5, 'rw-ruined': null };
  system.craftingCheck = {
    ...system.craftingCheck,
    routed: {
      ...routed,
      evaluation: {
        product: 'sum',
        direction: 'under',
        target: multiply
          ? { source: 'attribute', expression: '@abilities.int.value', adjustmentKind: 'multiply' }
          : { source: 'fixed' },
      },
      relativeOutcomes: routed.relativeOutcomes.map((outcome) =>
        multiply ? { ...outcome, adjustment: adjustments[outcome.id] } : outcome
      ),
    },
  };
}

/**
 * The salvage and gathering-task check override states:
 * Smithing's salvage and routed gathering checks read `evaluation`, and the Longsword and the
 * Prospect task carry the overrides each state shows, with the other field kept dormant.
 */
const FIXED_OVER = Object.freeze({
  direction: 'over',
  source: 'fixed',
  kind: 'add',
  salvage: [15, null],
  task: [12, null],
});
const CHECK_OVERRIDE_STATES = Object.freeze({
  'fixed-over': FIXED_OVER,
  'fixed-under': { source: 'fixed', kind: 'add', salvage: [15, null], task: [12, null] },
  add: { source: 'attribute', kind: 'add', salvage: [15, -2], task: [15, 0] },
  multiply: { source: 'attribute', kind: 'multiply', salvage: [15, 0.5], task: [15, 0.5] },
  default: { source: 'attribute', kind: 'add', salvage: [15, null], task: [15, null] },
  custom: { source: 'attribute', kind: 'multiply', salvage: [15, 0.7], task: [15, 0.7] },
  // Routed salvage whose `routed` check alone reads a character value: the override must follow it.
  routed: { source: 'attribute', kind: 'add', salvage: [15, -2], task: [15, -2], routed: true },
  // A kept override authored under `add`, invalidated by a switch to `multiply`: the
  // field itself, not just readiness, must name it.
  invalid: { source: 'attribute', kind: 'multiply', salvage: [15, -2], task: [15, -2] },
  // Counting checks: the successes needed override, a Standard preset, a
  // custom count, and the system default, each beside a kept DC override the count never reads.
  'count-preset': { count: true, salvage: [15, null, 3], task: [12, null, null] },
  'count-custom': { count: true, salvage: [15, null, 6], task: [12, null, null] },
  'count-default': { count: true, salvage: [15, null, null], task: [12, null, null] },
  count: { count: true, salvage: [15, null, null], task: [12, null, null] },
  // The gathering check reads no task override: one DC for every attempt, and fixed roll bands.
  'dc-system': { ...FIXED_OVER, gathering: { dcScope: 'system' } },
  'fixed-bands': { ...FIXED_OVER, gathering: { type: 'fixed', fixedOutcomes: [] } },
  // The task picks the check's Hard tier, and a tier since deleted from it.
  tier: { ...FIXED_OVER, task: [null, null], tierId: 'lab-ov-hard' },
  'tier-missing': { ...FIXED_OVER, task: [null, null], tierId: 'lab-ov-retired' },
  // The task's own DC read over its Hard tier.
  override: { ...FIXED_OVER, tierId: 'lab-ov-hard' },
});

/** The counting evaluation the count override states read: d10s, success on 8 or more. */
const OVERRIDE_COUNT = Object.freeze({
  product: 'count',
  direction: 'over',
  pool: { die: 10, base: '4', threshold: '8', required: 2 },
});

/** A relative routed check over `evaluation`, as the salvage and gathering states seed it. */
const routedCheck = (evaluation) => ({
  rollFormula: '1d20',
  dc: 15,
  type: 'relative',
  thresholdMode: 'meet',
  relativeOutcomes: [
    { id: 'lab-ov-found', name: 'Found', success: true, dc: 0 },
    { id: 'lab-ov-missed', name: 'Missed', success: false, dc: -15 },
  ],
  evaluation,
});

/** Herbalism's progressive check without its formula: a system blocker. */
function blockHerbalism(content) {
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM);
  const check = system.craftingCheck;
  system.craftingCheck = { ...check, progressive: { ...check.progressive, rollFormula: '' } };
}

/** Bend Horseshoe asks for five of any ingot, which Brenna alone holds as two stacks — five iron,
 *  four steel — so its slot opens the held-stack picker with one stack short. Not ore:
 *  Vosk's iron ore shares Brenna's lab item uuid, and a stack's id must be unique. */
function seedTagStacks(content) {
  const { recipe } = recipeAndSystem(content, 'sm-r-horseshoe', 'tagStacks');
  const anyIngot = { match: { type: 'tags', tags: ['ingot'], tagMatch: 'any' }, quantity: 5 };
  recipe.ingredientSets = [
    { id: 's1', ingredientGroups: [{ id: 's1-g1', name: 'Ingot', options: [anyIngot] }] },
  ];
}

/** Prospect the Seam's depleted-marker art, for the art picker's filled frame. */
/** Tend the Slow Bloom in two of Herbalism's biomes and one id its vocabulary no longer holds. */
function seedTaskBiomes(content) {
  const withBiomes = (entry) =>
    entry.id === 'hb-task-slowbloom'
      ? { ...entry, biomes: ['mountain', 'forest', 'sunken-grove'] }
      : entry;
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.tasks = slice.tasks.map(withBiomes);
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(withBiomes);
}

/**
 * Store Tend the Slow Bloom's duration as the editor never writes it: weeks and 1.5 hours, or for
 * `kind` `invalid` a non-numeric hour that players cannot start.
 */
function seedOddDuration(content, kind) {
  const timeRequirement = kind === 'invalid' ? { hours: 'x' } : { weeks: 1, hours: 1.5 };
  const odd = (entry) => (entry.id === 'hb-task-slowbloom' ? { ...entry, timeRequirement } : entry);
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.HERBALISM];
  slice.tasks = slice.tasks.map(odd);
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(odd);
}

/** Take Smithing's picture away; every other lab system keeps its own. */
function stripSystemArt(content) {
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.SMITHING);
  delete system.img;
}

function seedDepletedImage(content) {
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.SMITHING];
  const withImage = (entry) =>
    entry.id === 'sm-task-prospect'
      ? {
          ...entry,
          nodes: {
            ...entry.nodes,
            depletedBehavior: {
              swapImage: `${ICON_BASE}/environment/wilderness/cave-entrance-mountain.webp`,
            },
          },
        }
      : entry;
  slice.tasks = slice.tasks.map(withImage);
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(withImage);
}

/** Choking dust's macro names `macroUuid`: `Macro.lab-retired`, which no lab document answers, so
 *  the macro zone draws its missing face with Relink, or the lab's script macro, so a
 *  stage complication sentence names it. */
function seedComplicationMacro(content, macroUuid) {
  const relink = (entry) => (entry.id === 'hb-comp-dust-cloud' ? { ...entry, macroUuid } : entry);
  const withRelinked = (components) =>
    components.map((entry) =>
      entry.id === 'hb-mortar-dust'
        ? { ...entry, complications: entry.complications.map(relink) }
        : entry
    );
  for (const system of content.systems) system.components = withRelinked(system.components ?? []);
  content.components = withRelinked(content.components);
}

/** Each Choking dust macro seed behind its own flag; with neither, the macro stays unlinked. */
export function seedComplicationMacros(
  content,
  { missingComplicationMacro, namedComplicationMacro }
) {
  if (missingComplicationMacro) seedComplicationMacro(content, 'Macro.lab-retired');
  if (namedComplicationMacro) seedComplicationMacro(content, LAB_MACRO_UUIDS.readMomentum);
}

function seedCheckOverride(content, state) {
  const spec = CHECK_OVERRIDE_STATES[state];
  if (!spec) return;
  const evaluation = spec.count
    ? OVERRIDE_COUNT
    : {
        product: 'sum',
        direction: spec.direction ?? 'under',
        target: {
          source: spec.source,
          expression: '@skills.med.mod + 8',
          adjustmentKind: spec.kind,
          baseAdjustment: null,
        },
      };
  const multiply = spec.kind === 'multiply';
  const tiers = [
    ['Easy', 10, multiply ? 1 : 2, 2],
    [spec.source === 'fixed' ? 'Medium' : 'Standard', 15, multiply ? 0.5 : 0, 3],
    ['Hard', 20, multiply ? 0.2 : -2, 4],
  ].map(([name, dc, adjustment, successes]) => ({
    id: `lab-ov-${name.toLowerCase()}`,
    name,
    dc,
    adjustment,
    ...(spec.count && { successes }),
  }));
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.SMITHING);
  // A routed state gives `simple` a fixed target, so an override reading it would edit the DC.
  const simpleEvaluation = spec.routed
    ? { ...evaluation, target: { ...evaluation.target, source: 'fixed' } }
    : evaluation;
  system.salvageCraftingCheck = {
    enabled: true,
    simple: {
      rollFormula: '1d20',
      dc: 15,
      dcMode: 'static',
      thresholdMode: 'meet',
      tiers,
      evaluation: simpleEvaluation,
    },
    ...(spec.routed && { routed: routedCheck(evaluation) }),
  };
  if (spec.routed) system.salvageResolutionMode = 'routed';
  const gatheringTiers = spec.tierId ? { tiers } : {};
  system.gatheringCraftingCheck = {
    routed: { ...routedCheck(evaluation), ...gatheringTiers, ...spec.gathering },
  };
  const overrides = ([dcOverride, adjustmentOverride, successesOverride = null]) => ({
    dcOverride,
    adjustmentOverride,
    successesOverride,
  });
  const sword = content.components.find((entry) => entry.id === 'sm-longsword');
  sword.salvage = { ...sword.salvage, ...overrides(spec.salvage) };
  const retask = (entry) =>
    entry.id === 'sm-task-prospect'
      ? { ...entry, resolutionMode: 'routed', ...overrides(spec.task), checkTierId: spec.tierId }
      : entry;
  const slice = content.gatheringConfig.systems[LAB_SYSTEM_IDS.SMITHING];
  slice.resolutionMode = 'routed';
  slice.tasks = slice.tasks.map(retask);
  content.gatheringConfig.tasks = content.gatheringConfig.tasks.map(retask);
}

/**
 * The Smithing crafting check graded roll-under against its fixed target, so the stage
 * browser's future step label reads a Target rather than a DC.
 */
function seedJournalUnderCheck(content) {
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.SMITHING);
  system.craftingCheck = {
    ...system.craftingCheck,
    simple: {
      ...system.craftingCheck.simple,
      evaluation: { product: 'sum', direction: 'under', target: { source: 'fixed' } },
    },
  };
}

/** 14 days into the world's calendar, so relative timestamps render as something. */
export const LAB_WORLD_TIME = 1_209_600;

export function seedSettings(content, actors, managedSystemId, experimentalFeatures, noParties) {
  const settings = new Map();
  const put = (key, value) => settings.set(settingsKey(FABRICATE_NAMESPACE, key), value);
  // Membership, component sources and the remembered crafting actor are all PLAYER-CHARACTER
  // concerns.
  const characterActors = actors.filter((actor) => actor.type === 'character');
  const uuidOf = (id) => actors.find((actor) => actor.id === id)?.uuid ?? null;

  // With the smoke seed enabled the lab's own three systems would sit ALONGSIDE the smoke's, which
  // is not a 1:1 comparison - the system library would show seven rows where the smoke shows its
  // own set. Start empty and let the replayed seed be the only source of crafting data.
  put('craftingSystems', content.systems);
  put('recipes', content.recipes);
  put('gatheringEnvironments', content.environments);
  put('gatheringConfig', content.gatheringConfig);
  // The world currency ladder.
  put('currencyConfig', content.currencyConfig);
  // The world travel config.
  put('travelConfig', content.travelConfig);
  // The WORLD TOOL corpus.
  put('toolScope', content.toolScope);
  // The WORLD COMPONENT scope and the WORLD VOCABULARY. POSITION
  // AMONG THE PUTS IS COSMETIC.
  put('componentScope', content.componentScope);
  put('worldVocabulary', content.worldVocabulary);
  // FIVE parties, and every one of them earns its place in the World > Parties card list: the pane
  // is paged at four, searchable once more than one exists, and draws its enable gate, its unlinked
  // travel-actor tile and its disabled treatment only when a party is in that state.
  put(
    'gatheringParties',
    noParties
      ? []
      : [
          {
            id: 'lab-party',
            name: 'The Ashfall Company',
            // No `craftingSystemId`. Parties are world-level and cross-system by design
            // (`GatheringPartyStore`), and `_normalizeParty` returns a fixed six-field record that
            // has no such key — so authoring one asserts a scoping that does not exist and is
            // dropped on read.
            enabled: true,
            memberActorUuids: characterActors.slice(0, 3).map((actor) => actor.uuid),
            // A party cannot enable without one. The mule carries the load, which is also why he holds
            // the multi-source stock the crafting frames draw from.
            travelActorUuid: characterActors[2]?.uuid ?? characterActors[0].uuid,
            // A seed that puts the party in a realm by hand, for the header's realm chip.
            ...(content.labPartyRealmIds && {
              currentRealmOverride: { mode: 'manual', realmIds: content.labPartyRealmIds },
            }),
          },
          {
            id: 'lab-party-long-haul',
            name: 'The Long Haul',
            enabled: true,
            memberActorUuids: characterActors.slice(5).map((actor) => actor.uuid),
            travelActorUuid: uuidOf('lab-actor-wagon'),
          },
          {
            id: 'lab-party-emberwatch',
            name: 'Emberwatch Foragers',
            enabled: false,
            memberActorUuids: characterActors.slice(0, 2).map((actor) => actor.uuid),
            travelActorUuid: characterActors[0]?.uuid ?? null,
          },
          {
            id: 'lab-party-second-kiln',
            name: 'Second Kiln Crew',
            enabled: false,
            memberActorUuids: [],
            travelActorUuid: null,
          },
          {
            id: 'lab-party-wagonwright',
            name: 'The Wagonwright Circle',
            enabled: false,
            memberActorUuids: characterActors.slice(2, 3).map((actor) => actor.uuid),
            travelActorUuid: null,
          },
        ]
  );
  // ONE INHERITING SECTION, seeded so the state can be PHOTOGRAPHED. The lab runs
  // every migration, and `buildMembershipRecord` writes every section OVERRIDING for every
  // `(entity, system)` pair it creates.
  put('essenceScope', {
    entities: [],
    defaults: {},
    membership: {
      [`aether|${LAB_SYSTEM_IDS.SMITHING}`]: {
        entityId: 'aether',
        systemId: LAB_SYSTEM_IDS.SMITHING,
        inherit: { effectSource: true, macro: false },
        enabled: false,
      },
    },
  });
  // Selection preferences, so the player app opens on a populated actor and system rather than on
  // an empty-state prompt that says nothing about the UI.
  put('lastCraftingActor', characterActors[0].id);
  put('lastGatheringActor', characterActors[0].id);
  put(
    'lastComponentSources',
    content.labComponentSources ?? characterActors.map((actor) => actor.id)
  );
  put('lastManagedCraftingSystem', managedSystemId ?? LAB_SYSTEM_IDS.SMITHING);
  put('lastAlchemySystem', LAB_SYSTEM_IDS.ALCHEMY);
  put('favouriteRecipes', ['sm-r-longsword', 'hb-r-healing']);
  put('progressiveResultOrder', {});
  put('gatheringHideUnavailableEnvironments', false);
  put('managerRailCollapsed', false);
  // The smoke world runs with experimental features on, and the manager rail advertises its Graph
  // placeholder only behind that toggle.
  put('experimentalFeatures', experimentalFeatures);
  return settings;
}

/**
 * Empty the world of Tools ENTIRELY, so the world Tools Catalogue renders its no-state.
 * So all three sources go: the world corpus, every system's library, and the flat roster
 * beside them.
 *
 * @param {object} content the built lab content, mutated in place.
 */
export function stripTools(content) {
  content.tools = [];
  for (const system of content.systems ?? []) {
    if (system && typeof system === 'object') system.tools = [];
  }
  content.toolScope = {
    entities: [],
    defaults: {},
    membership: {},
    toolBreakage: content.toolScope?.toolBreakage ?? { authority: 'toolSpecific' },
  };
  const clearToolIds = (node) => {
    if (Array.isArray(node)) {
      for (const item of node) clearToolIds(item);
      return;
    }
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      if (key === 'toolIds' && Array.isArray(value)) {
        node[key] = [];
        continue;
      }
      clearToolIds(value);
    }
  };
  clearToolIds(content.recipes ?? []);
}

/**
 * Remove the world's OWN authored component records and component tags, leaving the migration's
 * lifted component records.
 *
 * @param {object} content the built lab content, mutated in place.
 */
export function stripAuthoredWorldComponents(content) {
  content.componentScope = { entities: [], defaults: {} };
  // The world vocabulary's component tags too: the Tool repair tag picker lists them whenever the
  // vocabulary store is available, so a world "with no tags" has none there either.
  content.worldVocabulary = { ...content.worldVocabulary, componentTags: [] };
}

/** The shipped travel tab label the `longTravelLabels` flag swaps for a long one. */
export const LONG_TRAVEL_LABEL_KEY = 'FABRICATE.Admin.Manager.Travel.Tabs.MapLinks';
export const LONG_TRAVEL_LABEL = 'Map Region Links Across the Active Scene';

/**
 * The lab's localizer: the shipped strings, except that `longTravelLabels` lengthens one tab label.
 *
 * @param {(key: string) => string} shippedLocalize The shipped-string resolver.
 * @param {boolean} longTravelLabels Whether to lengthen the Map Region Links tab label.
 * @returns {(key: string) => string} The lab's resolver.
 */
export function labLocalizer(shippedLocalize, longTravelLabels) {
  return (key) =>
    longTravelLabels && key === LONG_TRAVEL_LABEL_KEY ? LONG_TRAVEL_LABEL : shippedLocalize(key);
}

/**
 * Build the lab world and boot the real Fabricate facade against it.
 *
 * @param {object} [options] Options.
 * @param {number} [options.seed] Determinism seed.
 * @param {boolean} [options.noParties] Seed an EMPTY party list. Unlike `clearSystem` this
 *   needs no post-construction store call: the pane's empty state is a function of the
 *   persisted setting, so seeding `[]` is both the shortest path and the truthful one.
 * @param {boolean} [options.noTools] Build a world with NO Tools anywhere. See
 *   {@link stripTools} for why an empty `toolScope` alone would not produce one.
 * @param {boolean} [options.noAuthoredWorldComponents] Seed NO world component records of the
 *   lab's own. This does NOT empty the world component catalogue by itself — the migration still
 *   lifts one record per crafting system component — so a case wanting an empty catalogue pairs
 *   it with `clearSystem`. See {@link stripAuthoredWorldComponents}.
 * @param {boolean} [options.noInteractables] Attach NO `fabricate.interactable` behaviours to the
 *   scene's region, for the Manage Interactables panel's empty state. A FLAG rather than a second
 *   fixture shape, because it is the one state no behaviour COUNT can produce: the panel scans
 *   whatever the active scene carries, so "nothing on this scene" is a property of the world
 *   rather than of which behaviour a case opens. See `labInteractables.js` for why the two config
 *   states are seeded behaviours instead.
 * @param {boolean} [options.noSceneRegions] Give the active scene NO regions, for the Map Region
 *   Links no-regions empty state. It also skips the interactable seed, which needs a region.
 * @param {string|null} [options.journalCaseState] Focused persisted Journal state for View Lab.
 * @param {string|null} [options.resultRowState] `unnamed` for a recipe result naming no component,
 *   `reward-kinds` for Bend Horseshoe awarding a currency and a knowledge result,
 *   `currency-generated-id` for it costing a unit labelled Handfuls under a generated id,
 *   `currency-affordable`, `currency-unaffordable` or `currency-unresolvable` for it costing gold
 *   the crafter can pay, cannot pay, or that the world's currency profile cannot read,
 *   `reward-craft` for that award crafted, `reward-missing` for it also teaching a recipe its
 *   system does not hold, `reward-duplicate` for its first result listed twice, `reward-group`
 *   for it leaving a pick of up to two, `reward-group-rolled` for two groups drawn by roll,
 *   `reward-tiers` for a Runeblade tier paying a commission, one of the routing states
 *   `routed-shared`, `routed-shared-long`, `routed-unreachable`, `routed-default`,
 *   `routed-check-stale`, `routed-check-no-success`, `routed-failure-set` or `check-two-sets`,
 *   or `failure-policy-never`.
 * @param {string|null} [options.subjectModifierPicks] `suppressed` authors a custom pick on the
 *   herbalism salvage component and gathering task, `missing` one naming a deleted modifier. See {@link seedSubjectModifierPicks}.
 * @param {string|null} [options.iterative] Adds the Ironworks system in this state. See
 *   {@link seedIterativeState}.
 * @param {string|null} [options.iterativeRecipes] Authors the Ironworks recipes in this state, on
 *   top of `iterative`. See {@link seedIterativeRecipes}.
 * @param {boolean} [options.learnableBook] Hand Brenna a book she can learn whole. See
 *   {@link seedLearnableBook}.
 * @param {boolean} [options.depletedImage] See {@link seedDepletedImage}.
 * @param {boolean} [options.taskBiomes] See {@link seedTaskBiomes}.
 * @param {string} [options.oddDuration] `'1'` or `'invalid'`. See {@link seedOddDuration}.
 * @param {boolean} [options.gatheringNotUpgraded] See {@link holdGatheringModeUpgrade}.
 * @param {boolean} [options.scriptMacros] List the lab's script macro in `game.macros`, so a macro
 *   picker offers an option.
 * @param {boolean} [options.missingComplicationMacro] See {@link seedComplicationMacro}.
 * @param {boolean} [options.namedComplicationMacro] Link Choking dust to the lab's script macro.
 * @param {string} [options.timeOfDayBar] `'1'` or `'fallback'`: the time-of-day bar's periods,
 *   and the world clock at 14:34. See {@link seedTimeOfDayBar}.
 * @returns {Promise<object>} The world, with `fabricate`, `shim`, and `content` attached.
 */
export async function buildLabWorld({
  seed = 20_260_601,
  managedSystemId = null,
  experimentalFeatures = true,
  clearSystem = false,
  longTravelLabels = false,
  noParties = false,
  noTools = false,
  noAuthoredWorldComponents = false,
  noInteractables = false,
  noSceneRegions = false,
  gatheringTaskMode = null,
  gatheringSystemMode = null,
  runeworkCheckMode = null,
  checkOverride = null,
  journalCaseState = null,
  checkPreviewState = null,
  iterative = null,
  iterativeRecipes = null,
  resultRowState = null,
  subjectModifierPicks = null,
  learnableBook = false,
  systemBlocked = false,
  systemNoArt = false,
  depletedImage = false,
  taskBiomes = false,
  oddDuration = '',
  gatheringNotUpgraded = false,
  scriptMacros = false,
  missingComplicationMacro = false,
  namedComplicationMacro = false,
  tagStacks = false,
  timeOfDayBar = '',
} = {}) {
  const content = buildLabContent({ journalCaseState });
  if (
    ['ready-single', 'waiting-auto-eligible', 'automatic-completion'].includes(journalCaseState)
  ) {
    seedJournalNoCheckFixture(content);
  }
  if (journalCaseState === 'future-stage-under') seedJournalUnderCheck(content);
  seedIterativeState(content, iterative);
  seedGatheringTaskMode(content, gatheringTaskMode);
  seedGatheringSystemMode(content, gatheringSystemMode);
  seedResultRowState(content, resultRowState);
  seedSubjectModifierPicks(content, subjectModifierPicks);
  if (journalCaseState === 'history-just-resolved-rewards') seedJustResolvedRewards(content);
  seedRuneworkCheckMode(content, runeworkCheckMode);
  seedCheckOverride(content, checkOverride);
  if (systemBlocked) blockHerbalism(content);
  if (systemNoArt) stripSystemArt(content);
  if (depletedImage) seedDepletedImage(content);
  if (taskBiomes) seedTaskBiomes(content);
  if (oddDuration) seedOddDuration(content, oddDuration);
  seedComplicationMacros(content, { missingComplicationMacro, namedComplicationMacro });
  if (tagStacks) seedTagStacks(content);
  seedTimeOfDayBar(content, timeOfDayBar);
  if (noTools) stripTools(content);
  if (noAuthoredWorldComponents) stripAuthoredWorldComponents(content);
  // A real Manager refresh resolves an empty selection to the first available crafting system.
  if (clearSystem) content.systems = [];
  const actors = buildLabActors(content);
  seedIterativeRecipes(content, actors, iterativeRecipes, iterative);
  seedWorkpieceJourney(content, actors, iterative, journalCaseState);
  if (['reward-craft', 'reward-group'].includes(resultRowState)) seedRewardCraftLearned(actors);
  seedCheckPreviewState(content, actors, checkPreviewState);
  if (learnableBook) seedLearnableBook(content, actors);
  const documents = buildDocumentIndex(content, actors);
  seedDisclosureWorld(actors, documents, resultRowState);
  registerLabMacros(documents);
  const shippedLocalize = await createLocalizer();
  const localize = labLocalizer(shippedLocalize, longTravelLabels);

  const world = {
    seed,
    content,
    settings: seedSettings(content, actors, managedSystemId, experimentalFeatures, noParties),
    documents,
    actorList: actors,
    macros: scriptMacros ? [documents.get(LAB_MACRO_UUIDS.readMomentum)] : [],
    scenes: [
      {
        id: 'lab-scene',
        uuid: 'Scene.lab-map',
        name: 'The Verdant Reach',
        background: {
          src: `${ICON_BASE}/environment/wilderness/cave-entrance-dwarven-hill.webp`,
        },
        regions: noSceneRegions
          ? []
          : [
              {
                id: 'deep-gate',
                uuid: 'Scene.lab-map.Region.deep-gate',
                name: 'Deep Gate Approach',
                color: '#8b6f47',
              },
            ],
      },
    ],
    // 14:34 on the same day, for the time-of-day bar's clock line alone.
    worldTime: timeOfDayBar ? LAB_WORLD_TIME + 52_440 : LAB_WORLD_TIME,
    i18n: toI18nStub(localize),
    localize,
  };

  // BEFORE the shim, because `installFoundryShim` wraps `world.scenes` in the collection
  // `game.scenes` exposes and captures `current` / `active` off it.
  const worldHasInteractableSources = !clearSystem && !noTools;
  if (!noInteractables && !noSceneRegions && worldHasInteractableSources) {
    seedLabInteractables(world);
  }

  const fabricate = await bootLabRuntime(world, journalCaseState);
  if (gatheringNotUpgraded) {
    holdGatheringModeUpgrade(world.settings, (key) => settingsKey(FABRICATE_NAMESPACE, key));
  }
  restoreNonRegeneratingPoolAfterBoot(
    world.settings,
    (key) => settingsKey(FABRICATE_NAMESPACE, key),
    gatheringSystemMode
  );

  // Journal runs. Written after the crafting data exists, because each run resolves to a real
  // recipe - a run pointing at a recipe that is not there renders as a redacted stub and proves
  // nothing about how the journal draws a failed or time-gated run.
  const rememberedIdForVisibility =
    world.settings.get(settingsKey(FABRICATE_NAMESPACE, 'lastCraftingActor')) ??
    world.settings.get(settingsKey(FABRICATE_NAMESPACE, 'lastGatheringActor'));
  const visibilityActor = globalThis.game.actors.get(rememberedIdForVisibility) ?? actors[0];
  const allRecipes = fabricate.getRecipeManager().getRecipes({ enabled: true }) ?? [];
  const visibility = fabricate.recipeVisibilityService;
  const playerViewer = { id: 'user-lab-player', isGM: false };
  const journalRecipes = allRecipes.filter((recipe) => {
    try {
      return (
        visibility?.evaluateRecipeAccess?.({
          recipe,
          viewer: playerViewer,
          craftingActor: visibilityActor,
          componentSourceActors: [visibilityActor],
        })?.visible === true
      );
    } catch {
      return false;
    }
  });
  // Onto the actor the JOURNAL resolves, not the lab's own first actor.
  const rememberedId =
    world.settings.get(settingsKey(FABRICATE_NAMESPACE, 'lastCraftingActor')) ??
    world.settings.get(settingsKey(FABRICATE_NAMESPACE, 'lastGatheringActor'));
  const journalActor = globalThis.game.actors.get(rememberedId) ?? actors[0];
  await stockJournalPrototype(journalActor, content, journalCaseState);
  // If the viewer can see none of them, fall back to the full set: a journal of redacted rows still
  // shows how each STATUS renders, where an empty journal shows nothing at all.
  // A redacted-stage state's own recipe is the one the player cannot see, so it resolves against all.
  const runRecipes =
    journalRecipes.length > 0 && !REDACTED_STAGE_STATES.includes(journalCaseState)
      ? journalRecipes
      : allRecipes;
  if (runRecipes.length > 0) {
    const runContainers = buildLabRunStates({
      actor: journalActor,
      userId: 'user-lab-player',
      recipes: runRecipes,
      environments: content.environments,
      tasks: content.gatheringConfig.tasks,
      journalCaseState,
      systems: content.systems,
    });
    seedRecentCrafts(runContainers, {
      actor: journalActor,
      recipes: allRecipes,
      state: resultRowState,
      now: Number(fabricate.getWorldTime?.() ?? LAB_WORLD_TIME),
    });
    installLabRunStates(journalActor, runContainers);
    if (journalCaseState) {
      const controller = createLabJournalCaseController({
        actor: journalActor,
        containers: runContainers,
        state: journalCaseState,
        recipes: runRecipes,
        nowWorldTime: () => Number(fabricate.getWorldTime?.() ?? LAB_WORLD_TIME),
        onPersist: () => invalidateJournalFixtureCaches(fabricate),
      });
      fabricate.executeJournalCaseFixtureCommand = controller.execute;
      fabricate.journalCaseFixtureEvents = controller.events;
    }
    // The in-flight blind run's secret half.
    const blindRunSecret = buildLabBlindRunSecret({
      actor: journalActor,
      environments: content.environments,
      tasks: content.gatheringConfig.tasks,
    });
    // Keyed by run id, as `GatheringBlindRunStore` stores it (`SETTING_KEYS.GATHERING_BLIND_RUNS`).
    world.settings.set(settingsKey(FABRICATE_NAMESPACE, 'gatheringBlindRuns'), {
      [blindRunSecret.runId]: blindRunSecret,
    });
    // The run managers memoise each actor's container the first time they read it, and
    // `initialize()` reads it — so a container written afterwards is invisible until the cache is
    // dropped. The symptom is a journal with runs on the actor and none on screen.
    invalidateJournalFixtureCaches(fabricate);
  }

  return world;
}

/**
 * Install the Foundry shim over an assembled world, then boot the real Fabricate runtime and its
 * ready steps against it. Shared by the lab world and the demo world.
 *
 * @param {object} world The assembled world; gains `shim` and `fabricate`.
 * @param {string|null} [journalCaseState] Withholds the run ledger or seeds a retained claim.
 * @returns {Promise<object>} The initialized `game.fabricate` facade.
 */
export async function bootLabRuntime(world, journalCaseState = null) {
  const shim = installFoundryShim(world);
  world.shim = shim;
  // The authority-unavailable case starts without a ledger, which is what blocks its actions.
  if (!['authority-unavailable', 'iterative-authority'].includes(journalCaseState)) {
    const ledger = createLabRunAuthorityLedger(
      ['claim-retained', 'native-recovery-claim'].includes(journalCaseState)
    );
    const journal = globalThis.game.journal;
    const get = journal.get;
    journal.contents.push(ledger);
    journal.get = (id) => (id === ledger.id ? ledger : get(id));
  }

  // Dynamic, and only here: `src/main.js` registers hooks at module scope.
  const runtime = await import('../../../src/main.js');
  const fabricate = runtime.default;
  await fabricate.initialize();
  globalThis.game.fabricate = fabricate;
  installLabJournalTransport(globalThis.game, fabricate.journalRunCommands);

  // The rest of `Hooks.once('ready')`, called directly. `initialize()` is not the whole startup.
  await runtime.processFabricateWorldTime();
  await runtime.runRecipeItemFlagAutoStamp();
  await runtime.runComponentFlagAutoStamp();
  await runtime.runToolFlagAutoStamp();
  await runtime.runOwnedItemComponentIdentityRestamp();
  world.fabricate = fabricate;

  if (!fabricate.craftingSystemManager?.initialized) {
    throw new Error(
      'view lab: CraftingSystemManager did not initialize; the fixture world is unusable'
    );
  }
  if (!fabricate.recipeManager?.initialized) {
    throw new Error('view lab: RecipeManager did not initialize; the fixture world is unusable');
  }
  return fabricate;
}

function invalidateJournalFixtureCaches(fabricate) {
  for (const manager of [
    fabricate.craftingRunManager,
    fabricate.salvageRunManager,
    fabricate.gatheringRunManager,
  ]) {
    manager?.invalidateCache?.();
  }
}

// The in-memory document edge lets the REAL authority and craft pipeline run in local and CI
// captures. It is deliberately not evidence of server arbitration or cross-client persistence.
/**
 * @param {boolean} [retainedClaim] Seed a RETAINED execution claim — the state a refused
 *   command leaves behind when the authority cannot prove the refusal happened before any
 *   write. Only `reconcileJournalRunAuthority` clears it, which is the affordance
 *   the app offers, so the lab has to be able to reach the state to photograph it.
 */
function createLabRunAuthorityLedger(retainedClaim = false) {
  const ledger = installUpdateSemantics({
    id: 'lab-run-authority',
    flags: { fabricate: { journalRunAuthorityLedger: true } },
    pages: new Map(),
  });
  ledger.getFlag = makeGetFlag(ledger);
  if (retainedClaim) seedRetainedClaim(ledger);
  ledger.createEmbeddedDocuments = async (type, sources, options) => {
    if (type !== 'JournalEntryPage' || options?.keepId !== true) {
      throw new Error('view lab: unexpected authority claim creation');
    }
    const created = [];
    for (const source of sources) {
      if (ledger.pages.has(source._id)) continue;
      const page = { ...structuredClone(source), id: source._id };
      page.getFlag = makeGetFlag(page);
      ledger.pages.set(page.id, page);
      created.push(page);
    }
    return created;
  };
  ledger.deleteEmbeddedDocuments = async (type, ids) => {
    if (type !== 'JournalEntryPage')
      throw new Error('view lab: unexpected authority claim deletion');
    return ids.flatMap((id) => {
      const page = ledger.pages.get(id);
      return ledger.pages.delete(id) ? [page] : [];
    });
  };
  return ledger;
}

/**
 * A stuck world, in fixture form: a `pause` the lifecycle refused before it
 * wrote anything, recorded `recoveryRequired` with its refusal message, whose claim the authority
 * KEPT.
 */
function seedRetainedClaim(ledger) {
  const {
    claimId,
    requestId,
    requestKind,
    requestStatus,
    failureReason,
    failureMessage,
    claimedAt,
  } = LAB_RETAINED_CLAIM;
  ledger.flags.fabricate.journalRunAuthorityState = {
    version: 1,
    requests: {
      [requestId]: {
        kind: requestKind,
        operationId: requestId,
        status: requestStatus,
        senderId: 'user-lab-player',
        sessionId: 'lab-session',
        startedAt: claimedAt,
        settledAt: claimedAt,
        claimId,
        response: { success: false, reason: failureReason, message: failureMessage },
      },
    },
    prepareTokens: {},
    reconciliations: [],
  };
  const page = {
    id: JOURNAL_RUN_CLAIM_PAGE_ID,
    _id: JOURNAL_RUN_CLAIM_PAGE_ID,
    flags: {
      fabricate: {
        journalRunClaimId: claimId,
        journalRunRequestId: requestId,
        journalRunClaimedAt: claimedAt,
      },
    },
  };
  page.getFlag = makeGetFlag(page);
  ledger.pages.set(page.id, page);
}

// There is one browser realm in the lab.
function installLabJournalTransport(game, service) {
  let delivery = Promise.resolve();
  let reply = null;
  const listeners = new Map();
  game.socket = {
    // Retain the real ready-hook registrations and Socket.IO-style disposal. Outbound emits do not
    // echo to these local listeners.
    on(channel, listener) {
      const entries = listeners.get(channel) ?? [];
      entries.push(listener);
      listeners.set(channel, entries);
      return this;
    },
    off(channel, listener) {
      if (channel === undefined) listeners.clear();
      else if (listener === undefined) listeners.delete(channel);
      else {
        const entries = listeners.get(channel) ?? [];
        const index = entries.indexOf(listener);
        if (index !== -1) entries.splice(index, 1);
        if (entries.length === 0) listeners.delete(channel);
      }
      return this;
    },
    listeners(channel) {
      return [...(listeners.get(channel) ?? [])];
    },
    emit(channel, payload, options) {
      if (channel !== 'module.fabricate') return;
      if (payload?.kind === JOURNAL_RUN_SOCKET_KIND.REPLY) {
        reply = { payload, senderId: game.user.id, recipients: options?.recipients };
        return;
      }
      if (payload?.kind !== JOURNAL_RUN_SOCKET_KIND.REQUEST) return;
      const sender = game.user;
      delivery = delivery
        .then(async () => {
          const viewer = game.user;
          reply = null;
          game.user = game.users.activeGM;
          try {
            await service.handleSocketMessage(payload, sender.id);
          } finally {
            game.user = viewer;
          }
          if (reply && (!Array.isArray(reply.recipients) || reply.recipients.includes(viewer.id))) {
            service.acceptReply(reply.payload, reply.senderId);
          }
        })
        .catch((error) => {
          console.error('view lab: Journal command delivery failed', error);
        });
    },
  };
}
