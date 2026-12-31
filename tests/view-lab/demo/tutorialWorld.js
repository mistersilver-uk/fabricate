/**
 * The tutorial videos' world, booted through the real Fabricate runtime. Each state is one a scene
 * opens on. Every image is a Foundry core icon; nothing here feeds a View Lab case or the hero GIF.
 */
import { DND5E_CURRENCY_PRESETS } from '../../../src/config/currencyPresets.js';
import { settingsKey } from '../foundry/installFoundryShim.js';
import { createLocalizer, toI18nStub } from '../labI18n.js';
import { buildCastActors, buildDocumentIndex } from '../world/labActors.js';
import { component, ICON_BASE, recipe, simpleSet } from '../world/labContent.js';
import { bootLabRuntime, LAB_WORLD_TIME } from '../world/labWorld.js';

export const TUTORIAL_SYSTEM_ID = 'tutorial-herbalism';
export const TUTORIAL_RECIPE_ID = 'tutorial-r-healing';
/** The world Items the GM drags in, which are also the components of the finished system. */
export const TUTORIAL_ITEMS = Object.freeze({
  HERB: 'tut-moonpetal',
  VIAL: 'tut-vial',
  POTION: 'tut-healing',
});
export const TUTORIAL_SMITHING = Object.freeze({
  SYSTEM: 'tutorial-smithing',
  SWORD: 'tut-longsword',
  STEEL: 'tut-steel',
  LEATHER: 'tut-leather',
  DAGGER: 'tut-dagger',
  SHIELD: 'tut-shield',
  SCRAP: 'tut-scrap',
  MASTERWORK: 'tut-masterwork',
  FORGE_RECIPE: 'tutorial-r-longsword',
});

export const TUTORIAL_ALCHEMY = Object.freeze({
  SYSTEM: 'tutorial-hedge-witchery',
  ROOT: 'tut-ember-root',
  HONEY: 'tut-honey',
  TOADSTOOL: 'tut-toadstool',
  FIRE: 'tut-fire-breath',
  SLEEP: 'tut-sleeping-draught',
  FIRE_RECIPE: 'tutorial-r-fire-breath',
  SLEEP_RECIPE: 'tutorial-r-sleeping-draught',
});

const COMPONENTS = [
  component(TUTORIAL_ITEMS.HERB, 'Moonpetal Herb', 'commodities/flowers/cornflower-blue.webp', {
    description: 'A night-blooming flower that closes wounds as readily as its own petals.',
  }),
  component(
    TUTORIAL_ITEMS.VIAL,
    'Glass Vial',
    'consumables/potions/bottle-round-empty-glass.webp',
    { description: 'Clean, stoppered and ready for something better than air.' }
  ),
  component(
    TUTORIAL_ITEMS.POTION,
    'Healing Potion',
    'consumables/potions/potion-bottle-corked-labeled-red.webp',
    { description: 'Warm going down, and warmer where it hurts.' }
  ),
];

const POTION_SET = {
  id: 'rg',
  name: 'Potion',
  results: [{ componentId: TUTORIAL_ITEMS.POTION, quantity: 1 }],
};
/** What a failed brew gives back: the vial, though not the herbs. */
const VIAL_SET = {
  id: 'rg-failed',
  name: '',
  role: 'failure',
  results: [{ componentId: TUTORIAL_ITEMS.VIAL, quantity: 1 }],
};

const brew = (resultGroups) =>
  recipe(
    TUTORIAL_RECIPE_ID,
    'Brew Healing Potion',
    TUTORIAL_SYSTEM_ID,
    'consumables/potions/potion-bottle-corked-labeled-red.webp',
    {
      description: 'Steep two moonpetals until the water turns red, then bottle it.',
      ingredientSets: [simpleSet('s1', { [TUTORIAL_ITEMS.HERB]: 2, [TUTORIAL_ITEMS.VIAL]: 1 })],
      resultGroups,
    }
  );

/** The coins a D&D 5e world seeds, and the essences its catalogue holds. */
const CURRENCY = {
  spendStrategy: 'actorProperty',
  providerId: '',
  macros: { canAfford: '', increment: '', decrement: '' },
  units: structuredClone(DND5E_CURRENCY_PRESETS),
};
const ESSENCES = [
  {
    id: 'tut-life',
    name: 'Life',
    description: 'What makes a thing grow back.',
    icon: 'fas fa-leaf',
    colorToken: 'sage',
  },
  {
    id: 'tut-fire',
    name: 'Fire',
    description: 'Best kept in a bottle.',
    icon: 'fas fa-fire',
    colorToken: 'peach',
  },
];

/**
 * A Simple system with only what a lesson needs, plus essences and currency, so every kind of
 * requirement and result its mode allows is on offer in the add menus and the rows' kind lists.
 */
const simpleSystem = ({ features = {}, ...config }) => ({
  enabled: true,
  visibilityMode: 'global',
  resolutionMode: 'simple',
  salvageResolutionMode: 'simple',
  features: {
    essences: true,
    recipeCategories: false,
    itemTags: false,
    gathering: false,
    salvage: false,
    ...features,
  },
  requirements: { currency: { enabled: true } },
  essenceDefinitions: ESSENCES,
  categories: [],
  itemTags: [],
  componentCategories: [],
  recipeItemDefinitions: [],
  tools: [],
  gatheringRealmSettings: { enabled: false },
  ...config,
});

/** The premade brewing roll, which the GM switches on. */
const BREWING_CHECK = {
  enabled: false,
  consumption: { consumeIngredientsOnFail: true, breakToolsOnFail: false },
  failureResultPolicy: 'perRecord',
  simple: { rollFormula: '1d20', thresholds: { success: 12 }, dc: 12 },
};

const herbalism = (config = {}) =>
  simpleSystem({
    id: TUTORIAL_SYSTEM_ID,
    name: 'Herbalism',
    description: 'Remedies brewed from what grows by the roadside.',
    img: `${ICON_BASE}/consumables/plants/fern-leaf-bundle-green.webp`,
    components: COMPONENTS,
    ...config,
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
/** What a botched salvage leaves in place of good steel. */
const SCRAP = component(
  TUTORIAL_SMITHING.SCRAP,
  'Bent Scrap',
  'commodities/metal/fragments-steel-barbed.webp',
  { description: 'It was a sword until somebody hurried.' }
);

const yields = (...results) =>
  results.map(([componentId, quantity]) => ({ componentId, quantity }));
const CLEAN = yields([TUTORIAL_SMITHING.STEEL, 1], [TUTORIAL_SMITHING.LEATHER, 2]);
const BOTCHED = yields([TUTORIAL_SMITHING.SCRAP, 1]);

/** Salvage that awards one result set, and a second on a failed roll where `botched` is given. */
const salvage = (results, { name = '', botched = null } = {}) => ({
  enabled: true,
  ingredientQuantity: 1,
  toolIds: [],
  resultGroups: [
    { id: 'tut-clean', name, results },
    ...(botched ? [{ id: 'tut-botched', name: 'Botched', results: botched }] : []),
  ],
  outcomeRouting: botched ? { 'Clean break': 'tut-clean', Botched: 'tut-botched' } : {},
});

const DAGGER = component(TUTORIAL_SMITHING.DAGGER, 'Dagger', 'weapons/daggers/dagger-black.webp', {
  description: 'Chipped, but the steel is sound.',
  salvage: salvage(yields([TUTORIAL_SMITHING.STEEL, 1])),
});
const SHIELD = component(
  TUTORIAL_SMITHING.SHIELD,
  'Old Shield',
  'equipment/shield/heater-steel-worn.webp',
  {
    description: 'It has stopped its last arrow.',
    salvage: salvage(yields([TUTORIAL_SMITHING.STEEL, 2], [TUTORIAL_SMITHING.LEATHER, 1])),
  }
);

/** The premade roll: written on the system, and used once salvage is routed by it. */
const SALVAGE_CHECK = {
  enabled: true,
  consumption: { consumeComponentOnFail: true, breakToolsOnFail: false },
  failureResultPolicy: 'always',
  routed: {
    type: 'fixed',
    rollFormula: '1d20',
    // The prompt states this, so it matches where the clean band starts.
    dc: 12,
    fixedOutcomes: [
      {
        id: 'tut-out-botched',
        name: 'Botched',
        success: false,
        breakTools: false,
        start: 1,
        end: 11,
      },
      {
        id: 'tut-out-clean',
        name: 'Clean break',
        success: true,
        breakTools: false,
        start: 12,
        end: 20,
      },
    ],
  },
};

const smithing = (components, config = {}) =>
  simpleSystem({
    id: TUTORIAL_SMITHING.SYSTEM,
    name: 'Smithing',
    description: 'Steel worked, reworked and never wasted.',
    img: `${ICON_BASE}/tools/smithing/anvil.webp`,
    features: { salvage: true },
    components,
    ...config,
  });

const MASTERWORK = component(
  TUTORIAL_SMITHING.MASTERWORK,
  'Masterwork Longsword',
  'weapons/swords/sword-gold-holy.webp',
  { description: 'The kind of sword that gets given a name.' }
);

/** The premade forging roll: a botch yields nothing, and each success leads to a result set. */
const FORGING_CHECK = {
  enabled: true,
  consumption: { consumeIngredientsOnFail: true, breakToolsOnFail: false },
  failureResultPolicy: 'never',
  routed: {
    type: 'fixed',
    rollFormula: '1d20',
    fixedOutcomes: [
      {
        id: 'tut-forge-botched',
        name: 'Botched',
        success: false,
        breakTools: false,
        start: 1,
        end: 7,
      },
      {
        id: 'tut-forge-solid',
        name: 'Solid work',
        success: true,
        breakTools: false,
        start: 8,
        end: 15,
      },
      {
        id: 'tut-forge-master',
        name: 'Masterwork',
        success: true,
        breakTools: false,
        start: 16,
        end: 20,
      },
    ],
  },
};

const forged = (id, name, tier, results) => ({ id, name, checkOutcomeIds: [tier], results });
const FORGE_MATERIALS = simpleSet('s1', {
  [TUTORIAL_SMITHING.STEEL]: 2,
  [TUTORIAL_SMITHING.LEATHER]: 1,
});
const FORGE_FEE = {
  id: 's1-fee',
  options: [{ match: { type: 'currency', unit: 'gp', amount: 1 } }],
};
/** One sword, three ways it can go, and a coin for the forge. */
const FORGE_LONGSWORD = recipe(
  TUTORIAL_SMITHING.FORGE_RECIPE,
  'Forge Longsword',
  TUTORIAL_SMITHING.SYSTEM,
  'weapons/swords/sword-guard.webp',
  {
    description: 'Heat, hammer, hope.',
    ingredientSets: [
      { ...FORGE_MATERIALS, ingredientGroups: [...FORGE_MATERIALS.ingredientGroups, FORGE_FEE] },
    ],
    resultGroups: [
      forged('rg-solid', 'Longsword', 'tut-forge-solid', [
        { componentId: TUTORIAL_SMITHING.SWORD, quantity: 1 },
      ]),
      forged('rg-master', 'Masterwork', 'tut-forge-master', [
        { componentId: TUTORIAL_SMITHING.MASTERWORK, quantity: 1 },
        { id: 'tut-tip', kind: 'currency', unit: 'gp', quantity: 5, label: 'Patron’s tip' },
      ]),
    ],
  }
);
const FORGE_COMPONENTS = [SWORD, MASTERWORK, ...MATERIALS];

const REAGENTS = [
  component(
    TUTORIAL_ALCHEMY.ROOT,
    'Ember Root',
    'consumables/vegetable/root-carrot-glowing-orange.webp',
    {
      description: 'Hot enough to blister a careless thumb.',
    }
  ),
  component(TUTORIAL_ALCHEMY.HONEY, 'Wild Honey', 'consumables/food/honey-beehive-brown.webp', {
    description: 'Sweet, sticky, and defended to the last bee.',
  }),
  component(
    TUTORIAL_ALCHEMY.TOADSTOOL,
    'Spotted Toadstool',
    'consumables/mushrooms/mushroom-spotted-red.webp',
    { description: 'Everyone agrees not to eat it.' }
  ),
];
const FIRE_IMAGE = 'consumables/potions/potion-flask-corked-orange.webp';
const SLEEP_IMAGE = 'consumables/potions/bottle-round-corked-blue.webp';
const BREWS = [
  component(TUTORIAL_ALCHEMY.FIRE, 'Fire Breath Potion', FIRE_IMAGE, {
    description: 'Drink, exhale, apologise.',
  }),
  component(TUTORIAL_ALCHEMY.SLEEP, 'Sleeping Draught', SLEEP_IMAGE, {
    description: 'Eight hours in one swallow.',
  }),
];

const secret = (id, name, image, ingredients, componentId) =>
  recipe(id, name, TUTORIAL_ALCHEMY.SYSTEM, image, {
    description: 'A secret until somebody brews it.',
    ingredientSets: [simpleSet('s1', ingredients)],
    resultGroups: [{ id: 'rg', name: 'Brew', results: [{ componentId, quantity: 1 }] }],
  });
const SECRETS = [
  secret(
    TUTORIAL_ALCHEMY.FIRE_RECIPE,
    'Fire Breath Potion',
    FIRE_IMAGE,
    { [TUTORIAL_ALCHEMY.ROOT]: 1, [TUTORIAL_ALCHEMY.HONEY]: 1 },
    TUTORIAL_ALCHEMY.FIRE
  ),
  secret(
    TUTORIAL_ALCHEMY.SLEEP_RECIPE,
    'Sleeping Draught',
    SLEEP_IMAGE,
    { [TUTORIAL_ALCHEMY.TOADSTOOL]: 2, [TUTORIAL_ALCHEMY.HONEY]: 1 },
    TUTORIAL_ALCHEMY.SLEEP
  ),
];

/** One alchemy scene, whose character carries enough for a few experiments. */
const alchemyState = (recipes, config = {}) => ({
  systems: [
    simpleSystem({
      id: TUTORIAL_ALCHEMY.SYSTEM,
      name: 'Hedge Witchery',
      description: 'Nobody writes the recipes down. That is half the fun.',
      img: `${ICON_BASE}/consumables/potions/bottle-conical-bubbling-blue.webp`,
      components: [...REAGENTS, ...BREWS],
      ...config,
    }),
  ],
  recipes,
  components: [...REAGENTS, ...BREWS],
  pack: {
    [TUTORIAL_ALCHEMY.ROOT]: 4,
    [TUTORIAL_ALCHEMY.HONEY]: 3,
    [TUTORIAL_ALCHEMY.TOADSTOOL]: 3,
  },
});
const ALCHEMY = { resolutionMode: 'alchemy', features: { alchemy: true } };

/** One smithing scene, whose world Items are the components its system holds. */
const smithingState = (components, pack, config = {}) => ({
  systems: [smithing(components, config)],
  recipes: [],
  components,
  pack,
});

/** One forging scene, whose character carries enough for a few swords. */
const forgingState = (recipes, config = {}) => ({
  ...smithingState(
    FORGE_COMPONENTS,
    { [TUTORIAL_SMITHING.STEEL]: 6, [TUTORIAL_SMITHING.LEATHER]: 3 },
    { features: {}, craftingCheck: FORGING_CHECK, ...config }
  ),
  recipes,
});

/** One herbalism scene, whose character carries enough for two brews. */
const herbalismState = (systems, recipes) => ({
  systems,
  recipes,
  components: COMPONENTS,
  pack: { [TUTORIAL_ITEMS.HERB]: 5, [TUTORIAL_ITEMS.VIAL]: 2 },
});

/**
 * What each scene opens on: its systems and recipes, the world Items that exist beside them, and
 * what the character carries.
 */
const STATES = {
  // The finished herbalism system, for the player's craft.
  crafted: herbalismState([herbalism()], [brew([POTION_SET])]),
  // No system at all, with the Items the GM drags in to build one.
  fresh: herbalismState([], []),
  // The finished system beside a premade check the GM has yet to switch on.
  uncheckedBrew: herbalismState(
    [herbalism({ craftingCheck: BREWING_CHECK })],
    [brew([POTION_SET])]
  ),
  // The same brew once it is rolled for, and a failure gives the vial back.
  rolledBrew: herbalismState(
    [herbalism({ craftingCheck: { ...BREWING_CHECK, enabled: true } })],
    [brew([POTION_SET, VIAL_SET])]
  ),
  // Secret recipes that brew with no roll, for the player.
  secrets: alchemyState(SECRETS, { ...ALCHEMY, alchemy: { checkMode: 'none' } }),
  // The reagents in a system the GM has yet to switch to Alchemy.
  unwritten: alchemyState([]),
  // The secret recipes beside a premade check the GM has yet to switch on.
  uncheckedSecrets: alchemyState(SECRETS, {
    ...ALCHEMY,
    alchemy: { checkMode: 'none' },
    craftingCheck: BREWING_CHECK,
  }),
  // The same recipes once they are rolled for, for the player.
  rolledSecrets: alchemyState(SECRETS, {
    ...ALCHEMY,
    alchemy: { checkMode: 'simple' },
    craftingCheck: { ...BREWING_CHECK, enabled: true },
  }),
  // One sword recipe whose roll picks the result, for the player.
  forge: forgingState([FORGE_LONGSWORD], { resolutionMode: 'routedByCheck' }),
  // The same materials and premade check, in a system the GM has yet to route by it.
  unforged: forgingState([]),
  // Old gear that already salvages, for the player.
  salvageable: smithingState(
    [{ ...SWORD, salvage: salvage(CLEAN) }, DAGGER, SHIELD, ...MATERIALS],
    {
      [TUTORIAL_SMITHING.SWORD]: 2,
      [TUTORIAL_SMITHING.DAGGER]: 1,
      [TUTORIAL_SMITHING.SHIELD]: 1,
    }
  ),
  // The sword before the GM sets its salvage up.
  unsalvaged: smithingState([SWORD, ...MATERIALS], { [TUTORIAL_SMITHING.SWORD]: 2 }),
  // The sword salvaging with no roll, beside a premade check the GM has yet to use.
  premade: smithingState(
    [{ ...SWORD, salvage: salvage(CLEAN, { name: 'Clean' }) }, SCRAP, ...MATERIALS],
    { [TUTORIAL_SMITHING.SWORD]: 2 },
    { salvageCraftingCheck: SALVAGE_CHECK }
  ),
  // The same sword once its salvage is rolled for, for the player.
  rolled: smithingState(
    [
      { ...SWORD, salvage: salvage(CLEAN, { name: 'Clean', botched: BOTCHED }) },
      SCRAP,
      ...MATERIALS,
    ],
    { [TUTORIAL_SMITHING.SWORD]: 2 },
    { salvageCraftingCheck: SALVAGE_CHECK, salvageResolutionMode: 'routed' }
  ),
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
  put('currencyConfig', structuredClone(CURRENCY));
  put('essenceScope', {
    entities: structuredClone(ESSENCES),
    defaults: {},
    membership: {},
  });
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
