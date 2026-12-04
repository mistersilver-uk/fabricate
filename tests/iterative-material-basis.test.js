/** The pure material basis and its world edge (issue 3162). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import { underFoundryGlobalTrap } from './helpers/foundryGlobalTrap.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { normalizeIterativeLibrary } = await import('../src/systems/normalize/iterativeLibrary.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { materialBasisOf } = await import('../src/systems/iterative/materialBasis.js');
const { worldMaterialBasisOf } = await import('../src/systems/iterative/worldMaterialBasis.js');

const COMPONENTS = [{ id: 'coal', name: 'Coal' }];
const UNITS = [{ id: 'gp' }];

/** Runs `body` with `game.fabricate.getCurrencyConfigStore` replaced by `store`. */
function withCurrencyStore(store, body) {
  const fabricate = globalThis.game.fabricate;
  globalThis.game.fabricate = { ...fabricate, getCurrencyConfigStore: store };
  try {
    return body();
  } finally {
    globalThis.game.fabricate = fabricate;
  }
}

const throwingStore = () => {
  throw new Error('the pure basis read the currency store');
};

describe('materialBasisOf', () => {
  it('never reads the currency store, and vouches for no unit it is not given', () => {
    const basis = withCurrencyStore(throwingStore, () => materialBasisOf({}));
    assert.deepEqual(basis, { componentIds: null, unitIds: null, currencyEnabled: false });
  });

  it('never falls back to the system components', () => {
    const basis = materialBasisOf({ components: COMPONENTS });
    assert.equal(basis.componentIds, null);
  });

  it('reads no Foundry global at all', async () => {
    const system = { requirements: { currency: { enabled: true } } };
    const basis = await underFoundryGlobalTrap('materialBasisOf', () =>
      materialBasisOf(system, { components: COMPONENTS, currencyUnits: UNITS })
    );
    assert.deepEqual(basis, {
      componentIds: new Set(['coal']),
      unitIds: new Set(['gp']),
      currencyEnabled: true,
    });
  });
});

describe('worldMaterialBasisOf', () => {
  it('falls back to the currency store and the system components', () => {
    const basis = withCurrencyStore(
      () => ({ get: () => ({ units: [{ id: 'sp' }] }) }),
      () => worldMaterialBasisOf({ components: COMPONENTS })
    );
    assert.deepEqual(basis, {
      componentIds: new Set(['coal']),
      unitIds: new Set(['sp']),
      currencyEnabled: false,
    });
  });
});

describe('readiness over an injected basis', () => {
  it('reads no Foundry global when components, units and prerequisites are given', async () => {
    const library = normalizeIterativeLibrary({
      counters: [{ id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 }],
      actions: [
        {
          id: 'stoke',
          label: 'Stoke',
          check: 'none',
          prerequisiteIds: ['trained'],
          materials: [
            {
              id: 'fuel',
              options: [
                { id: 'part', quantity: 1, match: { type: 'component', componentId: 'coal' } },
                { id: 'other', quantity: 1, match: { type: 'component', componentId: 'gone' } },
              ],
            },
          ],
        },
      ],
    });
    const system = {
      id: 'sys-it',
      name: 'Forge',
      resolutionMode: 'iterative',
      features: { multiStepRecipes: true },
      craftingCheck: { routed: {} },
      iterative: library,
    };
    const recipe = new Recipe({
      id: 'r-blade',
      name: 'Blade',
      craftingSystemId: 'sys-it',
      iterative: {
        counters: [{ counterId: 'heat', start: 2 }],
        step: {
          actions: { mode: 'only', actionIds: ['stoke'] },
          success: [{ source: 'counter', counterId: 'heat', op: '>=', value: 10 }],
        },
      },
      ingredientSets: [{ id: 'set-1', ingredientGroups: [] }],
      resultGroups: [{ id: 'g', name: 'Blade', results: [], producedWhen: [{ end: 'success' }] }],
    });
    const references = {
      components: COMPONENTS,
      currencyUnits: UNITS,
      characterPrerequisites: [{ id: 'trained' }],
    };
    const issues = await underFoundryGlobalTrap('evaluateIterativeReadiness', () =>
      evaluateIterativeReadiness(system, [recipe], references)
    );
    assert.deepEqual(issues, [
      {
        kind: 'system',
        entityKind: 'action',
        entityId: 'stoke',
        entityName: 'Stoke',
        severity: 'critical',
        blocks: undefined,
        code: 'iterativeUnknownMaterial',
        message: 'A material names a component or currency unit that does not exist.',
        nav: { view: 'system-overview' },
      },
    ]);
  });
});
