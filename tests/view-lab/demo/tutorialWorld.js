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
export const TUTORIAL_SMITHING = Object.freeze({
  SYSTEM: 'tutorial-smithing',
  SWORD: 'tut-longsword',
  STEEL: 'tut-steel',
  LEATHER: 'tut-leather',
});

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

/** A Simple system with every optional feature off, but for what a lesson turns on. */
const simpleSystem = ({ features = {}, ...config }) => ({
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
    ...features,
  },
  essenceDefinitions: [],
  categories: [],
  itemTags: [],
  componentCategories: [],
  recipeItemDefinitions: [],
  tools: [],
  gatheringRealmSettings: { enabled: false },
  ...config,
});

const HERBALISM = simpleSystem({
  id: TUTORIAL_SYSTEM_ID,
  name: 'Herbalism',
  description: 'Remedies brewed from what grows by the roadside.',
  img: `${ICON_BASE}/consumables/plants/fern-leaf-bundle-green.webp`,
  components: COMPONENTS,
});

/** The sword the salvage lesson breaks down, before the GM has said what it yields. */
const SWORD = component(TUTORIAL_SMITHING.SWORD, 'Longsword', 'weapons/swords/sword-guard.webp', {
  description: 'A plain soldier’s blade, one of many that outlived the war.',
});
const MATERIALS = [
  component(TUTORIAL_SMITHING.STEEL, 'Steel Ingot', 'commodities/metal/ingot-steel.webp', {
    description: 'Good steel, ready to be something else.',
  }),
  component(
    TUTORIAL_SMITHING.LEATHER,
    'Leather Scraps',
    'commodities/leather/leather-scrap-brown.webp',
    { description: 'Offcuts of an old grip, good for binding.' }
  ),
];
const SALVAGE = {
  enabled: true,
  ingredientQuantity: 1,
  toolIds: [],
  resultGroups: [
    {
      id: 'tut-salvage',
      name: '',
      results: [
        { componentId: TUTORIAL_SMITHING.STEEL, quantity: 1 },
        { componentId: TUTORIAL_SMITHING.LEATHER, quantity: 2 },
      ],
    },
  ],
};

const smithing = (sword) =>
  simpleSystem({
    id: TUTORIAL_SMITHING.SYSTEM,
    name: 'Smithing',
    description: 'Steel worked, reworked and never wasted.',
    img: `${ICON_BASE}/tools/smithing/anvil.webp`,
    features: { salvage: true },
    components: [sword, ...MATERIALS],
  });

/**
 * What each scene opens on: its systems and recipes, the world Items that exist beside them, and
 * what the character carries.
 */
const STATES = {
  // The finished herbalism system, for the player's craft.
  crafted: {
    systems: [HERBALISM],
    recipes: RECIPES,
    components: COMPONENTS,
    pack: { [TUTORIAL_ITEMS.HERB]: 5 },
  },
  // No system at all, with the Items the GM drags in to build one.
  fresh: { systems: [], recipes: [], components: COMPONENTS, pack: { [TUTORIAL_ITEMS.HERB]: 5 } },
  // A sword that already salvages, for the player.
  salvageable: {
    systems: [smithing({ ...SWORD, salvage: SALVAGE })],
    recipes: [],
    components: [SWORD, ...MATERIALS],
    pack: { [TUTORIAL_SMITHING.SWORD]: 2 },
  },
  // The same sword before the GM sets its salvage up.
  unsalvaged: {
    systems: [smithing(SWORD)],
    recipes: [],
    components: [SWORD, ...MATERIALS],
    pack: { [TUTORIAL_SMITHING.SWORD]: 2 },
  },
};

const CHARACTER = Object.freeze({
  id: 'tutorial-actor-wren',
  name: 'Wren Hollowell',
  img: `${ICON_BASE}/environment/people/cleric-orange.webp`,
});

/** The persisted content of one state, shaped as `buildLabContent()` returns the lab's. */
export function buildTutorialContent(state) {
  if (!Object.hasOwn(STATES, state)) throw new Error(`no tutorial state "${state}"`);
  const { systems, recipes, components } = structuredClone(STATES[state]);
  return {
    systems,
    recipes,
    environments: [],
    gatheringConfig: { tasks: [], events: [], systems: {} },
    components,
    tools: [],
    recipeItems: [],
  };
}

/** The tutorial's one character, carrying what the state gives them. */
export const buildTutorialActors = (content, state) =>
  buildCastActors(content, {
    definitions: [CHARACTER],
    inventories: { [CHARACTER.id]: STATES[state].pack },
  });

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
 * @param {string} options.state The state to open on, a key of {@link STATES}.
 * @param {number} [options.seed] The roll stream.
 * @returns {Promise<object>} The world, with `fabricate`, `shim` and `content` attached.
 */
export async function buildTutorialWorld({ state, seed = 1 }) {
  const content = buildTutorialContent(state);
  const actors = buildTutorialActors(content, state);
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
