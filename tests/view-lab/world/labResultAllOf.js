/**
 * `reward-group-all-of`: Bend Horseshoe's outputs also draw one reward by a d6 roll, a smith's kit
 * of two iron ingots and the guild bounty on 1-3, else one ingot, under a Smithing that takes part
 * in currency. The player's outputs, the editor's interim All-of member and the recipe library's
 * Produces row each draw the kit as one entry.
 */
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

export const ALL_OF_RESULT_ROW_STATES = Object.freeze({
  'reward-group-all-of': seedRewardGroupAllOf,
});
