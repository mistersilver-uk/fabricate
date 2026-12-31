/**
 * The states of the tutorials' third wave: jewellery and wyverns taken apart by the roll, one
 * recipe with two gems, a brew that takes days, a sword worked over evenings, a feast to shop for
 * and a system to share.
 */
import { ITERATIVE_LIBRARY_VERSION } from '../../../src/systems/normalize/iterativeLibrary.js';
import { component, ICON_BASE, recipe, simpleSet } from '../world/labContent.js';

/** What the GM types on camera, and the player then reads. */
export const WORKSHOP_NOTES = Object.freeze({
  PARTS: 'Start with the piece you need most.',
  RING: 'The gem does the magic. The gold just holds it.',
  ALE: 'Boil it, leave it alone, bottle it.',
  LEGEND: 'Black iron, four good blows and no second chances.',
  STOKE: 'Gets the iron hot again.',
  HAMMER: 'Hot iron moves. Cold iron cracks.',
});

const WYVERN = 'tut-wyvern';
const HIDE = 'tut-wyvern-hide';
const STINGER = 'tut-wyvern-stinger';
const VENOM = 'tut-wyvern-venom';
const GOLD = 'tut-gold-ingot';
const ROUGH = 'tut-rough-sapphire';
const CHAIN = 'tut-gold-chain';
const NECKLACE = 'tut-necklace';
const SAPPHIRE_RING = 'tut-sapphire-ring';
const BAND = 'tut-gold-band';
const RUBY = 'tut-ruby';
const SAPPHIRE = 'tut-sapphire';
const FIRE_RING = 'tut-ring-fire';
const COLD_RING = 'tut-ring-cold';
const BARLEY = 'tut-barley';
const HOPS = 'tut-hops';
const BOTTLES = 'tut-bottles';
const WORT = 'tut-wort';
const YOUNG_ALE = 'tut-young-ale';
const ALE = 'tut-ale';
const STEEL = 'tut-steel';
const EBONBLADE = 'tut-ebonblade';
const MASTERWORK = 'tut-ebonblade-masterwork';
const SHATTERED = 'tut-ebonblade-shattered';
const FLOUR = 'tut-flour';
const BUTTER = 'tut-butter';
const BOAR = 'tut-boar';
const EGGS = 'tut-eggs';
const HONEY = 'tut-honey';
const DOUGH = 'tut-dough';
const PIE = 'tut-pie';
const CAKE = 'tut-cake';
const OVEN = 'tut-oven';

const described = (id, name, icon, description, extra = {}) =>
  component(id, name, icon, { description, ...extra });
const makes = (id, componentId, quantity = 1) => ({
  id,
  name: 'Result',
  results: [{ id: `${id}-1`, componentId, quantity }],
});

// ── Progressive ─────────────────────────────────────────────────────────────

/** A part's cost, from the roll, once the GM has set it. */
const cost = (priced, difficulty) => (priced ? { difficulty } : {});
/** Each part one roll can win, in order. A player's own order is kept by these ids. */
const inOrder = (parts) => [
  {
    id: 'rg',
    name: 'Parts',
    results: parts.map((componentId) => ({ id: `part-${componentId}`, componentId, quantity: 1 })),
  },
];
const PROGRESSIVE_CHECK = {
  enabled: true,
  consumption: { consumeIngredientsOnFail: true, breakToolsOnFail: false },
  failureResultPolicy: 'never',
  progressive: { rollFormula: '1d20', awardMode: 'equal' },
};

/** The dead wyvern and its parts, before or after the GM has said what it yields. */
const carcass = (ready) => [
  described(
    WYVERN,
    'Dead Wyvern',
    'creatures/reptiles/dragon-winged-blue.webp',
    'Much easier to like in this condition.',
    ready
      ? {
          salvage: {
            enabled: true,
            ingredientQuantity: 1,
            toolIds: [],
            resultGroups: inOrder([HIDE, STINGER, VENOM]),
            outcomeRouting: {},
          },
        }
      : {}
  ),
  described(
    HIDE,
    'Wyvern Hide',
    'commodities/leather/scales-blue.webp',
    'Tough, blue and only slightly singed.',
    cost(ready, 4)
  ),
  described(
    STINGER,
    'Wyvern Stinger',
    'commodities/biological/tail-spiked-green.webp',
    'Carry it by the other end.',
    cost(ready, 5)
  ),
  described(
    VENOM,
    'Wyvern Venom',
    'consumables/potions/bottle-round-corked-green.webp',
    'One vial of very bad news.',
    cost(ready, 7)
  ),
];

/** The goldsmith's stock and parts, and the two pieces those parts go into. */
const trinkets = (priced) => [
  described(
    GOLD,
    'Gold Ingot',
    'commodities/metal/ingot-gold.webp',
    'Soft, heavy and very popular.'
  ),
  described(
    ROUGH,
    'Rough Sapphire',
    'commodities/gems/gem-rough-cushion-white.webp',
    'There’s a good stone in there somewhere.'
  ),
  described(
    CHAIN,
    'Gold Chain',
    'equipment/neck/choker-chain-thin-gold.webp',
    'Sixty tiny links, all closed.',
    cost(priced, 5)
  ),
  described(
    BAND,
    'Gold Band',
    'equipment/finger/ring-band-gold.webp',
    'Plain, for now.',
    cost(priced, 6)
  ),
  described(
    SAPPHIRE,
    'Cut Sapphire',
    'commodities/gems/gem-faceted-radiant-blue.webp',
    'One slip and it’s two sapphires.',
    cost(priced, 8)
  ),
  described(
    NECKLACE,
    'Sapphire Necklace',
    'equipment/neck/pendant-round-gold-blue.webp',
    'Fit for a duchess.',
    cost(priced, 2)
  ),
  described(
    SAPPHIRE_RING,
    'Sapphire Ring',
    'equipment/finger/ring-cabochon-gold-blue.webp',
    'Somebody is about to propose.',
    cost(priced, 2)
  ),
];
const makeParts = (system) =>
  recipe('tutorial-r-parts', 'Make Jewellery Parts', system, 'commodities/metal/ingot-gold.webp', {
    description: WORKSHOP_NOTES.PARTS,
    ingredientSets: [simpleSet('s1', { [GOLD]: 1, [ROUGH]: 1 })],
    resultGroups: inOrder([CHAIN, BAND, SAPPHIRE]),
  });
/** One finished piece, put together from parts. */
const finish = (system, id, name, icon, description, part, piece) =>
  recipe(id, name, system, icon, {
    description,
    ingredientSets: [simpleSet('s1', { [part]: 1, [SAPPHIRE]: 1 })],
    resultGroups: inOrder([piece]),
  });
const finishedPieces = (system) => [
  finish(
    system,
    'tutorial-r-necklace',
    'Sapphire Necklace',
    'equipment/neck/pendant-round-gold-blue.webp',
    'Hang the stone on the chain. Breathe out.',
    CHAIN,
    NECKLACE
  ),
  finish(
    system,
    'tutorial-r-sapphire-ring',
    'Sapphire Ring',
    'equipment/finger/ring-cabochon-gold-blue.webp',
    'Set the stone in the band.',
    BAND,
    SAPPHIRE_RING
  ),
];

// ── Routed by ingredients ───────────────────────────────────────────────────

const JEWELS = [
  described(BAND, 'Gold Band', 'equipment/finger/ring-band-gold.webp', 'Plain, for now.'),
  described(RUBY, 'Ruby', 'commodities/gems/gem-faceted-radiant-red.webp', 'Warm to the touch.'),
  described(
    SAPPHIRE,
    'Sapphire',
    'commodities/gems/gem-faceted-radiant-blue.webp',
    'Cold, even in the sun.'
  ),
  described(
    FIRE_RING,
    'Ring of Fire Resistance',
    'equipment/finger/ring-cabochon-gold-red.webp',
    'Dragons hate this one ring.'
  ),
  described(
    COLD_RING,
    'Ring of Cold Resistance',
    'equipment/finger/ring-cabochon-gold-blue.webp',
    'Winter is somebody else’s problem.'
  ),
];
const gemSet = (id, name, gem, resultGroupId) => ({
  ...simpleSet(id, { [BAND]: 1, [gem]: 1 }),
  name,
  resultGroupId,
});
const setRing = (system) =>
  recipe('tutorial-r-ring', 'Set a Magic Ring', system, 'equipment/finger/ring-band-gold.webp', {
    description: WORKSHOP_NOTES.RING,
    complex: true,
    ingredientSets: [
      gemSet('s-ruby', 'Ruby', RUBY, 'rg-fire'),
      gemSet('s-sapphire', 'Sapphire', SAPPHIRE, 'rg-cold'),
    ],
    resultGroups: [makes('rg-fire', FIRE_RING), makes('rg-cold', COLD_RING)],
  });

// ── Multi-step ──────────────────────────────────────────────────────────────

const CELLAR = [
  described(
    BARLEY,
    'Malted Barley',
    'containers/bags/sack-open-grain-tan.webp',
    'Smells like breakfast.'
  ),
  described(
    HOPS,
    'Hops',
    'consumables/plants/herb-bunch-dried-leaf-green.webp',
    'Bitter, but useful.'
  ),
  described(
    BOTTLES,
    'Empty Bottles',
    'consumables/potions/bottle-round-empty-glass.webp',
    'Rinsed. Mostly.'
  ),
  described(
    WORT,
    'Barrel of Wort',
    'containers/barrels/barrel-open-brown-red.webp',
    'Sweet, sticky and not beer yet.'
  ),
  described(
    YOUNG_ALE,
    'Barrel of Ale',
    'containers/barrels/barrel-oak-banded-tan.webp',
    'It stopped bubbling. Probably ready.'
  ),
  described(
    ALE,
    'Bottled Ale',
    'consumables/drinks/alcohol-beer-stein-wooden-metal-brown.webp',
    'Worth the wait.'
  ),
];
const stage = (id, name, needs, componentId, extra = {}) => ({
  id,
  name,
  ingredientSets: [simpleSet(`${id}-s`, needs)],
  resultGroups: [makes(`${id}-r`, componentId, extra.quantity)],
  ...(extra.days && { timeRequirement: { days: extra.days } }),
});
const brewAle = (system) =>
  recipe(
    'tutorial-r-ale',
    'Brew Ale',
    system,
    'consumables/drinks/alcohol-beer-stein-wooden-metal-brown.webp',
    {
      description: WORKSHOP_NOTES.ALE,
      complex: true,
      steps: [
        stage('st-boil', 'Boil the wort', { [BARLEY]: 2, [HOPS]: 1 }, WORT),
        stage('st-ferment', 'Let it ferment', { [WORT]: 1 }, YOUNG_ALE, { days: 3 }),
        stage('st-bottle', 'Bottle it', { [YOUNG_ALE]: 1, [BOTTLES]: 6 }, ALE, { quantity: 6 }),
      ],
    }
  );

// ── Iterative ───────────────────────────────────────────────────────────────

const FORGE = [
  described(
    STEEL,
    'Black Iron Ingot',
    'commodities/metal/ingot-worn-iron.webp',
    'Fell out of the sky. Still cold.'
  ),
  described(
    MASTERWORK,
    'Masterwork Ebonblade',
    'weapons/swords/sword-guard-flanged-purple.webp',
    'It hums when something is about to die.'
  ),
  described(
    EBONBLADE,
    'Ebonblade',
    'weapons/swords/sword-guard-worn.webp',
    'Dark, heavy and only slightly cursed.'
  ),
  described(
    SHATTERED,
    'Shattered Blade',
    'commodities/metal/fragments-sword-steel.webp',
    'All the edges, none of the sword.'
  ),
];
const hammerCheck = ([miss, hit]) => ({
  enabled: true,
  consumption: { consumeIngredientsOnFail: true, breakToolsOnFail: false },
  failureResultPolicy: 'never',
  routed: {
    type: 'fixed',
    rollFormula: '1d20',
    fixedOutcomes: [
      { id: 'tut-glance', name: miss, success: false, breakTools: false, start: 1, end: 9 },
      { id: 'tut-true', name: hit, success: true, breakTools: false, start: 10, end: 20 },
    ],
  },
});
const gain = (id, counterId, amount, when = {}) => ({
  id,
  when: { combine: 'all', ...when },
  target: { kind: 'counter', counterId },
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
/**
 * Three sessions banked, and another each day. A blow costs Heat and one of the few the iron can
 * take, so the player spends sessions on both and the rolls add up to a Shape.
 */
const LEGEND_LIBRARY = {
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [
    { id: 'heat', label: 'Heat', limit: 'none' },
    { id: 'shape', label: 'Shape', limit: 'none' },
    { id: 'blows', label: 'Blows left', limit: 'none' },
  ],
  actions: [
    action('stoke', 'Stoke the forge', 'fas fa-fire', {
      description: WORKSHOP_NOTES.STOKE,
      effects: [gain('warm', 'heat', '3')],
    }),
    action('hammer', 'Hammer the blade', 'fas fa-hammer', {
      description: WORKSHOP_NOTES.HAMMER,
      costs: [
        { id: 'cool', counterId: 'heat', amount: '1', needsEnough: true },
        { id: 'strike', counterId: 'blows', amount: '1', needsEnough: true },
      ],
      check: 'roll',
      effects: [gain('draw', 'shape', '1', { success: true })],
    }),
  ],
  sessionSupply: {
    mode: 'time',
    start: 3,
    every: 1,
    unit: 'days',
    bankLimited: true,
    bankLimit: 3,
  },
};
const EBON_ICON = 'weapons/swords/sword-guard-flanged-purple.webp';
const counterRule = (counterId, op, value) => ({ source: 'counter', counterId, op, value });
/** One ending: what it is called, what it makes, and the line that picks it. */
const ending = (id, name, componentId, end, rules = []) => ({
  ...makes(id, componentId),
  name,
  producedWhen: [{ end, rules }],
});
const craftEbonblade = (system) =>
  recipe('tutorial-r-ebonblade', 'Craft an Ebonblade', system, EBON_ICON, {
    description: WORKSHOP_NOTES.LEGEND,
    ingredientSets: [simpleSet('s1', { [STEEL]: 3 })],
    resultGroups: [
      ending('rg-best', 'Masterwork', MASTERWORK, 'success', [counterRule('shape', '>=', 3)]),
      ending('rg-plain', 'Ebonblade', EBONBLADE, 'success', [counterRule('shape', '>=', 2)]),
      ending('rg-worst', 'Shattered', SHATTERED, 'failure'),
    ],
    iterative: {
      counters: [
        { counterId: 'heat', start: 0, visible: true },
        { counterId: 'shape', start: 0, visible: true, target: 3 },
        { counterId: 'blows', start: 4, visible: true },
      ],
      step: {
        actions: { mode: 'all', actionIds: [] },
        hiddenCounterIds: [],
        lockedCounterIds: [],
        success: [counterRule('blows', '<=', 0), counterRule('shape', '>=', 2)],
        failure: [counterRule('blows', '<=', 0)],
      },
    },
  });

// ── Shopping list ───────────────────────────────────────────────────────────

const PANTRY = [
  described(FLOUR, 'Flour', 'consumables/grains/sack-rice-flour-brown.webp', 'It gets everywhere.'),
  described(BUTTER, 'Butter', 'consumables/food/cheese-cube-gold.webp', 'Never enough of it.'),
  described(BOAR, 'Boar Meat', 'consumables/meat/round-steak-fat-brown.webp', 'It charged first.'),
  described(EGGS, 'Eggs', 'consumables/eggs/eggs-white.webp', 'Handle with care.'),
  described(HONEY, 'Honey', 'consumables/food/honey-beehive-brown.webp', 'Ask the bees nicely.'),
  described(
    DOUGH,
    'Pie Dough',
    'consumables/grains/bread-loaf-boule-tan.webp',
    'Rolled out, folded up, ready to go.'
  ),
  described(
    PIE,
    'Boar Pie',
    'consumables/food/bowl-ribs-meat-rice-mash-brown-white.webp',
    'Feeds four, or one barbarian.'
  ),
  described(
    CAKE,
    'Honey Cake',
    'consumables/grains/bread-loaf-boule-rustic-brown.webp',
    'Gone within minutes, every time.'
  ),
];
const CLAY_OVEN = {
  id: OVEN,
  name: 'Travelling Oven',
  description: 'Heavy, hot and worth every step.',
  componentId: null,
  registeredItemUuid: `Item.${OVEN}`,
  originItemUuid: `Item.${OVEN}`,
  img: `${ICON_BASE}/tools/cooking/oven-stone-grey.webp`,
  aliasItemUuids: [],
};
const dish =
  (system) =>
  (id, name, icon, description, needs, makesId, extra = {}) =>
    recipe(`tutorial-r-${id}`, name, system, icon, {
      description,
      ingredientSets: [simpleSet('s1', needs)],
      resultGroups: [makes('rg', makesId, extra.quantity)],
      toolIds: extra.toolIds ?? [],
    });
const menu = (system) => {
  const add = dish(system);
  return [
    add(
      'dough',
      'Roll Pie Dough',
      'consumables/grains/bread-loaf-boule-tan.webp',
      'Flour, butter and patience.',
      { [FLOUR]: 2, [BUTTER]: 1 },
      DOUGH,
      { quantity: 2 }
    ),
    add(
      'pie',
      'Bake a Boar Pie',
      'consumables/food/bowl-ribs-meat-rice-mash-brown-white.webp',
      'Open a window.',
      { [BOAR]: 1, [DOUGH]: 1 },
      PIE
    ),
    add(
      'cake',
      'Bake a Honey Cake',
      'consumables/grains/bread-loaf-boule-rustic-brown.webp',
      'Hide it once it’s out of the oven.',
      { [FLOUR]: 1, [EGGS]: 2, [HONEY]: 1 },
      CAKE,
      { toolIds: [OVEN] }
    ),
  ];
};

/**
 * @param {object} kit What `tutorialWorld.js` shares.
 * @param {(config: object) => object} kit.simpleSystem One lesson's crafting system.
 * @returns {Record<string, object>} The states, by name.
 */
export function workshopStates({ simpleSystem }) {
  const system = (id, name, description, icon, components, config = {}) =>
    simpleSystem({ id, name, description, img: `${ICON_BASE}/${icon}`, components, ...config });
  const state = (config, recipes, pack, extra = {}) => ({
    systems: [config],
    recipes,
    components: config.components,
    pack,
    ...extra,
  });
  const harvesting = (ready, config = {}) =>
    system(
      'tutorial-harvesting',
      'Monster Harvesting',
      'Waste not, want not, wash after.',
      'commodities/claws/claws-bear-brown-white.webp',
      carcass(ready),
      { features: { salvage: true }, salvageCraftingCheck: PROGRESSIVE_CHECK, ...config }
    );
  const goldsmith = (priced, config = {}) =>
    system(
      'tutorial-goldsmith',
      'Goldsmithing',
      'Small, shiny and hard to pick up once dropped.',
      'commodities/metal/ingot-gold.webp',
      trinkets(priced),
      { craftingCheck: PROGRESSIVE_CHECK, ...config }
    );
  const jewellery = (config = {}) =>
    system(
      'tutorial-jewellery',
      'Jewelcraft',
      'Small, shiny and hard to pick up once dropped.',
      'commodities/gems/gem-faceted-radiant-red.webp',
      JEWELS,
      config
    );
  const brewery = (multiStepRecipes) =>
    system(
      'tutorial-brewing',
      'Brewing',
      'The one craft everybody wants to help with.',
      'containers/barrels/barrel-oak-banded-tan.webp',
      CELLAR,
      { features: { multiStepRecipes } }
    );
  const forge = (config = {}) =>
    system(
      'tutorial-smithing',
      'Smithing',
      'Mostly hitting things until they’re useful.',
      'tools/smithing/anvil.webp',
      FORGE,
      { craftingCheck: hammerCheck(['Failure', 'Success']), ...config }
    );
  const kitchen = system(
    'tutorial-kitchen',
    'Feast Cookery',
    'An army marches on its stomach. So does a party.',
    'consumables/grains/bread-loaf-boule-rustic-brown.webp',
    PANTRY,
    { tools: [CLAY_OVEN] }
  );
  const grain = { [BARLEY]: 4, [HOPS]: 2, [BOTTLES]: 6 };

  return {
    // Gold and sapphires for two goes, and two finished pieces waiting for parts.
    goldsmith: state(
      goldsmith(true, { resolutionMode: 'progressive' }),
      [makeParts('tutorial-goldsmith'), ...finishedPieces('tutorial-goldsmith')],
      { [GOLD]: 2, [ROUGH]: 2 }
    ),
    // The same bench before the GM says what each part costs, or how it is made.
    unpriced: state(goldsmith(false), [], {}),
    // Two wyverns to cut up, so the first one's result stays on screen beside the second.
    wyvern: state(harvesting(true, { salvageResolutionMode: 'progressive' }), [], { [WYVERN]: 2 }),
    // The same wyvern before the GM says what is worth keeping.
    unharvested: state(harvesting(false), [], {}),
    // One ring recipe, and a gem to choose.
    gems: state(
      jewellery({ resolutionMode: 'routedByIngredients' }),
      [setRing('tutorial-jewellery')],
      { [BAND]: 2, [RUBY]: 1, [SAPPHIRE]: 1 }
    ),
    // The gems, with no recipe and the mode still to pick.
    unset: state(jewellery(), [], {}),
    // An ale that takes three steps and three days.
    brewery: state(brewery(true), [brewAle('tutorial-brewing')], grain),
    // The same cellar before the GM turns on recipes with steps.
    unbrewed: state(brewery(false), [], grain),
    // A sword worked a session at a time, as good as its Shape when the blows run out.
    legend: state(
      forge({
        resolutionMode: 'iterative',
        iterative: LEGEND_LIBRARY,
        craftingCheck: hammerCheck(['Glancing blow', 'Good strike']),
      }),
      [craftEbonblade('tutorial-smithing')],
      { [STEEL]: 3 }
    ),
    // The forge before the GM has said how work is done there.
    unforgedLegend: state(forge(), [], {}),
    // A feast planned on a half-empty pantry.
    feast: state(
      kitchen,
      menu('tutorial-kitchen'),
      { [FLOUR]: 3, [BUTTER]: 1, [BOAR]: 2, [EGGS]: 4 },
      { tools: [CLAY_OVEN] }
    ),
  };
}
