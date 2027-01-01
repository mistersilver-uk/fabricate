/** A recipe summary's time to make in minutes, the figure the library bands it by. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { projectRecipeSummary } from '../src/ui/presenters/summaryProjection.js';

const SYSTEM = Object.freeze({ id: 'system-1', name: 'Alchemical Arts', components: [] });
const VISIBLE_ACCESS = Object.freeze({ visible: true, reason: 'ok' });
const TEASER_ACCESS = Object.freeze({
  visible: true,
  reason: 'teaser',
  teaserState: { isTeaser: true, hiddenFields: ['ingredients', 'results'] },
});

const makeRecipe = (overrides = {}) => ({
  id: 'recipe-1',
  name: 'Iron Nails',
  craftingSystemId: SYSTEM.id,
  enabled: true,
  locked: false,
  ingredientSets: [],
  ...overrides,
});

describe('durationMinutes on a recipe summary', () => {
  it('states the time to make in minutes from the duration the detail reads, withheld on a teaser', () => {
    const minutes = (recipe, system = SYSTEM, access = VISIBLE_ACCESS) =>
      projectRecipeSummary({ recipe, system, access }).durationMinutes;
    const timed = makeRecipe({ timeRequirement: { hours: 1, minutes: 30 } });
    const step = (timeRequirement) => ({ id: 's', ingredientSets: [], timeRequirement });
    const cases = [
      ['an implicit recipe', timed, SYSTEM, 90],
      ['no time requirement is instant', makeRecipe(), SYSTEM, 0],
      [
        'time switched off is instant',
        timed,
        { ...SYSTEM, requirements: { time: { enabled: false } } },
        0,
      ],
      [
        'an iterative recipe has no answer',
        timed,
        { ...SYSTEM, resolutionMode: 'iterative' },
        null,
      ],
      [
        'a simple sequence sums its steps',
        makeRecipe({ steps: [step({ days: 1 }), step({ hours: 2 })] }),
        SYSTEM,
        1560,
      ],
      [
        'another sequence has no answer',
        makeRecipe({ steps: [step({ days: 1 }), step({ hours: 2 })] }),
        { ...SYSTEM, resolutionMode: 'progressive' },
        null,
      ],
    ];
    for (const [title, recipe, system, expected] of cases) {
      assert.equal(minutes(recipe, system), expected, title);
    }
    assert.equal(minutes(timed, SYSTEM, TEASER_ACCESS), null, 'a teaser never states its time');
  });
});
