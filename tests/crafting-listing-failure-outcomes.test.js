/** The outcome list states what each failure outcome awards, exactly as the attempt resolves it. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { ResolutionModeService } from '../src/systems/ResolutionModeService.js';
import { CraftingListingBuilder } from '../src/ui/presenters/CraftingListingBuilder.js';

const COMPONENTS = [
  { id: 'sword', name: 'Longsword', img: 'sword.webp' },
  { id: 'scrap', name: 'Bent Scrap', img: 'scrap.webp' },
];
const group = (id, componentId, checkOutcomeIds) => ({
  id,
  name: id,
  checkOutcomeIds,
  results: [{ id: `${id}-row`, componentId, quantity: 1 }],
});
const ASSIGNED = [group('good', 'sword', ['solid']), group('bad', 'scrap', ['botched'])];

/** The `[names, awarded names]` of each outcome row under `policy`. */
function outcomes(resultGroups, policy) {
  const system = {
    id: 'forge',
    resolutionMode: 'routedByCheck',
    components: COMPONENTS,
    craftingCheck: {
      failureResultPolicy: policy,
      routed: {
        type: 'fixed',
        rollFormula: '1d20',
        fixedOutcomes: [
          { id: 'botched', name: 'Botched', success: false },
          { id: 'solid', name: 'Solid work', success: true },
        ],
      },
    },
  };
  const resolutionModeService = new ResolutionModeService({ getSystem: () => system });
  const builder = new CraftingListingBuilder({ resolutionModeService, localize: (key) => key });
  const recipe = { id: 'r', craftingSystemId: 'forge', ingredientSets: [], resultGroups };
  return builder
    ._buildOutcomeTiers({ recipe, system, mode: 'routedByCheck', readers: {} })
    .map(({ names, awardedResults }) => [names, awardedResults.map(({ name }) => name)]);
}

test('an assigned failure outcome lists its result set when the check lets a failure award', () => {
  for (const policy of ['perRecord', 'always']) {
    assert.deepEqual(outcomes(ASSIGNED, policy), [
      [['Botched'], ['Bent Scrap']],
      [['Solid work'], ['Longsword']],
    ]);
  }
});

test('a failure outcome awards nothing when the check never lets one, or no set is assigned', () => {
  const nothing = [
    [['Botched'], []],
    [['Solid work'], ['Longsword']],
  ];
  assert.deepEqual(outcomes(ASSIGNED, 'never'), nothing);
  assert.deepEqual(outcomes([ASSIGNED[0]], 'perRecord'), nothing);
  assert.deepEqual(outcomes([group('only', 'sword', [])], 'perRecord'), nothing);
});
