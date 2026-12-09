/**
 * The iterative library's lab world: Ironworks, the one `iterative` system, added to
 * the lab only when a frame asks for it through `query.iterative`, so no existing frame changes.
 * Each state names how the seeded library differs from the populated one.
 */
import { ITERATIVE_LIBRARY_VERSION } from '../../../src/systems/normalize/iterativeLibrary.js';

import { component, ICON_BASE, LAB_SYSTEM_IDS, recipe, simpleSet } from './labContent.js';
import { LAB_CHECK_STATES } from './labIterativeCheck.js';
import {
  LAB_CIRCUMSTANCE_RECIPE_STATES,
  LAB_CIRCUMSTANCE_STATES,
} from './labIterativeCircumstances.js';
import { LAB_HEADER_VARIANTS } from './labIterativeHeader.js';
import { isWorkpieceState, LAB_MATERIAL_STATES } from './labIterativeMaterials.js';
import { LAB_MODIFIER_STATES, LAB_START_RULE_RECIPE_STATES } from './labIterativeModifiers.js';
import { LAB_PREVIEW_RECIPE_STATES } from './labIterativePreview.js';
import {
  LAB_REQUIREMENT_RECIPE_STATES,
  LAB_REQUIREMENT_STATES,
} from './labIterativeRequirements.js';
import {
  installGlassworks,
  installWorkpieceWorld,
  WORKPIECE_CHECK,
  WORKPIECE_LIBRARY,
} from './labIterativeRuns.js';
import {
  LAB_SESSIONS_STATES,
  isRestState,
  LAB_SUPPLY_STATES,
  nameSystemsLong,
  seedSessionCharacters,
} from './labIterativeSupply.js';
import { LAB_MACRO_UUIDS } from './labMacros.js';
import { installLabRunStates } from './labRunStates.js';
import { LAB_STATUS_STATES } from './labWorkpieceStatuses.js';

const counter = (id, label, extra = {}) => ({ id, label, limit: 'none', ...extra });
const costOf = (id, counterId, amount) => ({ id, counterId, amount, needsEnough: true });

const IRONWORKS_COUNTERS = Object.freeze([
  counter('heat', 'Heat', {
    description: 'How hot the iron is.',
    limit: 'perRecipe',
    min: 0,
    max: 10,
  }),
  counter('temper', 'Temper', { limit: 'global', min: 0, max: 5 }),
  counter('slag', 'Slag'),
]);

const baseAction = (id, label, extra) => ({
  id,
  label,
  categories: [],
  usesSession: true,
  availability: { combine: 'all', rules: [] },
  costs: [],
  check: 'none',
  effects: [],
  ...extra,
});

function ironworksActions() {
  const base = baseAction;
  const gain = (id, counterId, amount) => ({
    id,
    when: { combine: 'all' },
    target: { kind: 'counter', counterId },
    op: 'add',
    amount,
  });
  return [
    base('stoke', 'Stoke the forge', {
      icon: 'fas fa-fire',
      categories: ['Fire'],
      description: 'Feed the fire.',
      effects: [gain('warm', 'heat', '2')],
    }),
    base('strike', 'Strike', {
      icon: 'fas fa-hammer',
      categories: ['Forging'],
      check: 'roll',
      costs: [costOf('spend', 'heat', '1')],
      effects: [
        {
          ...gain('shape', 'temper', '1'),
          name: 'Shape the iron',
          when: {
            combine: 'all',
            rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 1 }],
          },
        },
      ],
    }),
    base('quench', 'Quench', { icon: 'fas fa-droplet', categories: ['Fire'], usesSession: false }),
  ];
}

/** The status Forge bonus applies while, since an adjustment no status owns applies nowhere. */
const KINDLED = Object.freeze({ id: 'kindled', label: 'Kindled', maxStacks: 1 });
const whileStatus = (statusId) => ({
  combine: 'all',
  rules: [{ source: 'status', op: 'in', statusIds: [statusId] }],
});

/** A Modifier (an Action Adjustment) over Strike's Temper gain, so Temper reads "1 other use". */
const forgeBonus = () => ({
  id: 'forgeBonus',
  name: 'Forge bonus',
  op: 'add',
  target: 'increase',
  counterId: 'temper',
  from: { kind: 'action', actionId: 'strike' },
  amount: '1',
  when: whileStatus(KINDLED.id),
});

/** A Modifier whose counter the library lacks, so Validation lists its "matches nothing" warning. */
const oreTithe = () => ({
  id: 'oreTithe',
  name: 'Ore tithe',
  op: 'subtract',
  target: 'cost',
  counterId: 'ore',
  from: { kind: 'all' },
  amount: '1',
  when: whileStatus(KINDLED.id),
});

/** Each state's library, from the populated one; later states edit it rather than restate it. */
export const LAB_ITERATIVE_STATES = Object.freeze({
  populated: (library) => library,
  // No counters, so no action can be authored either.
  empty: (library) => ({ ...library, counters: [], actions: [], actionAdjustments: [] }),
  // Two counters whose names collide once case and space are ignored, as an import can carry.
  duplicate: (library) => ({
    ...library,
    counters: [
      ...library.counters,
      counter('heatAgain', 'heat ', { description: 'Working heat.' }),
    ],
  }),
  // Temper's minimum above its maximum: persisted, and blocking in Validation.
  inverted: (library) => ({
    ...library,
    counters: library.counters.map((entry) =>
      entry.id === 'temper' ? { ...entry, min: 7, max: 5 } : entry
    ),
  }),
  // Written by a newer build, so the screens read it and refuse every write.
  newer: (library) => ({ ...library, version: ITERATIVE_LIBRARY_VERSION + 1 }),
  // A timed supply that hands out nothing, kept as authored: Validation raises its library issue.
  supplyInvalid: (library) => ({ ...library, sessionSupply: { mode: 'time', every: 0 } }),
  // Strike already holds both categories the library's actions use, so its editor reads the
  // every-category note.
  everyCategory: (library) => ({
    ...library,
    actions: library.actions.map((entry) =>
      entry.id === 'strike' ? { ...entry, categories: ['Forging', 'Fire'] } : entry
    ),
  }),
  // Counters to spend, and no action using them yet.
  noActions: (library) => ({ ...library, actions: [], actionAdjustments: [] }),
  // Nothing to fix, and no recipe to fault (see `RECIPELESS_STATES`): Validation reads ready.
  ready: (library) => library,
  // Actions costing counters the library does not hold or amounts it cannot read, and a counter
  // whose minimum is above its maximum, and a Modifier on a counter the library lacks, so Validation
  // lists the counter, action and statuses groups.
  invalid: (library) => ({
    ...LAB_ITERATIVE_STATES.inverted(library),
    actionAdjustments: [...library.actionAdjustments, oreTithe()],
    actions: [
      ...library.actions,
      baseAction('smelt', 'Smelt ore', {
        icon: 'fas fa-industry',
        check: 'roll',
        costs: [costOf('ore', 'ore', '2')],
      }),
      // A cost amount that does not parse, and an effect on a counter the library lacks.
      baseAction('refine', 'Refine ore', {
        icon: 'fas fa-filter',
        costs: [costOf('spend', 'heat', '2 +')],
        effects: [
          {
            id: 'burn',
            when: { combine: 'all' },
            target: { kind: 'counter', counterId: 'ore' },
            op: 'add',
            amount: '1',
          },
        ],
      }),
    ],
    // A status with no name, so the Statuses and adjustments group raises its warning.
    statuses: [...library.statuses, { id: 'molten', label: '', maxStacks: 1 }],
  }),
  // The routed crafting check has no roll formula (see `ROUTED_CHECKS`), so a rolling action warns.
  noCheck: (library) => ({
    ...library,
    actions: library.actions.map((action) =>
      action.id === 'stoke'
        ? {
            ...action,
            effects: action.effects.map((effect) => ({
              ...effect,
              when: { combine: 'all', success: true },
            })),
          }
        : action
    ),
  }),
  // The routed crafting check counts successes and wins under its target (see `ROUTED_CHECKS`).
  countUnder: (library) => library,
  // The workbench's library, with its own counters, actions and recipes (see labIterativeRuns.js).
  workpiece: () => structuredClone(WORKPIECE_LIBRARY),
  // The workpiece library whose actions use up materials (see labIterativeMaterials.js).
  ...Object.fromEntries(
    Object.entries(LAB_MATERIAL_STATES).map(([id, state]) => [
      id,
      () => state.library(WORKPIECE_LIBRARY),
    ])
  ),
  // The workpiece library with statuses and every-session effects (see labWorkpieceStatuses.js).
  ...Object.fromEntries(
    Object.entries(LAB_STATUS_STATES).map(([id, state]) => [id, () => state(WORKPIECE_LIBRARY)])
  ),
  // The Workpiece header's states over the workpiece library (see labIterativeHeader.js).
  ...Object.fromEntries(
    Object.entries(LAB_HEADER_VARIANTS).map(([id, state]) => [
      id,
      () => state.library(WORKPIECE_LIBRARY),
    ])
  ),
  // The player's supply and rest states over the workpiece library (see labIterativeSupply.js).
  ...Object.fromEntries(
    Object.entries(LAB_SUPPLY_STATES).map(([id, state]) => [
      id,
      () => state.library(WORKPIECE_LIBRARY),
    ])
  ),
  // The Sessions screen's policies over the workpiece library (see labIterativeSupply.js).
  ...Object.fromEntries(
    Object.entries(LAB_SESSIONS_STATES).map(([id, state]) => [id, () => state(WORKPIECE_LIBRARY)])
  ),
  // The iterative check's switch, tiers and overrides (see labIterativeCheck.js).
  ...Object.fromEntries(Object.entries(LAB_CHECK_STATES).map(([id, state]) => [id, state.library])),
  // Enough actions that the ten-row page breaks, so page two and the page size are reachable.
  paged: (library) => ({
    ...library,
    actions: [
      ...library.actions,
      ...Array.from({ length: 10 }, (_, index) =>
        baseAction(`drill${index + 1}`, `Drill ${index + 1}`, { icon: 'fas fa-gears' })
      ),
    ],
  }),
  // The Sessions screen's Circumstances card over Ironworks (see labIterativeCircumstances.js).
  ...LAB_CIRCUMSTANCE_STATES,
  // The Sessions screen's Modifiers (see labIterativeModifiers.js).
  ...LAB_MODIFIER_STATES,
  // The action editor's Character prerequisites (see labIterativeRequirements.js).
  ...LAB_REQUIREMENT_STATES,
});

/** The states whose world carries no recipe, whose own readiness the frame is not about. */
const RECIPELESS_STATES = new Set(['ready', 'supplyInvalid', ...Object.keys(LAB_SESSIONS_STATES)]);

const ROUTED_HIT = Object.freeze({
  type: 'fixed',
  rollFormula: '1d20',
  fixedOutcomes: [{ id: 'hit', name: 'Hit', success: true, start: 10 }],
});

/** The states whose routed crafting check is not the default one. */
const ROUTED_CHECKS = Object.freeze({
  workpiece: WORKPIECE_CHECK,
  noCheck: { ...ROUTED_HIT, rollFormula: '' },
  countUnder: {
    ...ROUTED_HIT,
    rollFormula: '4d10',
    evaluation: {
      product: 'count',
      direction: 'under',
      pool: { die: 10, base: '4', threshold: '3', required: 1 },
    },
  },
});

const IRONWORKS_RECIPES = [
  recipe('iw-r-blade', 'Tempered Blade', LAB_SYSTEM_IDS.IRONWORKS, 'tools/smithing/anvil.webp', {
    categories: ['Forging'],
    iterative: {
      counters: [{ counterId: 'heat', start: 0 }],
      step: {
        actions: { mode: 'only', actionIds: ['strike'] },
        success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 8 }],
      },
    },
  }),
];

/** Adds Ironworks to `content` for the named state; any other state leaves `content` untouched. */
export function seedIterativeState(content, stateId) {
  if (!Object.hasOwn(LAB_ITERATIVE_STATES, stateId)) return;
  const library = LAB_ITERATIVE_STATES[stateId]({
    version: ITERATIVE_LIBRARY_VERSION,
    counters: structuredClone(IRONWORKS_COUNTERS),
    actions: ironworksActions(),
    statuses: [{ ...KINDLED }],
    actionAdjustments: [forgeBonus()],
  });
  content.systems.push({
    id: LAB_SYSTEM_IDS.IRONWORKS,
    name: 'Ironworks',
    description: 'Forge work in sessions: stoke the fire, strike the iron, quench the blade.',
    img: `${ICON_BASE}/tools/smithing/anvil.webp`,
    enabled: true,
    visibilityMode: 'global',
    resolutionMode: 'iterative',
    // The one routed check every rolling action reads, so a rolling action is ready as authored.
    craftingCheck: {
      enabled: true,
      consumption: { consumeIngredientsOnFail: false, breakToolsOnFail: false },
      failureResultPolicy: 'perRecord',
      routed: structuredClone(
        ROUTED_CHECKS[stateId] ??
          LAB_CHECK_STATES[stateId]?.routed ??
          (isWorkpieceState(stateId) ? WORKPIECE_CHECK : ROUTED_HIT)
      ),
    },
    features: { recipeCategories: true, itemTags: true, gathering: false },
    essenceDefinitions: [],
    categories: ['Forging'],
    itemTags: [],
    components: [],
    componentCategories: [],
    recipeItemDefinitions: [],
    tools: [],
    gatheringRealmSettings: { enabled: false },
    iterative: library,
  });
  if (isWorkpieceState(stateId)) {
    installWorkpieceWorld(content, content.systems.at(-1), { rest: isRestState(stateId) });
    LAB_MATERIAL_STATES[stateId]?.system?.(content.systems.at(-1), content);
    LAB_HEADER_VARIANTS[stateId]?.system?.(content.systems.at(-1));
    if (LAB_SUPPLY_STATES[stateId]?.second) installGlassworks(content, content.systems.at(-1));
    if (LAB_SUPPLY_STATES[stateId]?.longNames) nameSystemsLong(content);
  } else if (!RECIPELESS_STATES.has(stateId)) {
    content.recipes.push(...structuredClone(IRONWORKS_RECIPES));
    LAB_CHECK_STATES[stateId]?.recipes?.(content);
  }
}

const heatAtLeast = (value) => ({ source: 'counter', counterId: 'heat', op: '>=', value });
const onlyActions = (...actionIds) => ({ mode: 'only', actionIds });
const successLine = { end: 'success' };
const barOf = (quantity) => ({ componentId: 'iw-iron-bar', quantity });
const bladeOf = () => ({ componentId: 'iw-steel-blade', quantity: 1 });
const IRONWORKS_ICON = 'commodities/metal/ingot-worn-iron.webp';

/** The authoring recipes; the oracle table in `iterative-recipe-issues.test.js` pins what each raises. */
function authoringRecipes() {
  const forge = (id, name, config) =>
    recipe(id, name, LAB_SYSTEM_IDS.IRONWORKS, IRONWORKS_ICON, {
      categories: ['Forging'],
      ...config,
    });
  const bladeGroup = (extra = {}) => ({ id: 'rg', results: [bladeOf()], ...extra });
  return [
    forge('iw-r-blade', 'Tempered Blade', {
      ingredientSets: [simpleSet('s1', { 'iw-iron-bar': 2 })],
      resultGroups: [bladeGroup({ producedWhen: [successLine] })],
      iterative: {
        counters: [{ counterId: 'heat', start: 0 }],
        step: { actions: onlyActions('strike'), success: [heatAtLeast(8)] },
      },
    }),
    forge('iw-r-ingot', 'Rough Ingot', {
      ingredientSets: [simpleSet('s1', { 'iw-iron-bar': 3 })],
      resultGroups: [{ id: 'rg', results: [barOf(1)] }],
    }),
    forge('iw-r-nail', 'Bent Nail', {
      ingredientSets: [simpleSet('s1', { 'iw-iron-bar': 1 })],
      resultGroups: [bladeGroup({ producedWhen: [successLine] })],
      iterative: {
        counters: [
          { counterId: 'heat', start: 0 },
          { counterId: 'rust', start: 0 },
        ],
        step: { actions: onlyActions('anneal'), success: [heatAtLeast(6)] },
      },
    }),
    forge('iw-r-hinge', 'Heavy Hinge', {
      resultGroups: [{ id: 'rg', results: [barOf(2)] }],
      iterative: {
        counters: [
          { counterId: 'heat', start: 0 },
          { counterId: 'temper', start: 0 },
          { counterId: 'slag', start: 0, startFormula: '2 + 1d4' },
        ],
        step: {
          actions: onlyActions('stoke', 'strike'),
          lockedCounterIds: ['temper'],
          success: [heatAtLeast(7)],
        },
      },
    }),
    forge('iw-r-rivet', 'Cracked Rivet', {
      ingredientSets: [simpleSet('s1', { 'iw-iron-bar': 1 })],
      resultGroups: [bladeGroup({ producedWhen: [successLine] })],
      iterative: {
        counters: [
          { counterId: 'heat', start: 3, min: 8, max: 4 },
          { counterId: 'temper', start: 9 },
          { counterId: 'slag', start: null },
        ],
        step: { actions: onlyActions('stoke'), success: [heatAtLeast(8)] },
      },
    }),
    forge('iw-r-sword', 'Etched Sword', {
      iterative: {
        counters: [
          { counterId: 'heat', start: 0 },
          { counterId: 'temper', start: 0 },
          { counterId: 'slag', start: 0, visible: false },
        ],
      },
      steps: [
        {
          id: 'iw-sword-heat',
          name: 'Heat the blank',
          ingredientSets: [simpleSet('s1', { 'iw-iron-bar': 2 })],
          resultGroups: [
            { id: 'g1', results: [barOf(1)], producedWhen: [successLine] },
            { id: 'g1-fail', role: 'failure', results: [barOf(1)], producedWhen: [successLine] },
          ],
          iterative: {
            actions: { mode: 'all', actionIds: [] },
            hiddenCounterIds: ['slag'],
            lockedCounterIds: ['temper'],
            success: [heatAtLeast(6)],
            failure: [{ source: 'counter', counterId: 'slag', op: '>=', value: 5 }],
          },
        },
        {
          id: 'iw-sword-etch',
          name: 'Etch the fuller',
          ingredientSets: [simpleSet('s1', { 'iw-iron-bar': 1 })],
          resultGroups: [{ id: 'g2', results: [bladeOf()], producedWhen: [successLine] }],
          iterative: { actions: { mode: 'all', actionIds: [] }, success: [], failure: [] },
        },
      ],
    }),
  ];
}

/** Chain Link: step 1 produces nothing, step 2 the link; the stale recipe-level group is never read. */
function chainLink() {
  const step = (id, name, resultGroups, heat) => ({
    id,
    name,
    ingredientSets: [simpleSet(`${id}-s1`, { 'iw-iron-bar': 1 })],
    resultGroups,
    iterative: { actions: onlyActions('stoke'), success: [heatAtLeast(heat)] },
  });
  const link = { id: 'g-link', results: [barOf(1)], producedWhen: [successLine] };
  return recipe('iw-r-chain', 'Chain Link', LAB_SYSTEM_IDS.IRONWORKS, IRONWORKS_ICON, {
    categories: ['Forging'],
    resultGroups: [{ id: 'rg-stale', results: [barOf(9)], producedWhen: [successLine] }],
    iterative: { counters: [{ counterId: 'heat', start: 0 }] },
    steps: [
      step('iw-chain-heat', 'Heat the rod', [], 4),
      step('iw-chain-close', 'Close the link', [link], 6),
    ],
  });
}

const ironworksComponents = () => [
  component('iw-iron-bar', 'Iron Bar', IRONWORKS_ICON, { categories: ['Stock'] }),
  component('iw-steel-blade', 'Steel Blade', 'weapons/swords/sword-guard-worn.webp', {
    categories: ['Stock'],
  }),
];

const ironworksOf = (content) =>
  content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.IRONWORKS);

/** Replaces the system's recipes by id, so the seeded Blade becomes its authoring twin with no duplicate. */
function authoring(content) {
  const system = ironworksOf(content);
  if (!system) return null;
  const components = ironworksComponents();
  system.components = components;
  system.componentCategories = ['Stock'];
  system.features = { ...system.features, multiStepRecipes: true };
  content.components.push(...structuredClone(components));
  const recipes = authoringRecipes();
  const ids = new Set(recipes.map((entry) => entry.id));
  content.recipes = [...content.recipes.filter((entry) => !ids.has(entry.id)), ...recipes];
  return system;
}

/**
 * `authoring` with result macros, Property macros `on` or off. Etched Sword's `g1` bar
 * links a script macro, `g1-fail`'s an unregistered one, `g2`'s blade none, and a currency-only `g3`
 * joins its first step; Tempered Blade gains a choice group whose first member links the macro.
 */
function resultMacros(content, on) {
  const system = authoring(content);
  if (!system) return;
  system.features = { ...system.features, propertyMacros: on };
  const quality = LAB_MACRO_UUIDS.qualityFromCounters;
  const linked = (id, extra, propertyMacroUuid) => ({ id, ...extra, propertyMacroUuid });
  const byId = (id) => content.recipes.find((entry) => entry.id === id);
  const [heat, etch] = byId('iw-r-sword').steps;
  heat.resultGroups[0].results = [linked('iw-sword-g1-bar', barOf(1), quality)];
  heat.resultGroups[1].results = [linked('iw-sword-g1-fail-bar', barOf(1), 'Macro.lab-retired')];
  heat.resultGroups.push({
    id: 'g3',
    name: 'Bounty',
    results: [{ id: 'iw-sword-g3-gold', kind: 'currency', unit: 'gp', quantity: 5 }],
    producedWhen: [successLine],
  });
  etch.resultGroups[0].results = [{ id: 'iw-sword-g2-blade', ...bladeOf() }];
  byId('iw-r-blade').resultGroups[0].results = [
    {
      id: 'iw-blade-pick',
      alternatives: [
        linked('iw-blade-pick-bar', barOf(1), quality),
        { id: 'iw-blade-pick-blank', ...bladeOf() },
      ],
    },
  ];
}

/** Two Blade workpieces in progress, kept on the last lab actor so the Journal's own actor is untouched. */
function installMidRunWorkpieces(content, actors) {
  const actor = actors.at(-1);
  if (!actor) return;
  const system = ironworksOf(content);
  const blade = content.recipes.find((entry) => entry.id === 'iw-r-blade');
  const strike = system.iterative.actions.find((entry) => entry.id === 'strike');
  const run = (id) => ({
    id,
    actorUuid: actor.uuid,
    userId: 'user-lab-player',
    craftingSystemId: system.id,
    recipeId: blade.id,
    // A current run, as an iterative start writes it; startup prunes a legacy instantaneous one.
    lifecycleVersion: 1,
    status: 'inProgress',
    startedAt: 1_209_600 - 7200,
    updatedAt: 1_209_600 - 3600,
    currentStepIndex: 0,
    steps: [{ index: 0, status: 'inProgress', consumedIngredients: [], usedTools: [] }],
    componentSourceActorUuids: [actor.uuid],
    termsSnapshot: {
      recipe: structuredClone(blade),
      craftingCheck: structuredClone(system.craftingCheck),
      iterative: {
        version: ITERATIVE_LIBRARY_VERSION,
        counters: structuredClone(system.iterative.counters),
        actions: structuredClone([strike]),
      },
    },
  });
  const active = Object.fromEntries(['iw-run-1', 'iw-run-2'].map((id) => [id, run(id)]));
  installLabRunStates(actor, { craftingRuns: { active, history: [] } });
}

/** Each recipe state edits the seeded Ironworks; `authoring` is the base the others build on. */
export const LAB_ITERATIVE_RECIPE_STATES = Object.freeze({
  authoring: (content) => {
    authoring(content);
  },
  multiStepOff: (content) => {
    const system = authoring(content);
    if (system) system.features = { ...system.features, multiStepRecipes: false };
  },
  midRun: (content, actors) => {
    if (authoring(content)) installMidRunWorkpieces(content, actors);
  },
  // Chain Link, whose first step has no result set, and Bent Nail off, so its switch refuses.
  chain: (content) => {
    if (!authoring(content)) return;
    content.recipes.push(chainLink());
    content.recipes.find((entry) => entry.id === 'iw-r-nail').enabled = false;
  },
  resultMacros: (content) => resultMacros(content, true),
  resultMacrosOff: (content) => resultMacros(content, false),
  // No counters in the library, so a recipe has none to add.
  noLibrary: (content) => {
    const system = authoring(content);
    if (system) system.iterative = { ...system.iterative, counters: [], actions: [] };
  },
  // The recipe editor Preview's recipes, over the `workpiece` Ironworks.
  ...LAB_PREVIEW_RECIPE_STATES,
  // The step card's Circumstances, over the authored Ironworks (see labIterativeCircumstances.js).
  ...Object.fromEntries(
    Object.entries(LAB_CIRCUMSTANCE_RECIPE_STATES).map(([id, state]) => [
      id,
      (content) => {
        const system = authoring(content);
        if (system) state(content, system);
      },
    ])
  ),
  // The Requirements tab, over the authored Ironworks (see labIterativeRequirements.js).
  ...Object.fromEntries(
    Object.entries(LAB_REQUIREMENT_RECIPE_STATES).map(([id, state]) => [
      id,
      (content) => {
        if (authoring(content)) state(content);
      },
    ])
  ),
  // An ingredient's own Starting counters, over the authored Ironworks (see
  // labIterativeModifiers.js).
  ...Object.fromEntries(
    Object.entries(LAB_START_RULE_RECIPE_STATES).map(([id, state]) => [
      id,
      (content) => {
        if (authoring(content)) state(content);
      },
    ])
  ),
});

/**
 * Authors the Ironworks recipes for the named state; any other state, or no Ironworks, changes
 * nothing. The `iterative` state's own characters are seeded here too, before the world indexes them.
 */
export function seedIterativeRecipes(content, actors, state, iterative = null) {
  seedSessionCharacters(content, actors, iterative);
  if (!Object.hasOwn(LAB_ITERATIVE_RECIPE_STATES, state)) return;
  LAB_ITERATIVE_RECIPE_STATES[state](content, actors);
}
