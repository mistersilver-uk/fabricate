/**
 * The states of the tutorials about choices: a torch that burns oil, or pitch and rag together, and
 * a dragon's chest whose treasure the player picks or the dice do.
 */
import { component, ICON_BASE, recipe, simpleSet } from '../world/labContent.js';

/** What the GM types on camera, and the player then reads. */
export const CHOICE_NOTES = Object.freeze({
  TORCH: 'Wrap it, soak it, light it. Point it at the noise.',
  CHEST: 'Take one thing, quickly. The lid bites.',
});

const BRANCH = 'tut-branch';
const OIL = 'tut-oil';
const PITCH = 'tut-pitch';
const RAG = 'tut-rag';
const TORCH = 'tut-torch';
const CHEST = 'tut-dragon-chest';
const KEY = 'tut-dragon-key';
const BLADE = 'tut-dragonbane';
const SHIELD = 'tut-dragon-shield';
const RUBY = 'tut-dragon-ruby';

const described = (id, name, icon, description) => component(id, name, icon, { description });

const KINDLING = [
  described(BRANCH, 'Branch', 'commodities/wood/kindling-stick-brown.webp', 'Stout, dry, no owls.'),
  described(
    OIL,
    'Flask of Oil',
    'consumables/potions/bottle-round-corked-yellow.webp',
    'Burns well. Throws even better.'
  ),
  described(
    PITCH,
    'Pot of Pitch',
    'commodities/materials/powder-black.webp',
    'Sticks to everything, for ever.'
  ),
  described(
    RAG,
    'Rag',
    'commodities/cloth/cloth-bolt-tan.webp',
    'Used to be a cleric’s best robe.'
  ),
  described(
    TORCH,
    'Torch',
    'sundries/lights/torch-brown-lit.webp',
    'Keeps the dark back. Tells it where you are.'
  ),
];

const HOARD = [
  described(
    CHEST,
    'Dragon’s Chest',
    'containers/chest/chest-reinforced-steel-red.webp',
    'Heavy, warm and very well guarded.'
  ),
  described(KEY, 'Dragon’s Key', 'sundries/misc/key-gold.webp', 'She was asleep on it.'),
  described(
    BLADE,
    'Dragonbane',
    'weapons/swords/greatsword-crossguard-flanged-red.webp',
    'No wonder she hid it.'
  ),
  described(
    SHIELD,
    'Scaleguard Shield',
    'equipment/shield/heater-steel-gold.webp',
    'Fireproof. The last owner checked.'
  ),
  described(
    RUBY,
    'Dragon’s Ruby',
    'commodities/gems/gem-faceted-radiant-red.webp',
    'The size of a goose egg.'
  ),
];

const needs = (componentId) => ({ componentId, quantity: 1 });

const makeTorch = (system) => {
  const set = simpleSet('s1', { [BRANCH]: 1 });
  const fuel = { id: 's1-fuel', options: [needs(OIL), { allOf: [needs(PITCH), needs(RAG)] }] };
  return recipe(
    'tutorial-r-torch',
    'Make a Torch',
    system,
    'sundries/lights/torch-brown-lit.webp',
    {
      description: CHOICE_NOTES.TORCH,
      ingredientSets: [{ ...set, ingredientGroups: [...set.ingredientGroups, fuel] }],
      resultGroups: [
        { id: 'rg', name: 'Torch', results: [{ id: 'rg-1', componentId: TORCH, quantity: 1 }] },
      ],
    }
  );
};

/** The blade, the shield, or the ruby and its gold, picked by the player or by a roll. */
const treasures = (rolled) => {
  const range = (from, to) => (rolled ? { selectionRange: { from, to } } : {});
  return {
    id: 'hoard',
    chooser: rolled ? 'rolled' : 'playerChooses',
    awardStrategy: 'anyOne',
    ...(rolled && { selectionFormula: '1d6' }),
    componentId: '',
    quantity: 1,
    alternatives: [
      { id: 'hoard-blade', componentId: BLADE, quantity: 1, ...range(6, 6) },
      { id: 'hoard-shield', componentId: SHIELD, quantity: 1, ...range(4, 5) },
      {
        id: 'hoard-riches',
        allOf: [
          { id: 'hoard-ruby', componentId: RUBY, quantity: 1 },
          { id: 'hoard-gold', kind: 'currency', unit: 'gp', quantity: 50 },
        ],
        ...range(1, 3),
      },
    ],
  };
};

const unlockChest = (system, rolled) =>
  recipe(
    'tutorial-r-chest',
    'Unlock the Dragon’s Chest',
    system,
    'containers/chest/chest-reinforced-steel-red.webp',
    {
      description: CHOICE_NOTES.CHEST,
      ingredientSets: [simpleSet('s1', { [CHEST]: 1, [KEY]: 1 })],
      resultGroups: [{ id: 'rg', name: 'Treasure', results: [treasures(rolled)] }],
    }
  );

/**
 * @param {object} kit What `tutorialWorld.js` shares.
 * @param {(config: object) => object} kit.simpleSystem One lesson's crafting system.
 * @returns {Record<string, object>} The states, by name.
 */
export function choiceStates({ simpleSystem }) {
  const state = (config, recipes, pack) => ({
    systems: [config],
    recipes,
    components: config.components,
    pack,
  });
  const survival = simpleSystem({
    id: 'tutorial-survival',
    name: 'Dungeon Survival',
    description: 'For places the sun gave up on.',
    img: `${ICON_BASE}/sundries/lights/torch-brown.webp`,
    components: KINDLING,
  });
  const hoard = simpleSystem({
    id: 'tutorial-hoard',
    name: 'Dragon Hoards',
    description: 'What the dragon had, and who has it now.',
    img: `${ICON_BASE}/containers/chest/chest-reinforced-steel-red.webp`,
    components: HOARD,
  });
  return {
    // Fuel for two torches, one of each kind.
    torches: state(survival, [makeTorch(survival.id)], {
      [BRANCH]: 2,
      [OIL]: 1,
      [PITCH]: 1,
      [RAG]: 1,
    }),
    // The same items to build with, before the GM writes the recipe.
    unprepared: state(survival, [], {}),
    // A chest whose treasure waits for the player's pick.
    hoard: state(hoard, [unlockChest(hoard.id, false)], { [CHEST]: 1, [KEY]: 1 }),
    // The same chest, with the treasure left to a roll.
    rolledHoard: state(hoard, [unlockChest(hoard.id, true)], { [CHEST]: 1, [KEY]: 1 }),
    // The chest before the GM decides what is in it.
    unguarded: state(hoard, [], {}),
  };
}
