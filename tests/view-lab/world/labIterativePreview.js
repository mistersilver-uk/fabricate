/**
 * The recipe editor Preview's lab world: the `workpiece` Ironworks with `grind` and
 * `warp` actions, four recipes for the Preview's start states, and Longsword's final step awarding
 * a choice and a currency reward. Seeded only for a frame naming a `preview` recipe state beside
 * `iterative: 'workpiece'`.
 */
import { LAB_SYSTEM_IDS, recipe, simpleSet } from './labContent.js';
import { LAB_CIRCUMSTANCE_STATES } from './labIterativeCircumstances.js';
import { LAB_PREREQUISITE_IDS } from './labIterativeRequirements.js';
import { LAB_MACRO_UUIDS } from './labMacros.js';
import { describedStatusLibrary } from './labWorkpieceStatuses.js';

const INGOT = 'commodities/metal/ingot-worn-iron.webp';
const counterRule = (counterId, op, value) => ({ source: 'counter', counterId, op, value });
const shapeBy = (id, amount, when = { combine: 'all' }) => ({
  id,
  when,
  target: { kind: 'counter', counterId: 'shape' },
  op: 'add',
  amount,
});
const action = (id, label, icon, extra) => ({
  id,
  label,
  icon,
  categories: [],
  usesSession: true,
  availability: { combine: 'all', rules: [] },
  costs: [],
  check: 'none',
  effects: [],
  ...extra,
});

const PREVIEW_ACTIONS = Object.freeze([
  action('grind', 'Grind', 'fas fa-gear', {
    description: 'Take the edge down on the wheel.',
    effects: [shapeBy('shape', '1d4')],
  }),
  // A no-check action whose effect amount cannot be read, so every press refuses.
  action('warp', 'Warp the blank', 'fas fa-wave-square', {
    description: 'Bend the blank against the horn.',
    effects: [shapeBy('bend', '1 / 0')],
  }),
]);

const instance = (counterId, start, extra = {}) => ({ counterId, start, visible: true, ...extra });
const step = (actions, success, extra = {}) => ({
  actions,
  hiddenCounterIds: [],
  lockedCounterIds: [],
  success,
  failure: [counterRule('integrity', '<=', 0)],
  ...extra,
});
const only = (...actionIds) => ({ mode: 'only', actionIds });
const group = (id, name, results, end, extra = {}) => ({
  id,
  name,
  results,
  producedWhen: [{ end, rules: [] }],
  ...extra,
});
const one = (componentId, quantity = 1) => ({ componentId, quantity });
const forge = (id, name, config) =>
  recipe(id, name, LAB_SYSTEM_IDS.IRONWORKS, INGOT, {
    categories: ['Forging'],
    ingredientSets: [simpleSet('s1', { 'iw-iron-bar': 1 })],
    ...config,
  });

const PREVIEW_RECIPES = Object.freeze([
  forge('iw-r-dagger', 'Hone a Dagger', {
    resultGroups: [
      group('iw-dagger-fine', 'Dagger', [one('iw-blade-blank')], 'success'),
      group('iw-dagger-slag', 'Slag', [one('iw-slag')], 'failure', { role: 'failure' }),
    ],
    iterative: {
      counters: [
        instance('shape', 0, { startFormula: '5 + 1d6' }),
        instance('integrity', 6),
        instance('heat', 60),
      ],
      step: step(only('hammer', 'grind', 'warp'), [counterRule('shape', '>=', 20)]),
    },
  }),
  forge('iw-r-tongs', 'Unfinished Tongs', {
    resultGroups: [group('iw-tongs', 'Tongs', [one('iw-iron-bar')], 'success')],
    iterative: {
      counters: [instance('shape', 0)],
      step: step(only('grind'), [], { failure: [] }),
    },
  }),
  forge('iw-r-hook', 'Bent Hook', {
    resultGroups: [group('iw-hook', 'Hook', [one('iw-iron-bar')], 'success')],
    iterative: {
      counters: [instance('shape', 0), instance('integrity', 4)],
      step: step(only(), [counterRule('shape', '>=', 4)]),
    },
  }),
  forge('iw-r-rivet', 'Loose Rivet', {
    resultGroups: [group('iw-rivet', 'Rivet', [one('iw-iron-bar')], 'success')],
    iterative: {
      counters: [instance('shape', 0, { startFormula: '@abilities.str.mod' })],
      step: step(only('grind'), [counterRule('shape', '>=', 6)], { failure: [] }),
    },
  }),
]);

/**
 * Longsword's heat starts from a formula under Planish's cost, and its fine edge also awards a
 * choice and a purse. Two Hammer successes end each step, and four leave the edge fine, so every
 * press script ends within 8 presses.
 */
function editLongsword(longsword) {
  for (const entry of longsword.iterative.counters) {
    if (entry.counterId === 'heat') entry.startFormula = '30 + 1d10';
  }
  const [rough, edge] = longsword.steps;
  rough.iterative.success = [counterRule('shape', '>=', 20)];
  edge.iterative.success = [counterRule('shape', '>=', 40)];
  const fine = edge.resultGroups.find((entry) => entry.id === 'iw-edge-fine');
  fine.producedWhen = [{ end: 'success', rules: [counterRule('integrity', '>=', 4)] }];
  fine.results.push(
    {
      chooser: 'playerChooses',
      awardStrategy: 'anyOne',
      alternatives: [one('iw-blade-blank'), one('iw-iron-bar', 2)],
    },
    { kind: 'currency', unit: 'gp', quantity: 15 }
  );
}

const tier = (id, name, dc, success) => ({ id, name, success, breakTools: false, dc });
/**
 * A d20 against DC 12, so a rolled check states its target and margin: 7 or less a Failure, 12 a
 * Success and 18 a Great Success.
 */
const PREVIEW_CHECK = Object.freeze({
  type: 'relative',
  rollFormula: '1d20',
  dc: 12,
  thresholdMode: 'meet',
  relativeOutcomes: [
    tier('greatSuccess', 'Great Success', 6, true),
    tier('success', 'Success', 0, true),
    tier('failure', 'Failure', -5, false),
  ],
});

/** Adds the Preview's action, recipes and edits to a seeded `workpiece` Ironworks; else nothing. */
export function seedPreviewRecipes(content) {
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.IRONWORKS);
  const longsword = content.recipes.find((entry) => entry.id === 'iw-r-longsword');
  if (!system || !longsword) return null;
  system.iterative = {
    ...system.iterative,
    actions: [...system.iterative.actions, ...structuredClone(PREVIEW_ACTIONS)],
  };
  system.requirements = { ...system.requirements, currency: { enabled: true } };
  system.craftingCheck = { ...system.craftingCheck, routed: structuredClone(PREVIEW_CHECK) };
  editLongsword(longsword);
  content.recipes.push(...structuredClone(PREVIEW_RECIPES));
  return system;
}

const LONG_ACTION_NAME = 'Draw the tang out long and true across the horn of the anvil';
const LONG_CHARACTER_NAME = 'Brenna Karrunsdottir of the Ninefold Anvil, Smith of Ashfall';
/** Longer than an 880 frame's goal column, so the goal chip has to ellipsize. */
const LONG_COUNTER_NAME =
  'Shape of the blade as the smith reads it along the whole edge, from the ricasso to the very point';

/** Five routed tiers on the d20, so Choose mode's chooser lists five tiers. */
const FIVE_TIERS = Object.freeze([
  tier('masterwork', 'Masterwork', 8, true),
  tier('greatSuccess', 'Great Success', 4, true),
  tier('success', 'Success', 0, true),
  tier('failure', 'Failure', -4, false),
  tier('botch', 'Botch', -8, false),
]);

/** Longsword's first step rests a day as "Tempering" once its goal is met. */
const TEMPERING = Object.freeze({
  time: { days: 1 },
  label: 'Tempering',
  description: 'Quenched, then left to temper.',
});

/** A uuid no lab Macro answers, so its link reads missing. */
const RETIRED_MACRO = 'Macro.lab-retired';

/**
 * The feature on and Longsword's fine edge linking `uuid` on its component result and
 * its choice member, `blank` in the Preview's end items.
 */
function linkEdgeMacro(content, uuid, { on = true, member = uuid } = {}) {
  const system = seedPreviewRecipes(content);
  if (!system) return;
  system.features = { ...system.features, propertyMacros: on };
  const longsword = content.recipes.find((entry) => entry.id === 'iw-r-longsword');
  const fine = longsword.steps[1].resultGroups.find((entry) => entry.id === 'iw-edge-fine');
  const choice = fine.results.find((entry) => Array.isArray(entry.alternatives));
  fine.results[0].propertyMacroUuid = uuid;
  choice.alternatives.find((entry) => entry.componentId === 'iw-blade-blank').propertyMacroUuid =
    member;
}

/** The world prerequisites `labIterativeRequirements.js` seeds: Steady hand and Guild crafter. */
const LONGSWORD_REQUIRES = Object.freeze([
  LAB_PREREQUISITE_IDS.steadyHand,
  LAB_PREREQUISITE_IDS.guildCrafter,
]);

/** A Starting Counter Rule: each Iron bar consumed adds 2 heat. */
const BAR_HEAT = Object.freeze({
  componentId: 'iw-iron-bar',
  rules: [{ id: 'barHeat', counterId: 'heat', op: 'add', amount: '2', per: 'unit' }],
});

/** A Modifier adding 1 to Stoke's heat gain. */
const BELLOWS = Object.freeze({
  id: 'bellows',
  name: 'Bellows',
  op: 'add',
  target: 'increase',
  counterId: 'heat',
  from: { kind: 'action', actionId: 'stoke' },
  amount: '1',
  when: { combine: 'all', rules: [{ source: 'status', op: 'in', statusIds: ['kindled'] }] },
});

/** Stoke also leaves the forge Kindled, so the next Stoke takes Bellows. */
const KINDLES = Object.freeze({
  id: 'kindle',
  when: { combine: 'all' },
  target: { kind: 'status', statusId: 'kindled' },
  op: 'apply',
  amount: '1',
});

/** The status Longsword's step 2 fails on, and the one step 1's Sear applies. */
const MOLTEN = Object.freeze({ id: 'molten', label: 'Molten', maxStacks: 1 });
const MOLTEN_RULE = Object.freeze({ source: 'status', op: 'in', statusIds: ['molten'] });
const SEAR = action('sear', 'Sear the edge', 'fas fa-fire', {
  description: 'Sear the bar bright; it keeps its glow into the next step.',
  effects: [
    shapeBy('sear', '20'),
    {
      id: 'glow',
      when: { combine: 'all' },
      target: { kind: 'status', statusId: 'molten' },
      op: 'apply',
      amount: '1',
    },
  ],
});

/**
 * Sear ends step 1 in success and leaves Molten at 1 session; step 2 fails on Molten,
 * then on heat, and its Grind neither applies nor removes it, so the status runs out in the very
 * session that ends the step and the end still names Molten.
 */
function moltenEnd(content) {
  const system = seedPreviewRecipes(content);
  if (!system) return;
  const longsword = content.recipes.find((entry) => entry.id === 'iw-r-longsword');
  system.iterative = {
    ...system.iterative,
    actions: [...system.iterative.actions, structuredClone(SEAR)],
    statuses: [...(system.iterative.statuses ?? []), { ...MOLTEN }],
  };
  const [rough, edge] = longsword.steps;
  rough.iterative.actions = only('sear');
  edge.iterative.actions = only('grind');
  edge.iterative.failure = [{ ...MOLTEN_RULE }, counterRule('heat', '>=', 1)];
}

/** The Preview's recipe states, each over `seedPreviewRecipes`. */
export const LAB_PREVIEW_RECIPE_STATES = Object.freeze({
  preview: (content) => {
    seedPreviewRecipes(content);
  },
  // The routed crafting check has no roll formula, so no check is usable.
  previewNoCheck: (content) => {
    const system = seedPreviewRecipes(content);
    if (!system) return;
    system.craftingCheck = {
      ...system.craftingCheck,
      routed: { ...system.craftingCheck.routed, rollFormula: '' },
    };
  },
  // Every action is gone, so an "all actions" step runs with none allowed.
  previewNoActions: (content) => {
    const system = seedPreviewRecipes(content);
    if (system) system.iterative = { ...system.iterative, actions: [] };
  },
  previewManyTiers: (content) => {
    const system = seedPreviewRecipes(content);
    if (!system) return;
    const routed = {
      ...system.craftingCheck.routed,
      relativeOutcomes: structuredClone(FIVE_TIERS),
    };
    system.craftingCheck = { ...system.craftingCheck, routed };
  },
  // The statuses and every-session effects of the player's `statuses` library.
  previewStatuses: (content) => {
    const system = seedPreviewRecipes(content);
    if (system) system.iterative = describedStatusLibrary(system.iterative);
  },
  // Normal, Good (+2) and Poor (−2), starting Normal (see labIterativeCircumstances.js).
  previewCircumstances: (content) => {
    const system = seedPreviewRecipes(content);
    if (system) system.iterative = LAB_CIRCUMSTANCE_STATES.circumstancesOn(system.iterative);
  },
  previewMacro: (content) => linkEdgeMacro(content, LAB_MACRO_UUIDS.qualityFromCounters),
  previewMacroOff: (content) =>
    linkEdgeMacro(content, LAB_MACRO_UUIDS.qualityFromCounters, { on: false }),
  // Two macros at once: a long unbroken name on the component, a retired one on the choice member.
  previewMacroMany: (content) =>
    linkEdgeMacro(content, LAB_MACRO_UUIDS.previewQualityLong, { member: RETIRED_MACRO }),
  previewMacroMissing: (content) => linkEdgeMacro(content, RETIRED_MACRO),
  previewRest: (content) => {
    if (!seedPreviewRecipes(content)) return;
    const longsword = content.recipes.find((entry) => entry.id === 'iw-r-longsword');
    longsword.steps[0].iterative.rest = structuredClone(TEMPERING);
  },
  // A 60-character action label, and the first player character renamed to 60 characters.
  previewLongNames: (content, actors = []) => {
    const system = seedPreviewRecipes(content);
    if (!system) return;
    const long = action('longName', LONG_ACTION_NAME, 'fas fa-ruler', { effects: [] });
    system.iterative.actions.push(long);
    const character = actors.find((entry) => (entry.type ?? 'character') === 'character');
    if (character) character.name = LONG_CHARACTER_NAME;
  },
  // The goal's counter renamed past the goal column's width, so its goal chip ellipsizes.
  previewLongGoal: (content) => {
    const system = seedPreviewRecipes(content);
    if (!system) return;
    const counters = system.iterative.counters.map((entry) =>
      entry.id === 'shape' ? { ...entry, label: LONG_COUNTER_NAME } : entry
    );
    system.iterative = { ...system.iterative, counters };
  },
  // Longsword requires both world prerequisites, which Idrin's guild rank fails; the
  // `previewRequirements` prefix seeds them (`labIterativeRequirements.js`).
  previewRequirements: (content) => {
    if (!seedPreviewRecipes(content)) return;
    const longsword = content.recipes.find((entry) => entry.id === 'iw-r-longsword');
    longsword.iterative = { ...longsword.iterative, prerequisiteIds: [...LONGSWORD_REQUIRES] };
  },
  // Stoke requires Guild crafter, which Idrin fails, so his card names it; the
  // `previewRequirements` prefix seeds the world library.
  previewRequirementsCard: (content) => {
    const system = seedPreviewRecipes(content);
    if (!system) return;
    const actions = system.iterative.actions.map((entry) =>
      entry.id === 'stoke'
        ? { ...entry, prerequisiteIds: [LAB_PREREQUISITE_IDS.guildCrafter] }
        : entry
    );
    system.iterative = { ...system.iterative, actions };
  },
  // Each Iron bar a step start consumes adds 2 heat, so Start names the contribution.
  previewStartRules: (content) => {
    const system = seedPreviewRecipes(content);
    if (system) system.iterative = { ...system.iterative, componentRules: [BAR_HEAT] };
  },
  // Step 2 ends in failure naming Molten, which runs out in that same session.
  previewMoltenEnd: moltenEnd,
  // Bellows adds 1 to Stoke's heat gain while Kindled is active, which the first Stoke leaves.
  previewModifier: (content) => {
    const system = seedPreviewRecipes(content);
    if (!system) return;
    const actionAdjustments = [...(system.iterative.actionAdjustments ?? []), { ...BELLOWS }];
    const actions = system.iterative.actions.map((entry) =>
      entry.id === 'stoke'
        ? { ...entry, effects: [...entry.effects, structuredClone(KINDLES)] }
        : entry
    );
    const statuses = (system.iterative.statuses ?? []).filter((entry) => entry.id !== 'kindled');
    statuses.push({ id: 'kindled', label: 'Kindled', maxStacks: 1 });
    system.iterative = { ...system.iterative, actions, actionAdjustments, statuses };
  },
});
