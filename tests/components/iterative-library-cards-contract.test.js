/** `SessionsView` supplies every prop of the five library cards, and no card reads `route` (issue 3168). */
import { describe } from 'node:test';

import { defineStructureContract } from '../helpers/structureContract.js';

const DIR = 'src/ui/svelte/apps/manager/iterative';
const VIEW = `${DIR}/SessionsView.svelte`;
const CARDS = [
  ['CircumstancesCard', `${DIR}/CircumstancesCard.svelte`, ['Twister']],
  ['EverySessionSection', `${DIR}/EverySessionSection.svelte`, []],
  ['WorkpieceStatusesSection', `${DIR}/WorkpieceStatusesSection.svelte`, []],
  ['ActionAdjustmentsSection', `${DIR}/sessions/ActionAdjustmentsSection.svelte`, []],
  ['RecipeValuesSection', `${DIR}/sessions/RecipeValuesSection.svelte`, []],
];

describe('the Sessions library cards take narrow props', () => {
  for (const [component, file, exempt] of CARDS) {
    defineStructureContract(`SessionsView supplies every prop <${component}> declares`, VIEW, {
      suppliesProps: [{ component, file, exempt }],
    });
    defineStructureContract(`${component} neither declares nor reads route`, file, {
      namesNo: ['route'],
    });
  }
});
