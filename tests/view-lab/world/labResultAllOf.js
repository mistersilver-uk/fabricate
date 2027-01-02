/**
 * `reward-group-all-of`: Bend Horseshoe's outputs also draw one reward by a d6 roll, a smith's kit
 * of two iron ingots and the guild bounty on 1-3, else one ingot, under a Smithing that takes part
 * in currency. The player's outputs, the editor's All-of member and the recipe library's
 * Produces row each draw the kit as one entry. `reward-group-direct` and `reward-group-tiers`: the
 * Journal's Wax a Hemp Cord and Whet a Keen Edge also leave a pick of one of two of their own
 * materials, so the Journal's direct and tiered yield previews each draw a group.
 */
import { journalPrototypeRecipeId } from './labJournalPrototype.js';
import { recipeAndSystem } from './labRecipeLookup.js';

function seedRewardGroupAllOf(content) {
  const { recipe, system } = recipeAndSystem(content, 'sm-r-horseshoe', 'reward-group-all-of');
  system.requirements = { ...system.requirements, currency: { enabled: true } };
  recipe.resultGroups[0].results.push({
    id: 'sm-r-horseshoe-kit-draw',
    chooser: 'rolled',
    selectionFormula: '1d6',
    alternatives: [
      {
        id: 'kit',
        allOf: [
          { id: 'kit-ingot', componentId: 'sm-iron-ingot', quantity: 2 },
          { id: 'kit-bounty', kind: 'currency', unit: 'gp', quantity: 12, label: 'Guild bounty' },
        ],
        selectionRange: { from: 1, to: 3 },
      },
      {
        id: 'ingot',
        componentId: 'sm-iron-ingot',
        quantity: 1,
        selectionRange: { from: 4, to: 6 },
      },
    ],
  });
}

/** The Journal prototype recipe `key`'s first result set gains a pick of one of its `PICKS`. */
const journalPick = (key) => (content) => {
  const recipe = content.recipes.find((entry) => entry.id === journalPrototypeRecipeId(key));
  const [first] = recipe?.resultGroups ?? [];
  first?.results.push({
    id: `jp-${key}-pick`,
    alternatives: PICKS[key].map((id, index) => ({
      id: `pick-${id}`,
      componentId: `jp-${id}`,
      quantity: index + 1,
    })),
  });
};
const PICKS = Object.freeze({ cord: ['hemp_cord', 'beeswax'], edge: ['whetstone', 'linseed_oil'] });

/** `reward-sole-choose-one` and `reward-sole-up-to`: Bend Horseshoe's only result is a pick the player makes. */
const soleChoice = (strategy) => (content) => {
  const { recipe } = recipeAndSystem(content, 'sm-r-horseshoe', `reward-sole-${strategy}`);
  recipe.resultGroups[0].results = [
    {
      id: 'sm-r-horseshoe-sole',
      ...(strategy === 'upTo' && { awardStrategy: 'upTo', awardCount: 2 }),
      alternatives: [
        { id: 'sole-ingot', componentId: 'sm-iron-ingot', quantity: 1 },
        { id: 'sole-coal', componentId: 'sm-coal', quantity: 2 },
        { id: 'sole-whetstone', componentId: 'sm-whetstone', quantity: 1 },
      ],
    },
  ];
};

/** `routed-tier-choices`: the Runeblade's masterwork tier pays a result and a pick of one of a
 *  bar or an All-of pair, and its standard tier is a pick of up to two and nothing else. */
function seedRoutedTierChoices(content) {
  const { recipe } = recipeAndSystem(content, 'rw-r-blade', 'routed-tier-choices');
  const [masterwork, standard] = recipe.resultGroups;
  masterwork.results.push({
    id: 'rw-master-pick',
    alternatives: [
      { id: 'pick-bar', componentId: 'rw-bar', quantity: 1 },
      {
        id: 'pick-pair',
        allOf: [
          { id: 'pair-bar', componentId: 'rw-bar', quantity: 2 },
          { id: 'pair-chalk', componentId: 'rw-chalk', quantity: 1 },
        ],
      },
    ],
  });
  standard.results = [
    {
      id: 'rw-standard-pick',
      awardStrategy: 'upTo',
      awardCount: 2,
      alternatives: [
        { id: 'pick-bar', componentId: 'rw-bar', quantity: 1 },
        { id: 'pick-chalk', componentId: 'rw-chalk', quantity: 1 },
      ],
    },
  ];
}

export const ALL_OF_RESULT_ROW_STATES = Object.freeze({
  'reward-sole-choose-one': soleChoice('anyOne'),
  'reward-sole-up-to': soleChoice('upTo'),
  'routed-tier-choices': seedRoutedTierChoices,
  'reward-group-all-of': seedRewardGroupAllOf,
  'reward-group-direct': journalPick('cord'),
  'reward-group-tiers': journalPick('edge'),
});
