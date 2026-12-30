/**
 * The tutorial videos' world, booted through the real Fabricate runtime. Each state is one a scene
 * opens on. Every image is a Foundry core icon; nothing here feeds a View Lab case or the hero GIF.
 */
import { settingsKey } from '../foundry/installFoundryShim.js';
import { createLocalizer, toI18nStub } from '../labI18n.js';
import { buildCastActors, buildDocumentIndex } from '../world/labActors.js';
import { component, ICON_BASE, recipe, simpleSet } from '../world/labContent.js';
import { bootLabRuntime, LAB_WORLD_TIME } from '../world/labWorld.js';

export const TUTORIAL_SYSTEM_ID = 'tutorial-herbalism';
export const TUTORIAL_RECIPE_ID = 'tutorial-r-healing';
/** The world Items the GM drags in, which are also the components of the finished system. */
export const TUTORIAL_ITEMS = Object.freeze({ HERB: 'tut-moonpetal', POTION: 'tut-healing' });

/** `crafted` holds the finished system the player crafts from; `fresh` has no system at all. */
export const TUTORIAL_STATES = Object.freeze(['crafted', 'fresh']);

const COMPONENTS = [
  component(TUTORIAL_ITEMS.HERB, 'Moonpetal Herb', 'commodities/flowers/cornflower-blue.webp', {
    description: 'A night-blooming flower that closes wounds as readily as its own petals.',
  }),
  component(
    TUTORIAL_ITEMS.POTION,
    'Healing Potion',
    'consumables/potions/potion-bottle-corked-labeled-red.webp',
    { description: 'Warm going down, and warmer where it hurts.' }
  ),
];

const RECIPES = [
  recipe(
    TUTORIAL_RECIPE_ID,
    'Brew Healing Potion',
    TUTORIAL_SYSTEM_ID,
    'consumables/potions/potion-bottle-corked-labeled-red.webp',
    {
      description: 'Steep two moonpetals until the water turns red.',
      ingredientSets: [simpleSet('s1', { [TUTORIAL_ITEMS.HERB]: 2 })],
      resultGroups: [
        {
          id: 'rg',
          name: 'Potion',
          results: [{ componentId: TUTORIAL_ITEMS.POTION, quantity: 1 }],
        },
      ],
    }
  ),
];

const SYSTEM = {
  id: TUTORIAL_SYSTEM_ID,
  name: 'Herbalism',
  description: 'Remedies brewed from what grows by the roadside.',
  img: `${ICON_BASE}/consumables/plants/fern-leaf-bundle-green.webp`,
  enabled: true,
  visibilityMode: 'global',
  resolutionMode: 'simple',
  salvageResolutionMode: 'simple',
  features: {
    essences: false,
    recipeCategories: false,
    itemTags: false,
    gathering: false,
    salvage: false,
  },
  essenceDefinitions: [],
  categories: [],
  itemTags: [],
  components: COMPONENTS,
  componentCategories: [],
  recipeItemDefinitions: [],
  tools: [],
  gatheringRealmSettings: { enabled: false },
};

const CAST = Object.freeze({
  definitions: [
    {
      id: 'tutorial-actor-wren',
      name: 'Wren Hollowell',
      img: `${ICON_BASE}/environment/people/cleric-orange.webp`,
    },
  ],
  inventories: { 'tutorial-actor-wren': { [TUTORIAL_ITEMS.HERB]: 5 } },
});

/** The persisted content of one state, shaped as `buildLabContent()` returns the lab's. */
export function buildTutorialContent(state) {
  if (!TUTORIAL_STATES.includes(state)) throw new Error(`no tutorial state "${state}"`);
  const authored = state === 'crafted';
  return {
    systems: authored ? [structuredClone(SYSTEM)] : [],
    recipes: authored ? structuredClone(RECIPES) : [],
    environments: [],
    gatheringConfig: { tasks: [], events: [], systems: {} },
    // Always present, so the world Items exist to drag in before any system does.
    components: COMPONENTS,
    tools: [],
    recipeItems: [],
  };
}

/** The tutorial cast, holding stacks of the state's own content. */
export const buildTutorialActors = (content) => buildCastActors(content, CAST);

/** One state's persisted settings, keyed as `game.settings` holds them. */
export function buildTutorialSettings(content, actors) {
  const settings = new Map();
  const put = (key, value) => settings.set(settingsKey('fabricate', key), value);
  put('craftingSystems', content.systems);
  put('recipes', content.recipes);
  put('gatheringEnvironments', content.environments);
  put('gatheringConfig', content.gatheringConfig);
  put('gatheringParties', []);
  put('lastCraftingActor', actors[0].id);
  put('lastComponentSources', [actors[0].id]);
  put('lastManagedCraftingSystem', content.systems[0]?.id ?? '');
  put('managerRailCollapsed', false);
  // Off, so the manager rail advertises no unfinished placeholder.
  put('experimentalFeatures', false);
  // Dismissed, so a lesson's frame holds only what the lesson is about.
  put('premiumIconsAdDismissed', true);
  return settings;
}

/**
 * @param {object} options Options.
 * @param {string} options.state The state to open on, one of {@link TUTORIAL_STATES}.
 * @param {number} [options.seed] The roll stream.
 * @returns {Promise<object>} The world, with `fabricate`, `shim` and `content` attached.
 */
export async function buildTutorialWorld({ state, seed = 1 }) {
  const content = buildTutorialContent(state);
  const actors = buildTutorialActors(content);
  const localize = await createLocalizer();
  const world = {
    seed,
    content,
    settings: buildTutorialSettings(content, actors),
    documents: buildDocumentIndex(content, actors),
    actorList: actors,
    macros: [],
    scenes: [],
    worldTime: LAB_WORLD_TIME,
    i18n: toI18nStub(localize),
    localize,
  };
  await bootLabRuntime(world);
  return world;
}
