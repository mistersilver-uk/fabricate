/** The recipe issues a tiered alchemy system's result groups raise. */
import assert from 'node:assert/strict';
import test from 'node:test';

const { ResolutionModeService } = await import('../src/systems/ResolutionModeService.js');
const { RECIPE_MODE_ISSUE_CODES } = await import('../src/systems/resolutionModeIssueCodes.js');

test('a tiered alchemy recipe with no result groups is refused with the minimum-groups code', () => {
  const system = {
    id: 'alchemy-sys',
    resolutionMode: 'alchemy',
    alchemy: { checkMode: 'tiered' },
    components: [],
  };
  const service = new ResolutionModeService({ getSystem: () => system });
  const recipe = {
    id: 'r1',
    name: 'r1',
    craftingSystemId: system.id,
    ingredientSets: [{ id: 's1', ingredientGroups: [] }],
    resultGroups: [],
    getExecutionSteps: () => [],
  };

  const { issues } = service.validateRecipe(recipe);

  assert.deepEqual(
    issues.map(({ code, params }) => ({ code, params })),
    [{ code: RECIPE_MODE_ISSUE_CODES.ALCHEMY_GROUP_COUNT_MIN, params: {} }]
  );
});
