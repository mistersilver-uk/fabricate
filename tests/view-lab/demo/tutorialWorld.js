/**
 * The tutorial videos' world, booted through the real Fabricate runtime. Each state is one a scene
 * opens on. Every image is a Foundry core icon; nothing here feeds a View Lab case or the hero GIF.
 */
import { DND5E_CURRENCY_PRESETS } from '../../../src/config/currencyPresets.js';
import { settingsKey } from '../foundry/installFoundryShim.js';
import { createLocalizer, toI18nStub } from '../labI18n.js';
import { buildCastActors, buildDocumentIndex, giveRecipeItem } from '../world/labActors.js';
import { component, ICON_BASE, recipe, simpleSet } from '../world/labContent.js';
import { seedFabricateFlag } from '../world/labFlags.js';
import { bootLabRuntime, LAB_WORLD_TIME } from '../world/labWorld.js';

import { depthStates } from './tutorialDepth.js';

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

/** Recipe descriptions the GM types on camera, and the player then reads. */
export const TUTORIAL_NOTES = Object.freeze({
  POTION: 'Steep two moonpetals until the water turns red, then bottle it.',
  SWORD: 'Heat, hammer, hope.',
});

/** What the GM calls the masterwork's coins, and why the player gets them. */
export const TUTORIAL_TIP = Object.freeze({
  label: 'Patron’s tip',
  reason: 'For work worth showing off.',
});

export const TUTORIAL_ALCHEMY = Object.freeze({
  SYSTEM: 'tutorial-hedge-witchery',
  ROOT: 'tut-ember-root',
  SPIRITS: 'tut-spirits',
  TOADSTOOL: 'tut-toadstool',
  FIRE: 'tut-fire-breath',
  SLEEP: 'tut-sleeping-draught',
  FIRE_RECIPE: 'tutorial-r-fire-breath',
  SLEEP_RECIPE: 'tutorial-r-sleeping-draught',
});

export const TUTORIAL_COOKERY = Object.freeze({
  SYSTEM: 'tutorial-camp-cookery',
  MEAT: 'tut-mystery-meat',
  MUSHROOM: 'tut-mushroom',
  PEPPER: 'tut-dragon-pepper',
  STEW: 'tut-stew',
  SKEWER: 'tut-skewer',
  SOUP: 'tut-soup',
  CHILLI: 'tut-chilli',
  STEW_RECIPE: 'tutorial-r-stew',
  SKEWER_RECIPE: 'tutorial-r-skewer',
  SOUP_RECIPE: 'tutorial-r-soup',
  CHILLI_RECIPE: 'tutorial-r-chilli',
  BOOK: 'tut-cookbook',
  SCROLL: 'tut-chilli-scroll',
});

const COMPONENTS = [
  component(TUTORIAL_ITEMS.HERB, 'Moonpetal Herb', 'commodities/flowers/cornflower-blue.webp', {
    description: 'A night-blooming flower that closes wounds as readily as its own petals.',
  }),
  component(TUTORIAL_ITEMS.VIAL, 'Glass Vial', 'consumables/potions/vial-cork-empty.webp', {
    description: 'Clean, stoppered and ready for something better than air.',
  }),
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
      description: TUTORIAL_NOTES.POTION,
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
  'commodities/metal/fragments-sword-steel.webp',
  { description: 'It was a sword until somebody hurried.' }
);

const yields = (...results) =>
  results.map(([componentId, quantity]) => ({ componentId, quantity }));
const CLEAN = yields([TUTORIAL_SMITHING.STEEL, 2], [TUTORIAL_SMITHING.LEATHER, 1]);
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
  [TUTORIAL_SMITHING.STEEL]: 3,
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
    description: TUTORIAL_NOTES.SWORD,
    ingredientSets: [
      { ...FORGE_MATERIALS, ingredientGroups: [...FORGE_MATERIALS.ingredientGroups, FORGE_FEE] },
    ],
    resultGroups: [
      forged('rg-solid', 'Longsword', 'tut-forge-solid', [
        { componentId: TUTORIAL_SMITHING.SWORD, quantity: 1 },
      ]),
      forged('rg-master', 'Masterwork', 'tut-forge-master', [
        { componentId: TUTORIAL_SMITHING.MASTERWORK, quantity: 1 },
        { id: 'tut-tip', kind: 'currency', unit: 'gp', quantity: 5, ...TUTORIAL_TIP },
      ]),
    ],
  }
);
const FORGE_COMPONENTS = [SWORD, MASTERWORK, ...MATERIALS];

const REAGENTS = [
  component(TUTORIAL_ALCHEMY.ROOT, 'Ember Root', 'consumables/vegetable/root-brown-orange.webp', {
    description: 'Hot enough to blister a careless thumb.',
  }),
  component(
    TUTORIAL_ALCHEMY.SPIRITS,
    'Strong Spirits',
    'consumables/drinks/alcohol-jar-spirits-gray.webp',
    {
      description: 'Strictly for medicinal purposes.',
    }
  ),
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
    { [TUTORIAL_ALCHEMY.ROOT]: 1, [TUTORIAL_ALCHEMY.SPIRITS]: 1 },
    TUTORIAL_ALCHEMY.FIRE
  ),
  secret(
    TUTORIAL_ALCHEMY.SLEEP_RECIPE,
    'Sleeping Draught',
    SLEEP_IMAGE,
    { [TUTORIAL_ALCHEMY.TOADSTOOL]: 2, [TUTORIAL_ALCHEMY.SPIRITS]: 1 },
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
    [TUTORIAL_ALCHEMY.SPIRITS]: 3,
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

const FOOD = 'consumables/food';
const DISHES = {
  stew: `${FOOD}/bowl-stew-brown.webp`,
  skewer: `${FOOD}/cooked-kebab-meat-skewer-orange.webp`,
  soup: `${FOOD}/soup-broth-bowl-wooden-yellow.webp`,
  chilli: `${FOOD}/bowl-stew-tofu-potato-red.webp`,
};
const LARDER = [
  component(TUTORIAL_COOKERY.MEAT, 'Mystery Meat', 'consumables/meat/hock-leg-red-brown.webp', {
    description: 'Nobody has asked. Nobody will.',
  }),
  component(
    TUTORIAL_COOKERY.MUSHROOM,
    'Brown Mushroom',
    'consumables/mushrooms/convex-bolete-brown.webp',
    { description: 'Probably the edible kind.' }
  ),
  component(
    TUTORIAL_COOKERY.PEPPER,
    'Dragon Pepper',
    'consumables/fruit/pepper-scorpion-chili-red.webp',
    { description: 'Named by the one survivor.' }
  ),
  component(TUTORIAL_COOKERY.STEW, 'Hearty Stew', DISHES.stew, {
    description: 'Tastes of home, if home was a ditch.',
  }),
  component(TUTORIAL_COOKERY.SKEWER, 'Campfire Skewer', DISHES.skewer, {
    description: 'Also useful in a fight.',
  }),
  component(TUTORIAL_COOKERY.SOUP, 'Mushroom Soup', DISHES.soup, {
    description: 'Warm, brown and brief.',
  }),
  component(TUTORIAL_COOKERY.CHILLI, 'Dragon Chilli', DISHES.chilli, {
    description: 'Have water ready. Have a cleric ready.',
  }),
];
const dish = (id, name, image, ingredients, componentId, description) =>
  recipe(id, name, TUTORIAL_COOKERY.SYSTEM, image, {
    description,
    ingredientSets: [simpleSet('s1', ingredients)],
    resultGroups: [{ id: 'rg', name: 'Dish', results: [{ componentId, quantity: 1 }] }],
  });
const COOKBOOK_RECIPES = [
  dish(
    TUTORIAL_COOKERY.STEW_RECIPE,
    'Hearty Stew',
    DISHES.stew,
    { [TUTORIAL_COOKERY.MEAT]: 1, [TUTORIAL_COOKERY.MUSHROOM]: 2 },
    TUTORIAL_COOKERY.STEW,
    'Boil everything until it stops arguing.'
  ),
  dish(
    TUTORIAL_COOKERY.SKEWER_RECIPE,
    'Campfire Skewer',
    DISHES.skewer,
    { [TUTORIAL_COOKERY.MEAT]: 2 },
    TUTORIAL_COOKERY.SKEWER,
    'Meat, stick, fire. In that order.'
  ),
  dish(
    TUTORIAL_COOKERY.SOUP_RECIPE,
    'Mushroom Soup',
    DISHES.soup,
    { [TUTORIAL_COOKERY.MUSHROOM]: 3 },
    TUTORIAL_COOKERY.SOUP,
    'Stew, for people who own no meat.'
  ),
];
const CHILLI_RECIPE = dish(
  TUTORIAL_COOKERY.CHILLI_RECIPE,
  'Dragon Chilli',
  DISHES.chilli,
  { [TUTORIAL_COOKERY.MEAT]: 1, [TUTORIAL_COOKERY.PEPPER]: 1 },
  TUTORIAL_COOKERY.CHILLI,
  'Stir at arm’s length.'
);

/** One recipe item, registered with what it holds and its limits in each visibility mode. */
const recipeItem = (id, name, icon, recipeIds, caps = {}) => ({
  id,
  name,
  registeredItemUuid: `Item.${id}`,
  originItemUuid: `Item.${id}`,
  img: `${ICON_BASE}/${icon}`,
  recipeIds,
  caps: { item: { limitUses: false }, learn: { limitLearning: false }, ...caps },
});
const COOKBOOK = recipeItem(
  TUTORIAL_COOKERY.BOOK,
  'Overdue Cookbook',
  'sundries/books/book-embossed-bound-brown.webp',
  COOKBOOK_RECIPES.map(({ id }) => id),
  { learn: { limitLearning: true, learnsAllowed: 1, learnScope: 'perInstance' } }
);
const CHILLI_SCROLL = recipeItem(
  TUTORIAL_COOKERY.SCROLL,
  'Scorched Scroll',
  'sundries/scrolls/scroll-bound-sealed-red.webp',
  [TUTORIAL_COOKERY.CHILLI_RECIPE],
  { item: { limitUses: true, maxUses: 1, whenSpent: 'destroyed' } }
);

/** One cookery scene: its visibility mode, registered recipe items, and the copies Wren holds. */
const cookeryState = (visibilityMode, registered, { held = [], learned = [] } = {}) => ({
  systems: [
    simpleSystem({
      id: TUTORIAL_COOKERY.SYSTEM,
      name: 'Camp Cookery',
      description: 'Dinner, from whatever did not run away.',
      img: `${ICON_BASE}/${DISHES.stew}`,
      components: LARDER,
      visibilityMode,
      recipeItemDefinitions: registered,
    }),
  ],
  recipes: [...COOKBOOK_RECIPES, CHILLI_RECIPE],
  components: LARDER,
  recipeItems: [COOKBOOK, CHILLI_SCROLL],
  held,
  learned,
  pack: {
    [TUTORIAL_COOKERY.MEAT]: 3,
    [TUTORIAL_COOKERY.MUSHROOM]: 4,
    [TUTORIAL_COOKERY.PEPPER]: 1,
  },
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
  // A system named and nothing more, whose features and visibility put every kind in the add menus.
  named: herbalismState([herbalism({ components: [], visibilityMode: 'knowledge' })], []),
  // A cook with ingredients and no recipe to follow, for the player.
  unread: cookeryState('knowledge', [COOKBOOK]),
  // The same cook holding a book that teaches one of its three recipes.
  cookbook: cookeryState('knowledge', [COOKBOOK], { held: [COOKBOOK] }),
  // The book has gone back, and the recipe it taught has stayed.
  returned: cookeryState('knowledge', [COOKBOOK], { learned: [TUTORIAL_COOKERY.STEW_RECIPE] }),
  // Finished recipes in a system where the GM has yet to hide any.
  unbound: cookeryState('global', []),
  // Finished recipes, before the GM ties one to a scroll.
  unscrolled: cookeryState('knowledge', []),
  // A one-use scroll in hand, for the player.
  scroll: cookeryState('item', [CHILLI_SCROLL], { held: [CHILLI_SCROLL] }),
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
  ...depthStates({
    simpleSystem,
    cookeryState,
    COOKBOOK,
    CHILLI_SCROLL,
    COOKERY: TUTORIAL_COOKERY,
  }),
};

const CHARACTER = Object.freeze({
  id: 'tutorial-actor-wren',
  name: 'Wren Hollowell',
  img: `${ICON_BASE}/environment/people/cleric-orange.webp`,
});

/** The persisted content of one state, shaped as `buildLabContent()` returns the lab's. */
export function buildTutorialContent(state) {
  if (!Object.hasOwn(STATES, state)) throw new Error(`no tutorial state "${state}"`);
  const {
    systems,
    recipes,
    components,
    environments = [],
    gatheringConfig = { tasks: [], events: [], systems: {} },
    tools = [],
    items = [],
    essences = ESSENCES,
    recipeItems = [],
  } = structuredClone(STATES[state]);
  return {
    systems,
    recipes,
    environments,
    gatheringConfig,
    components,
    tools,
    essences,
    // World Items beyond the system's own, such as one the GM is about to make a Tool.
    recipeItems: [...recipeItems, ...items],
  };
}

/** The tutorial's characters: Wren, carrying what the state gives them, and any companions. */
export function buildTutorialActors(content, state) {
  const { pack, held = [], learned = [], learnedFrom = {}, companions = [] } = STATES[state];
  const cast = [
    { definition: CHARACTER, pack, held, learned, learnedFrom },
    ...companions.map((entry) => ({ pack: {}, held: [], learned: [], learnedFrom: {}, ...entry })),
  ];
  const remember = (id, sourceItemUuid) => [id, { sourceItemUuid, learnedAt: LAB_WORLD_TIME }];
  const actorFlags = Object.fromEntries(
    cast.flatMap(({ definition, ...known }) => {
      const learnedRecipes = Object.fromEntries([
        ...known.learned.map((id) => remember(id, null)),
        ...Object.entries(known.learnedFrom).map(([id, uuid]) => remember(id, uuid)),
      ]);
      return Object.keys(learnedRecipes).length > 0
        ? [[definition.id, { fabricate: { fabricate: { learnedRecipes } } }]]
        : [];
    })
  );
  const actors = buildCastActors(
    { ...content, actorFlags },
    {
      definitions: cast.map(({ definition }) => definition),
      inventories: Object.fromEntries(cast.map((entry) => [entry.definition.id, entry.pack])),
    }
  );
  for (const [index, entry] of cast.entries()) {
    for (const { id, registeredItemUuid, name, img, usage, taught } of entry.held) {
      const copy = giveRecipeItem(actors[index], {
        id: `copy-${id}`,
        uuid: registeredItemUuid,
        name,
        icon: img.replace(`${ICON_BASE}/`, ''),
        usage,
      });
      if (taught)
        seedFabricateFlag(copy, ['fabricate', 'recipeItemLearning'], { learnedCount: taught });
    }
  }
  // The Knowledge page looks a copy up by id, as Foundry's collection allows and an array does not.
  for (const { items } of actors) {
    Object.defineProperty(items, 'get', { value: (id) => items.find((item) => item.id === id) });
  }
  return actors;
}

/** Name each world Item's document type, which a broken Tool's replacement is checked against. */
function asItems(documents) {
  for (const [uuid, document] of documents) {
    if (uuid.startsWith('Item.')) document.documentName = 'Item';
  }
  return documents;
}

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
    entities: structuredClone(content.essences),
    defaults: {},
    membership: {},
  });
  put('lastCraftingActor', actors[0].id);
  put('lastGatheringActor', actors[0].id);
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
    documents: asItems(buildDocumentIndex(content, actors)),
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
