/** The shared export sources: each world slice read from its store, and empty when one is absent. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildSystemExport, readExportSources } from '../../src/systems/exportSources.js';

const store = (value) => ({ get: () => value });

test('every slice reads from its own store', () => {
  const environments = [{ id: 'env' }];
  const sources = readExportSources({
    environments: { list: () => environments },
    gatheringConfig: { systems: {} },
    currency: store({ units: [] }),
    realms: store({ realms: [] }),
    characterLibraries: store({ prerequisites: [] }),
    componentScope: store({ entities: [1] }),
    essenceScope: store({ entities: [2] }),
    toolScope: store({ entities: [3] }),
  });
  assert.deepEqual(sources, {
    gatheringEnvironments: environments,
    gatheringConfig: { systems: {} },
    currencyConfig: { units: [] },
    travelConfig: { realms: [] },
    characterLibraries: { prerequisites: [] },
    componentScope: { entities: [1] },
    essenceScope: { entities: [2] },
    toolScope: { entities: [3] },
  });
});

test('an absent store or setting reads empty', () => {
  const sources = readExportSources({ currency: store(null) });
  assert.deepEqual(sources, {
    gatheringEnvironments: [],
    gatheringConfig: {},
    currencyConfig: {},
    travelConfig: {},
    characterLibraries: {},
    componentScope: {},
    essenceScope: {},
    toolScope: {},
  });
});

test('the export carries the system recipes and the version it is given', () => {
  const recipe = { toJSON: () => ({ id: 'r1', craftingSystemId: 'sys' }) };
  const recipeManager = {
    getRecipes: ({ craftingSystemId }) => (craftingSystemId === 'sys' ? [recipe] : []),
  };
  const system = { id: 'sys', name: 'System', components: [] };
  const { payload, recipes } = buildSystemExport(system, {
    recipeManager,
    version: '7.7.7',
    sources: readExportSources({}),
  });
  assert.deepEqual(recipes, [recipe.toJSON()]);
  assert.equal(payload.fabricateVersion, '7.7.7');
  assert.equal(payload.system.id, 'sys');
});
