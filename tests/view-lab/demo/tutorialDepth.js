/**
 * The states of the tutorials' second wave: resolution modes, gathering, essences, knowledge and
 * tools. `tutorialWorld.js` hands over the pieces it shares and mixes these states into its own.
 */
import { ITERATIVE_LIBRARY_VERSION } from '../../../src/systems/normalize/iterativeLibrary.js';
import { component, ICON_BASE, recipe, simpleSet } from '../world/labContent.js';

/** What the GM types on camera, and the player then reads. */
export const FORAGE_NOTE = 'Take a basket. Don’t lick anything.';
export const WASPS_NOTE = 'That was not a mushroom.';
export const FIREBOMB_NOTE = 'Anything hot, in a flask, at arm’s length.';
export const MEND_NOTE = 'New rivets, some steel and an apology.';
export const WOODS_NOTE = 'It’s mostly the wind. Mostly.';

const STEEL = 'tut-steel';
const HORSESHOES = 'tut-horseshoes';
const BROKEN = 'tut-broken-hammer';
const HAMMER = 'tut-hammer';
const SILVER = 'tut-silver';
const DAGGER = 'tut-new-dagger';
const SILVERED = 'tut-silvered-dagger';
const OWLBEAR = 'tut-owlbear';
const FEATHERS = 'tut-owlbear-feathers';
const CLAWS = 'tut-owlbear-claws';
const HEART = 'tut-owlbear-heart';
const NAMED_SWORD = 'tut-named-sword';
const MUSHROOM = 'tut-mushroom';
const TOADSTOOL = 'tut-toadstool';
const MOONCAP = 'tut-mooncap';
const COAL = 'tut-coal';
const EMBER_ROOT = 'tut-ember-root';
const BRIMSTONE = 'tut-brimstone';
const FLASK = 'tut-flask';
const FIREBOMB = 'tut-firebomb';

const INGOT = 'commodities/metal/ingot-steel.webp';
const steel = component(STEEL, 'Steel Ingot', INGOT, {
  description: 'Good steel, ready to be something else.',
});
/** One result set of single items. */
const makes = (componentId, quantity = 1) => [
  { id: 'rg', name: 'Result', results: [{ componentId, quantity }] },
];

// ── Resolution modes ────────────────────────────────────────────────────────

const METALS = [
  steel,
  component(SILVER, 'Silver Ingot', 'commodities/metal/ingot-silver.webp', {
    description: 'Soft, shiny and bad news for werewolves.',
  }),
  component(DAGGER, 'Dagger', 'weapons/daggers/dagger-straight-thin-black.webp', {
    description: 'The pointy end goes in the other person.',
  }),
  component(SILVERED, 'Silvered Dagger', 'weapons/daggers/dagger-black.webp', {
    description: 'For the sort of problem that howls.',
  }),
];
/** One recipe whose metal picks the blade. */
const metalSet = (id, name, componentId, resultGroupId) => ({
  ...simpleSet(id, { [componentId]: 1 }),
  name,
  resultGroupId,
});
const forgeDagger = (system) =>
  recipe(
    'tutorial-r-dagger',
    'Forge Dagger',
    system,
    'weapons/daggers/dagger-straight-thin-black.webp',
    {
      description: 'Same hammer, same hands. The metal decides.',
      complex: true,
      ingredientSets: [
        metalSet('s-steel', 'Steel', STEEL, 'rg-steel'),
        metalSet('s-silver', 'Silver', SILVER, 'rg-silver'),
      ],
      resultGroups: [
        { ...makes(DAGGER)[0], id: 'rg-steel', name: 'Dagger' },
        { ...makes(SILVERED)[0], id: 'rg-silver', name: 'Silvered Dagger' },
      ],
    }
  );

/** Difficulty is what each part costs from the roll, so a better roll gets further down the list. */
const TROPHIES = [
  component(OWLBEAR, 'Owlbear Carcass', 'commodities/leather/fur-pelt-brown.webp', {
    description: 'It started it.',
  }),
  component(FEATHERS, 'Owlbear Feathers', 'commodities/materials/feathers-brown.webp', {
    description: 'They are everywhere now.',
    difficulty: 4,
  }),
  component(CLAWS, 'Owlbear Claws', 'commodities/claws/claws-bear-brown-white.webp', {
    description: 'Still sharp. Mind your fingers.',
    difficulty: 6,
  }),
  component(HEART, 'Owlbear Heart', 'commodities/biological/organ-heart-red.webp', {
    description: 'Alchemists pay well for one in good condition.',
    difficulty: 8,
  }),
];
const SKINNING_CHECK = {
  enabled: true,
  consumption: { consumeIngredientsOnFail: true, breakToolsOnFail: false },
  failureResultPolicy: 'never',
  progressive: { rollFormula: '1d20', stageAdvanceOnSuccess: 1 },
};
const harvestOwlbear = (system) =>
  recipe(
    'tutorial-r-owlbear',
    'Harvest an Owlbear',
    system,
    'commodities/claws/claw-bear-brown.webp',
    {
      description: 'Careful work gets you further in.',
      ingredientSets: [simpleSet('s1', { [OWLBEAR]: 1 })],
      resultGroups: [
        {
          id: 'rg',
          name: 'Parts',
          results: [FEATHERS, CLAWS, HEART].map((componentId) => ({ componentId, quantity: 1 })),
        },
      ],
    }
  );

const always = { combine: 'all', rules: [] };
const change = (id, counterId, amount) => ({
  id,
  when: { combine: 'all' },
  target: { kind: 'counter', counterId },
  op: 'add',
  amount,
});
const action = (id, label, icon, extra) => ({
  id,
  label,
  icon,
  categories: [],
  usesSession: false,
  availability: always,
  costs: [],
  check: 'none',
  effects: [],
  ...extra,
});
/** Two counters and two actions: heat the steel, then spend the heat shaping it. */
const FORGE_LIBRARY = {
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [
    { id: 'shape', label: 'Shape', limit: 'global', min: 0, max: 4 },
    { id: 'heat', label: 'Heat', limit: 'global', min: 0, max: 5 },
  ],
  actions: [
    action('stoke', 'Stoke the forge', 'fas fa-fire', {
      description: 'More heat.',
      effects: [change('warm', 'heat', '2')],
    }),
    action('hammer', 'Hammer', 'fas fa-hammer', {
      description: 'Costs 1 Heat, adds 1 Shape.',
      costs: [{ id: 'cool', counterId: 'heat', amount: '1', needsEnough: true }],
      effects: [change('draw', 'shape', '1')],
    }),
  ],
};
const forgeNamedSword = (system) =>
  recipe('tutorial-r-named', 'Forge a Named Sword', system, 'weapons/swords/sword-gold-holy.webp', {
    description: 'Nobody names a sword they made in an afternoon.',
    ingredientSets: [simpleSet('s1', { [STEEL]: 2 })],
    resultGroups: [{ ...makes(NAMED_SWORD)[0], producedWhen: [{ end: 'success', rules: [] }] }],
    iterative: {
      counters: [
        { counterId: 'shape', start: 0, visible: true, target: 4 },
        { counterId: 'heat', start: 1, visible: true },
      ],
      step: {
        actions: { mode: 'all', actionIds: [] },
        hiddenCounterIds: [],
        lockedCounterIds: [],
        success: [{ source: 'counter', counterId: 'shape', op: '>=', value: 4 }],
        failure: [],
      },
    },
  });
const NAMED = component(NAMED_SWORD, 'Wren’s Folly', 'weapons/swords/sword-gold-holy.webp', {
  description: 'Four evenings, two burns and one very good sword.',
});

// ── Gathering ───────────────────────────────────────────────────────────────

const FORAGE = [
  component(MUSHROOM, 'Brown Mushroom', 'consumables/mushrooms/convex-bolete-brown.webp', {
    description: 'Probably the edible kind.',
  }),
  component(TOADSTOOL, 'Spotted Toadstool', 'consumables/mushrooms/mushroom-spotted-red.webp', {
    description: 'Everyone agrees not to eat it.',
  }),
  component(MOONCAP, 'Mooncap', 'consumables/mushrooms/umbontae-bumpy-purple.webp', {
    description: 'Glows in the dark. Alchemists pay silly money for it.',
  }),
];
const WASPS = {
  id: 'tut-event-wasps',
  name: 'Angry Wasps',
  description: WASPS_NOTE,
  img: `${ICON_BASE}/creatures/invertebrates/wasp-swarm-attack.webp`,
  enabled: true,
  dropRate: 25,
  biomes: ['forest'],
  dangerTags: ['hazardous'],
};
const drop = (componentId, dropRate, quantity = 1) => ({
  id: `row-${componentId}`,
  componentId,
  quantity,
  dropRate,
  enabled: true,
});
const FORAGE_TASK = {
  id: 'tut-task-forage',
  name: 'Forage for Mushrooms',
  description: FORAGE_NOTE,
  img: `${ICON_BASE}/consumables/mushrooms/crimini-button-brown.webp`,
  enabled: true,
  biomes: ['forest'],
  dropRows: [drop(MUSHROOM, 80), drop(TOADSTOOL, 45), drop(MOONCAP, 10)],
};
const WOODS = {
  id: 'tut-env-woods',
  name: 'Whispering Woods',
  description: WOODS_NOTE,
  enabled: true,
  selectionMode: 'targeted',
  compositionMode: 'automatic',
  img: `${ICON_BASE}/environment/wilderness/tree-oak.webp`,
  biomes: ['forest'],
  dangerTags: ['hazardous'],
  dangerLevel: 'hazardous',
  enabledTaskIds: [FORAGE_TASK.id],
  enabledEventIds: [WASPS.id],
};
const VOCABULARIES = {
  biomes: [
    { id: 'forest', label: 'Forest', icon: 'fas fa-tree', colorToken: '' },
    { id: 'mountain', label: 'Mountain', icon: 'fas fa-mountain', colorToken: '' },
  ],
  danger: ['safe', 'hazardous', 'unsafe', 'extreme'],
  weather: [{ id: 'clear', label: 'Clear', icon: 'fas fa-sun', colorToken: '' }],
  timeOfDay: [{ id: 'day', label: 'Day', icon: 'fas fa-sun', colorToken: '' }],
};
/** Every drop the roll reaches is found, and an event is a story beat, not a failure. */
const GATHERING_RULES = {
  rewardSelectionMode: 'allDrops',
  rewardLimit: 1,
  eventSelectionMode: 'allDrops',
  eventLimit: 1,
  eventPolicy: 'successWithEvent',
  revealPolicy: 'onSuccess',
  revealScope: 'party',
  eventVisibility: 'full',
};

// ── Essences ────────────────────────────────────────────────────────────────

const FIRE = {
  id: 'tut-fire',
  name: 'Fire',
  description: 'Best kept in a bottle.',
  icon: 'fas fa-fire',
  colorToken: 'peach',
};
/** What burns, and how much Fire each carries once the GM has said so. */
const kindling = (lit) => {
  const fire = (amount) => (lit ? { essences: { [FIRE.id]: amount } } : {});
  return [
    component(COAL, 'Lump of Coal', 'commodities/stone/ore-chunk-iron-black.webp', {
      description: 'What good children get in a mining town.',
      ...fire(1),
    }),
    component(EMBER_ROOT, 'Ember Root', 'consumables/vegetable/root-brown-orange.webp', {
      description: 'Hot enough to blister a careless thumb.',
      ...fire(1),
    }),
    component(BRIMSTONE, 'Brimstone', 'commodities/materials/bowl-powder-yellow.webp', {
      description: 'Smells of eggs and bad decisions.',
      ...fire(2),
    }),
    component(FLASK, 'Glass Flask', 'consumables/potions/bottle-corked-empty.webp', {
      description: 'Empty, for now.',
    }),
    component(FIREBOMB, 'Firebomb', 'consumables/potions/bottle-bulb-corked-glowing-red.webp', {
      description: 'Throw it far, and throw it first.',
    }),
  ];
};
const mixFirebomb = (system) => {
  const flask = simpleSet('s1', { [FLASK]: 1 });
  return recipe(
    'tutorial-r-firebomb',
    'Mix Firebomb',
    system,
    'consumables/potions/bottle-bulb-corked-glowing-red.webp',
    {
      description: FIREBOMB_NOTE,
      ingredientSets: [
        {
          ...flask,
          ingredientGroups: [
            ...flask.ingredientGroups,
            {
              id: 's1-fire',
              options: [{ match: { type: 'essence', essenceId: FIRE.id, amount: 3 } }],
            },
          ],
        },
      ],
      resultGroups: makes(FIREBOMB),
    }
  );
};

// ── Tools ───────────────────────────────────────────────────────────────────

const SMITHY = [
  steel,
  component(HORSESHOES, 'Horseshoes', 'tools/smithing/horseshoe-steel-grey.webp', {
    description: 'Four of them. The horse has opinions.',
  }),
  component(BROKEN, 'Broken Hammer', 'tools/hand/hammer-and-nail.webp', {
    description: 'It was like that when Wren got it.',
  }),
];
const hammer = {
  id: HAMMER,
  name: 'Old Hammer',
  description: 'Lent by a smith who wants it back.',
  componentId: null,
  registeredItemUuid: `Item.${HAMMER}`,
  originItemUuid: `Item.${HAMMER}`,
  img: `${ICON_BASE}/tools/hand/hammer-simple-wood.webp`,
  aliasItemUuids: [],
  breakage: { mode: 'limitedUses', maxUses: 2 },
  onBreak: { mode: 'replaceWith', replacementComponentId: BROKEN },
};
/** The hammer as a component too, because a recipe can only make components. */
const HAMMER_PART = component(HAMMER, hammer.name, 'tools/hand/hammer-simple-wood.webp', {
  description: hammer.description,
});
const mendHammer = (system) =>
  recipe('tutorial-r-mend', 'Mend the Hammer', system, 'tools/hand/hammer-and-nail.webp', {
    description: MEND_NOTE,
    ingredientSets: [simpleSet('s1', { [BROKEN]: 1, [STEEL]: 1 })],
    resultGroups: makes(HAMMER),
  });
/** A simple roll; `breaks` adds the natural 1 that takes the hammer with it. */
const forgeCheck = (breaks) => ({
  enabled: true,
  consumption: { consumeIngredientsOnFail: true, breakToolsOnFail: breaks },
  failureResultPolicy: 'never',
  simple: {
    rollFormula: '1d20',
    thresholds: { success: 10 },
    dc: 10,
    checkBreakage: {
      triggers: breaks
        ? [
            {
              id: 'tut-snap',
              condition: {
                type: 'diceGroup',
                groupId: 0,
                aggregate: 'anyDie',
                operator: '==',
                value: 1,
              },
              outcome: 'failure',
              breakTools: true,
            },
          ]
        : [],
    },
  },
});
const forgeHorseshoes = (system, toolIds) =>
  recipe(
    'tutorial-r-horseshoes',
    'Forge Horseshoes',
    system,
    'tools/smithing/horseshoe-steel-grey.webp',
    {
      description: 'Bend, punch, repeat until lucky.',
      ingredientSets: [simpleSet('s1', { [STEEL]: 1 })],
      resultGroups: makes(HORSESHOES),
      toolIds,
    }
  );

/**
 * @param {object} kit What `tutorialWorld.js` shares.
 * @param {(config: object) => object} kit.simpleSystem One lesson's crafting system.
 * @param {Function} kit.cookeryState One cookery scene, by visibility mode, items and holdings.
 * @param {object} kit.COOKBOOK The registered cookbook.
 * @param {object} kit.CHILLI_SCROLL The registered scroll.
 * @param {object} kit.COOKERY The cookery ids.
 * @returns {Record<string, object>} The states, by name.
 */
export function depthStates({ simpleSystem, cookeryState, COOKBOOK, CHILLI_SCROLL, COOKERY }) {
  const SMITHING = 'tutorial-smithing';
  const smithy = (components, config = {}) =>
    simpleSystem({
      id: SMITHING,
      name: 'Smithing',
      description: 'Mostly hitting things until they’re useful.',
      img: `${ICON_BASE}/tools/smithing/anvil.webp`,
      components,
      ...config,
    });
  const state = (system, recipes, pack, extra = {}) => ({
    systems: [system],
    recipes,
    components: system.components,
    pack,
    ...extra,
  });

  const hunting = simpleSystem({
    id: 'tutorial-hunting',
    name: 'Monster Harvesting',
    description: 'Waste not, want not, wash after.',
    img: `${ICON_BASE}/commodities/claws/claws-bear-brown-white.webp`,
    components: TROPHIES,
    resolutionMode: 'progressive',
    craftingCheck: SKINNING_CHECK,
  });
  const foraging = (gathering) =>
    simpleSystem({
      id: 'tutorial-foraging',
      name: 'Foraging',
      description: 'Dinner grows on trees. Under them, anyway.',
      img: `${ICON_BASE}/consumables/mushrooms/convex-bolete-brown.webp`,
      components: FORAGE,
      features: { gathering },
      gatheringResolutionMode: 'd100',
    });
  const library = (tasks, events) => {
    const owned = (entry) => ({ ...entry, craftingSystemId: 'tutorial-foraging' });
    return {
      vocabularies: VOCABULARIES,
      conditions: { weather: 'clear', timeOfDay: 'day' },
      tasks: tasks.map(owned),
      events: events.map(owned),
      systems: {
        'tutorial-foraging': {
          rules: GATHERING_RULES,
          tasks: tasks.map(owned),
          events: events.map(owned),
          conditions: {
            weather: { enabled: true, current: 'clear', values: VOCABULARIES.weather },
            timeOfDay: { enabled: true, current: 'day', values: VOCABULARIES.timeOfDay },
          },
          characterModifiers: [],
        },
      },
    };
  };
  const artificery = (lit) =>
    simpleSystem({
      id: 'tutorial-firecraft',
      name: 'Firecraft',
      description: 'Things that burn, and things that should not have.',
      img: `${ICON_BASE}/magic/fire/flame-burning-campfire-orange.webp`,
      components: kindling(lit),
      essenceDefinitions: lit ? [FIRE] : [],
    });
  const carried = { [COAL]: 5, [EMBER_ROOT]: 4, [BRIMSTONE]: 2, [FLASK]: 2 };
  const BRAM = {
    id: 'tutorial-actor-bram',
    name: 'Bram Oakhand',
    img: `${ICON_BASE}/environment/people/commoner.webp`,
  };
  // Three uses, so spending one leaves some.
  const WORN_SCROLL = {
    ...CHILLI_SCROLL,
    name: 'Singed Scroll',
    caps: {
      ...CHILLI_SCROLL.caps,
      item: { limitUses: true, maxUses: 3, whenSpent: 'destroyed' },
    },
  };

  return {
    // A system with no recipes, so the GM can try every mode without losing anything.
    undecided: state(smithy([steel]), [], {}),
    // One dagger recipe whose metal picks the blade.
    metals: state(
      smithy(METALS, { resolutionMode: 'routedByIngredients' }),
      [forgeDagger(SMITHING)],
      { [STEEL]: 3, [SILVER]: 2 }
    ),
    // One carcass, and a roll that says how much of it is worth keeping.
    owlbear: state(hunting, [harvestOwlbear(hunting.id)], { [OWLBEAR]: 2 }),
    // One sword worked by stoking and hammering, not made in a click.
    namedSword: state(
      smithy([steel, NAMED], { resolutionMode: 'iterative', iterative: FORGE_LIBRARY }),
      [forgeNamedSword(SMITHING)],
      { [STEEL]: 4 }
    ),
    // A wood to forage in, for the player.
    woods: state(
      foraging(true),
      [],
      {},
      {
        environments: [{ ...WOODS, craftingSystemId: 'tutorial-foraging' }],
        gatheringConfig: library([FORAGE_TASK], [WASPS]),
      }
    ),
    // The mushrooms, with gathering still off.
    unforaged: state(foraging(false), [], {}, { gatheringConfig: library([], []) }),
    // One recipe that asks for Fire, and three things that carry it.
    kindled: state(artificery(true), [mixFirebomb('tutorial-firecraft')], carried, {
      essences: [FIRE],
    }),
    // Fire on everything that burns, and no recipe yet to use it.
    fuelled: state(artificery(true), [], carried, { essences: [FIRE] }),
    // The same things before anybody has said they burn.
    unlit: state(artificery(false), [], carried, { essences: [] }),
    // Wren took the wrong recipe from a book that teaches one, and Bram holds a scroll.
    regret: {
      ...cookeryState('knowledge', [COOKBOOK, WORN_SCROLL], { held: [{ ...COOKBOOK, taught: 1 }] }),
      learnedFrom: { [COOKERY.SOUP_RECIPE]: COOKBOOK.registeredItemUuid },
      companions: [
        {
          definition: BRAM,
          held: [{ ...WORN_SCROLL, usage: { timesUsed: 1 } }],
          learned: [COOKERY.SKEWER_RECIPE],
        },
      ],
      recipeItems: [COOKBOOK, WORN_SCROLL],
    },
    // The book free to teach again.
    forgiven: cookeryState('knowledge', [COOKBOOK], { held: [COOKBOOK] }),
    // A borrowed hammer with two jobs left in it.
    borrowed: state(
      smithy(SMITHY, { tools: [hammer] }),
      [forgeHorseshoes(SMITHING, [HAMMER])],
      { [STEEL]: 4, [HAMMER]: 1 },
      { tools: [hammer] }
    ),
    // The same hammer, with a recipe that mends what is left of it.
    mendable: state(
      smithy([...SMITHY, HAMMER_PART], { tools: [hammer] }),
      [forgeHorseshoes(SMITHING, [HAMMER]), mendHammer(SMITHING)],
      { [STEEL]: 5, [HAMMER]: 1 },
      { tools: [hammer] }
    ),
    // The hammer and its remains, before the GM writes the recipe between them.
    unmended: state(
      smithy(SMITHY, { tools: [hammer] }),
      [forgeHorseshoes(SMITHING, [HAMMER])],
      { [STEEL]: 4 },
      { tools: [hammer] }
    ),
    // A forge that rolls, before the roll can break anything.
    unrisked: state(
      smithy(SMITHY, { tools: [hammer], craftingCheck: forgeCheck(false) }),
      [forgeHorseshoes(SMITHING, [HAMMER])],
      { [STEEL]: 4 },
      { tools: [hammer] }
    ),
    // The same forge once a natural 1 breaks the hammer.
    risky: state(
      smithy(SMITHY, {
        tools: [hammer],
        toolBreakage: { authority: 'checkDriven' },
        craftingCheck: forgeCheck(true),
      }),
      [forgeHorseshoes(SMITHING, [HAMMER])],
      { [STEEL]: 4, [HAMMER]: 1 },
      { tools: [hammer] }
    ),
    // Finished recipes and two characters, before the GM decides who sees what.
    unshared: { ...cookeryState('global', [COOKBOOK]), companions: [{ definition: BRAM }] },
    // One recipe granted to Wren, and the rest to nobody.
    granted: cookeryState('restricted', [], { granted: [COOKERY.CHILLI_RECIPE] }),
    // The soup, learned from the cookbook before it went back.
    souped: cookeryState('knowledge', [COOKBOOK], { learned: [COOKERY.SOUP_RECIPE] }),
    // The cookbook where holding it is what counts: in hand, then handed back.
    holding: cookeryState('item', [COOKBOOK], { held: [COOKBOOK] }),
    handedBack: cookeryState('item', [COOKBOOK]),
    // The recipe before it needs the hammer, which is still only an Item.
    toolless: state(
      smithy(SMITHY),
      [forgeHorseshoes(SMITHING, [])],
      { [STEEL]: 4 },
      {
        items: [hammer],
      }
    ),
  };
}
