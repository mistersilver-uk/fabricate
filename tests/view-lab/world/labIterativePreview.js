/**
 * The recipe editor Preview's lab world (issue 3013): C7's `workpiece` Ironworks with a `grind`
 * action, four recipes each reaching one Preview state, and Longsword's final step awarding a
 * choice and a currency reward. Seeded only for a frame that names `iterativeRecipes: 'preview'`
 * (or a state built over it) beside `iterative: 'workpiece'`.
 */
import { LAB_SYSTEM_IDS, recipe, simpleSet } from './labContent.js';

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

/** Longsword's heat starts from a formula, and its fine edge also awards a choice and a purse. */
function editLongsword(longsword) {
  for (const entry of longsword.iterative.counters) {
    if (entry.counterId === 'heat') entry.startFormula = '50 + 1d10';
  }
  const fine = longsword.steps.at(-1).resultGroups.find((entry) => entry.id === 'iw-edge-fine');
  fine.results.push(
    {
      chooser: 'playerChooses',
      awardStrategy: 'anyOne',
      alternatives: [one('iw-blade-blank'), one('iw-iron-bar', 2)],
    },
    { kind: 'currency', unit: 'gp', quantity: 15 }
  );
}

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
  editLongsword(longsword);
  content.recipes.push(...structuredClone(PREVIEW_RECIPES));
  return system;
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
});
