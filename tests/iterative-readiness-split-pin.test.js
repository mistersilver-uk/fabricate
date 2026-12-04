/**
 * Behaviour pin for the readiness split (issue 3162): whole readiness results, the material basis
 * and the start-blocker policy, each against literals captured before the split. Only import
 * specifiers and the `basisOf` alias may change; the expected values never do.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import { shippedString } from './helpers/manager/managerLocalization.js';

installFoundryEnv();

const { Recipe } = await import('../src/models/Recipe.js');
const { ITERATIVE_LIBRARY_VERSION, normalizeIterativeLibrary } =
  await import('../src/systems/normalize/iterativeLibrary.js');
const { iterativeStartBlocker } = await import('../src/systems/iterative/iterativeCraftGate.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeStartBlockers.js');
const { materialAvailable, unknownMaterialOption } =
  await import('../src/systems/iterative/materialBasis.js');
const { worldMaterialBasisOf } = await import('../src/systems/iterative/worldMaterialBasis.js');
const { resolveAttemptMaterials } =
  await import('../src/systems/iterative/attemptMaterialEffects.js');
const { cardMaterialJudge } =
  await import('../src/ui/presenters/iterative/iterativeMaterialStock.js');
const { ADJUSTMENT_READINESS_MESSAGES } =
  await import('../src/systems/iterative/adjustmentReadiness.js');
const { ITERATIVE_READINESS_MESSAGES } =
  await import('../src/systems/iterative/iterativeReadinessMessages.js');

/** The basis builder whose fallbacks the (b) cases pin. */
const basisOf = worldMaterialBasisOf;

const HEAT_AT_TEN = { source: 'counter', counterId: 'heat', op: '>=', value: 10 };
const GHOST_CIRCUMSTANCE = { source: 'circumstance', op: 'in', circumstanceIds: ['ghost'] };
const BAD_CIRCUMSTANCE = { id: 'bad', label: 'Bad', range: 'x' };
const UNITS = [{ id: 'gp' }];
const COMPONENTS = [
  { id: 'coal', name: 'Coal' },
  { id: 'sand', name: 'Sand' },
];

/** A library that raises nothing: one bounded counter and one checked action. */
const LIBRARY = {
  counters: [{ id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 }],
  actions: [
    {
      id: 'stoke',
      label: 'Stoke',
      check: 'roll',
      availability: { rules: [{ source: 'sessionCount', op: '<', value: 5 }] },
      costs: [{ id: 'fuel', counterId: 'heat', amount: '1' }],
      effects: [
        {
          id: 'warm',
          when: { checkOutcomeIds: ['hit'], rules: [HEAT_AT_TEN] },
          target: { kind: 'counter', counterId: 'heat' },
          op: 'add',
          amount: '1d4',
        },
      ],
    },
  ],
};

const resultGroups = () => [
  { id: 'g-blade', name: 'Blade', results: [], producedWhen: [{ end: 'success' }] },
  { id: 'g-slag', name: 'Slag', role: 'failure', results: [], producedWhen: [{ end: 'failure' }] },
];

/** A single-step recipe that raises nothing against `LIBRARY`. */
const RECIPE = {
  id: 'r-blade',
  name: 'Blade',
  craftingSystemId: 'sys-it',
  iterative: {
    counters: [{ counterId: 'heat', start: 2, target: 12 }],
    step: {
      actions: { mode: 'only', actionIds: ['stoke'] },
      hiddenCounterIds: ['heat'],
      success: [HEAT_AT_TEN],
      failure: [{ source: 'previousAction', actionIds: ['stoke'] }],
    },
  },
  ingredientSets: [{ id: 'set-1', ingredientGroups: [] }],
  resultGroups: resultGroups(),
};

const clone = (value) => structuredClone(value);

const componentOption = (componentId, id = 'part') => ({
  id,
  quantity: 1,
  match: { type: 'component', componentId },
});
const currencyOption = (unit, id = 'coin') => ({
  id,
  quantity: 1,
  match: { type: 'currency', unit, amount: 5 },
});
const material = (id, ...options) => ({ id, options });

const ROUTED = {
  type: 'fixed',
  rollFormula: '1d20',
  fixedOutcomes: [{ id: 'hit', name: 'Hit', success: true }],
};

/** `raw` lists bypass normalization, which would drop or dedupe the faults they hold. */
function systemOf(library, extra = {}, raw = {}) {
  return {
    id: 'sys-it',
    name: 'Forge',
    resolutionMode: 'iterative',
    features: { multiStepRecipes: true },
    craftingCheck: { routed: ROUTED },
    iterative: { ...normalizeIterativeLibrary(library), ...raw },
    ...extra,
  };
}

/** The issues of the clean library and recipe after `edit` mutates copies of both. */
function issuesAfter(
  edit = () => {},
  references = { components: COMPONENTS, currencyUnits: UNITS }
) {
  const library = clone(LIBRARY);
  const recipe = clone(RECIPE);
  const { raw, ...extra } = edit({ library, recipe }) ?? {};
  return evaluateIterativeReadiness(
    systemOf(library, extra, raw),
    [new Recipe(recipe)],
    references
  );
}

const stoke = (library) => library.actions[0];
const adjustment = (extra = {}) => ({
  id: 'temper',
  name: 'Temper',
  op: 'add',
  target: 'increase',
  amount: '1',
  ...extra,
});
const everySessionEntry = (extra = {}) => ({
  id: 'flare',
  target: { kind: 'counter', counterId: 'heat' },
  op: 'add',
  amount: '1',
  ...extra,
});

/**
 * One library tripping every row producer, the supply, the landing, a counter, action codes,
 * material rows, adjustments, a Recipe Value, a component rule, a status, an every-session entry
 * and a circumstance, under a two-step recipe.
 */
function everyGroupLibrary() {
  const library = clone(LIBRARY);
  library.sessionSupply = 'x';
  library.check = { enabled: false, landingOutcomeId: 'nope' };
  library.counters.push({ id: 'frost', label: 'Frost', limit: 'weird' });
  stoke(library).materials = [material('fuel', componentOption('gone'))];
  library.actions.push({
    id: 'tap',
    label: 'Tap',
    check: 'none',
    effects: [
      {
        id: 'peek',
        target: { kind: 'counter', counterId: 'heat' },
        op: 'add',
        amount: '@check.value + @circumstance.ghost',
      },
    ],
  });
  library.actionAdjustments = [
    adjustment({ from: { kind: 'action', actionId: 'ghost' } }),
    adjustment({ id: 'broken', name: 'Broken', op: 'nope' }),
  ];
  library.recipeValues = [{ id: 'grit', label: '', defaultValue: 1 }];
  library.componentRules = [{ componentId: 'coal', rules: 'x' }];
  library.statuses = [{ id: 'molten', label: '' }];
  library.everySession = [
    everySessionEntry({ target: { kind: 'counter', counterId: 'ghost' }, amount: '1d1x' }),
  ];
  return library;
}

const everyGroupCircumstances = (enabled) => ({
  circumstances: {
    enabled,
    startId: 'normal',
    roll: '1d100',
    list: [{ id: 'normal', label: 'Normal', range: { min: 1, max: 100 } }, BAD_CIRCUMSTANCE],
  },
});

const stepOf = (id, actionIds) => ({
  id,
  name: id,
  ingredientSets: [{ id: `${id}-set` }],
  iterative: { actions: { mode: 'only', actionIds }, success: [HEAT_AT_TEN], failure: [] },
  resultGroups: resultGroups(),
});

const MULTI_STEP_RECIPE = {
  id: 'r-multi',
  name: 'Multi',
  craftingSystemId: 'sys-it',
  iterative: { counters: [{ counterId: 'heat', start: 2, target: 12 }] },
  steps: [stepOf('s-1', ['stoke']), stepOf('s-2', ['ghost'])],
};

const everyGroupIssues = (enabled) =>
  evaluateIterativeReadiness(
    systemOf(everyGroupLibrary(), {}, everyGroupCircumstances(enabled)),
    [new Recipe(clone(MULTI_STEP_RECIPE))],
    { components: COMPONENTS, currencyUnits: UNITS }
  );

/** Runs `body` with `game.fabricate.getCurrencyConfigStore` answering `units`, counting its calls. */
function withCurrencyStore(units, body) {
  const fabricate = globalThis.game.fabricate;
  const reads = { count: 0 };
  globalThis.game.fabricate = {
    ...fabricate,
    getCurrencyConfigStore: () => {
      reads.count += 1;
      return { get: () => ({ units }) };
    },
  };
  try {
    return body(reads);
  } finally {
    globalThis.game.fabricate = fabricate;
  }
}

describe('evaluateIterativeReadiness: whole results', () => {
  it('raises nothing for the clean library and recipe', () => {
    assert.deepEqual(issuesAfter(), EXPECTED.clean);
  });

  it('raises a row from every library group, in order, in one call', () => {
    assert.deepEqual(everyGroupIssues(true), EXPECTED.everyGroup);
  });

  it('raises the same groups with circumstances explicitly off', () => {
    assert.deepEqual(everyGroupIssues(false), EXPECTED.everyGroupCircumstancesOff);
  });

  it('raises the material rows with their severities', () => {
    const unknown = issuesAfter(({ library }) => {
      stoke(library).materials = [
        material('fuel', componentOption('coal'), componentOption('gone', 'other')),
      ];
    });
    const mixedOff = issuesAfter(({ library }) => {
      stoke(library).materials = [material('fuel', componentOption('coal'), currencyOption('gp'))];
      return { requirements: { currency: { enabled: false } } };
    });
    const allOff = issuesAfter(({ library }) => {
      stoke(library).materials = [
        material('fuel', componentOption('coal'), currencyOption('gp')),
        material('flux', currencyOption('zz')),
      ];
      return { requirements: { currency: { enabled: false } } };
    });
    assert.deepEqual({ unknown, mixedOff, allOff }, EXPECTED.materialRows);
  });

  it('raises the check fact before the circumstance root on one action', () => {
    const issues = issuesAfter(({ library }) => {
      stoke(library).check = 'none';
      stoke(library).effects[0].when = { rules: [] };
      stoke(library).effects[0].amount = '@check.value + @circumstance.ghost';
    });
    assert.deepEqual(issues, EXPECTED.checkFactThenCircumstance);
  });

  it('raises the five amount codes, the check fact and the circumstance root in order', () => {
    const issues = issuesAfter(({ library }) => {
      stoke(library).check = 'none';
      stoke(library).effects = [
        { ...stoke(library).effects[0], when: { rules: [] }, amount: '@counter.ghost + 1' },
        {
          ...stoke(library).effects[0],
          id: 'glow',
          when: { rules: [] },
          amount: '@recipe.ghost + @status.ghost + @circumstance.ghost + @check.value +',
        },
        { ...stoke(library).effects[0], id: 'flash', when: { rules: [] }, amount: '1d1x' },
      ];
    });
    assert.deepEqual(issues, EXPECTED.actionAmountOrder);
  });

  it('raises an exploding effect amount', () => {
    const issues = issuesAfter(({ library }) => {
      stoke(library).effects[0].amount = 'd6x>=1';
    });
    assert.deepEqual(issues, EXPECTED.effectExplode);
  });

  it('raises an exploding every-session amount for each firing literal', () => {
    const issues = ['1d1x', 'd6x>=1'].map((amount) =>
      issuesAfter(({ library }) => {
        library.everySession = [everySessionEntry({ amount })];
      })
    );
    assert.deepEqual(issues, EXPECTED.everySessionExplode);
  });

  it('raises only iterativeInvalidExpression for an exploding adjustment under either profile', () => {
    const issues = ['cost', 'increase'].flatMap((target) =>
      ['1d1x', 'd6x>=1'].map((amount) =>
        issuesAfter(({ library }) => {
          library.actionAdjustments = [adjustment({ target, amount })];
        }).map((issue) => issue.code)
      )
    );
    assert.deepEqual(issues, EXPECTED.adjustmentExplode);
  });

  it('raises every adjustment code in order under either profile, each once', () => {
    const issues = ['cost', 'increase'].map((target) =>
      issuesAfter(({ library }) => {
        library.actionAdjustments = [
          adjustment({
            target,
            counterId: 'ghost',
            amount: '@counter.ghost + @recipe.ghost + @status.ghost + @circumstance.ghost +',
            when: { rules: [GHOST_CIRCUMSTANCE] },
          }),
        ];
      })
    );
    assert.deepEqual(issues, EXPECTED.adjustmentOrder);
  });

  it('raises an every-session target, its rule codes and its expression codes in order', () => {
    const issues = issuesAfter(({ library }) => {
      library.everySession = [
        everySessionEntry({
          target: { kind: 'counter', counterId: 'ghost' },
          when: { rules: [{ ...HEAT_AT_TEN, counterId: 'ghost' }, GHOST_CIRCUMSTANCE] },
          amount: '1d1x + @counter.ghost + @recipe.ghost + @status.ghost + @circumstance.ghost',
        }),
      ];
    });
    assert.deepEqual(issues, EXPECTED.everySessionOrder);
  });

  it('keeps one issue per record for duplicate status ids', () => {
    const issues = issuesAfter(() => ({
      raw: {
        statuses: [
          { id: 'molten', label: 'Molten' },
          { id: 'molten', label: 'molten' },
        ],
      },
    }));
    assert.deepEqual(issues, EXPECTED.duplicateStatusIds);
  });

  it('raises the circumstancesInvalid severities in every form', () => {
    const forms = [
      { enabled: false, list: 'x' },
      { enabled: true, list: 'x' },
      { list: 'x' },
      { enabled: false, startId: 'normal', roll: '1d100', list: [BAD_CIRCUMSTANCE] },
      { enabled: true, startId: 'normal', roll: '1d100', list: [BAD_CIRCUMSTANCE] },
    ].map((circumstances) => issuesAfter(() => ({ raw: { circumstances } })));
    assert.deepEqual(forms, EXPECTED.circumstancesInvalid);
  });

  it('raises a default warning per producer family', () => {
    const issues = issuesAfter(({ library }) => {
      library.actionAdjustments = [adjustment({ from: { kind: 'action', actionId: 'ghost' } })];
      library.statuses = [{ id: 'molten', label: ' ' }];
      library.circumstances = {
        enabled: true,
        startId: 'normal',
        roll: '1d100',
        list: [{ id: 'normal', label: 'Normal', range: { min: 1, max: 50 } }],
      };
    });
    assert.deepEqual(issues, EXPECTED.defaultWarnings);
  });

  it('addresses block-level circumstance rows and non-list statuses to the system', () => {
    const empty = issuesAfter(({ library }) => {
      library.circumstances = { enabled: true, startId: 'normal', roll: '1d100', list: [] };
    });
    const neverChanges = issuesAfter(({ library }) => {
      library.circumstances = {
        enabled: true,
        startId: 'normal',
        roll: '1d100',
        list: [{ id: 'normal', label: 'Normal' }],
      };
    });
    const nonLists = issuesAfter(() => ({ raw: { statuses: 'x', everySession: 'x' } }));
    assert.deepEqual({ empty, neverChanges, nonLists }, EXPECTED.systemAddressed);
  });

  it('reads the world ladder from the currency store when no units are given', () => {
    const issues = withCurrencyStore([{ id: 'sp' }], () =>
      ['gp', 'sp'].map((unit) =>
        issuesAfter(
          ({ library }) => {
            stoke(library).materials = [material('fuel', currencyOption(unit))];
            return { requirements: { currency: { enabled: true } } };
          },
          { components: COMPONENTS }
        )
      )
    );
    assert.deepEqual(issues, EXPECTED.worldLadder);
  });
});

describe('the material basis', () => {
  const currencyOn = { requirements: { currency: { enabled: true } } };

  it('builds from given components and units, else the system, else the store', () => {
    const system = { components: [{ id: 'iron' }], ...currencyOn };
    const cases = withCurrencyStore([{ id: 'sp' }], () => ({
      given: basisOf(system, { components: COMPONENTS, currencyUnits: UNITS }),
      systemOnly: basisOf(system),
      explicitNulls: basisOf(system, { components: null, currencyUnits: null }),
      empties: basisOf(system, { components: [], currencyUnits: [] }),
      nonArray: basisOf({ components: 'x' }),
      nullSystem: basisOf(null),
      undefinedSystem: basisOf(undefined),
    }));
    assert.deepEqual(cases, EXPECTED.basisSources);
  });

  it('vouches for no unit without a store, or with a store answering no list', () => {
    const none = basisOf({});
    const nonArray = withCurrencyStore('gp', () => basisOf({}));
    assert.deepEqual({ none, nonArray }, EXPECTED.basisNoUnits);
  });

  it('turns currency on only for enabled true', () => {
    const flags = [true, false, 'true', 1, undefined].map(
      (enabled) =>
        basisOf({ requirements: { currency: { enabled } } }, { currencyUnits: [] }).currencyEnabled
    );
    assert.deepEqual(flags, EXPECTED.currencyEnabled);
  });

  const OPTIONS = [
    componentOption('coal'),
    componentOption('gone'),
    currencyOption('gp'),
    currencyOption('zz'),
  ];
  const known = { componentIds: new Set(['coal']), unitIds: new Set(['gp']) };
  const unknown = { componentIds: new Set(), unitIds: new Set() };
  const unvouched = { componentIds: null, unitIds: null };

  it('judges unknownMaterialOption over known, unknown and unvouched sets', () => {
    const table = [known, unknown, unvouched].map((basis) =>
      OPTIONS.map((option) => unknownMaterialOption(option, basis))
    );
    assert.deepEqual(table, EXPECTED.unknownTable);
  });

  it('judges materialAvailable over each basis with currency on and off', () => {
    const table = [known, unknown, unvouched].flatMap((basis) =>
      [true, false].map((currencyEnabled) =>
        OPTIONS.map(materialAvailable({ ...basis, currencyEnabled }))
      )
    );
    assert.deepEqual(table, EXPECTED.availableTable);
  });

  it('judges a run card with and without the currency units', () => {
    const stock = { held: () => 1, affords: () => true };
    const system = { components: COMPONENTS, ...currencyOn };
    const judged = withCurrencyStore([{ id: 'zz' }], (reads) => {
      const withUnits = cardMaterialJudge({ stock, system, currencyUnits: UNITS });
      const readsWithUnits = reads.count;
      const withoutUnits = cardMaterialJudge({ stock, system });
      return {
        withUnits: OPTIONS.map(withUnits.available),
        withoutUnits: OPTIONS.map(withoutUnits.available),
        cover: OPTIONS.map((option) => withUnits.cover(material('fuel', option), option, [])),
        readsWithUnits,
        readsWithout: reads.count - readsWithUnits,
      };
    });
    assert.deepEqual(judged, EXPECTED.cardJudge);
  });
});

describe('the start-blocker policy', () => {
  const library = {
    counters: [
      { id: 'heat', label: 'Heat', limit: 'perRecipe', min: 0, max: 20 },
      { id: 'ember', label: 'Ember', limit: 'global', min: 0, max: 5 },
      { id: 'frost', label: 'Frost', limit: 'global', min: 0, max: 5 },
    ],
    actions: [
      {
        id: 'stoke',
        label: 'Stoke',
        check: 'none',
        costs: [{ id: 'fuel', counterId: 'ember', amount: '1' }],
        effects: [
          { id: 'melt', target: { kind: 'status', statusId: 'molten' }, op: 'apply', amount: '2' },
        ],
      },
      {
        id: 'idle',
        label: 'Idle',
        check: 'none',
        costs: [{ id: 'chill', counterId: 'frost', amount: '1' }],
        effects: [
          { id: 'crack', target: { kind: 'status', statusId: 'brittle' }, op: 'apply', amount: '' },
        ],
      },
    ],
    actionAdjustments: [
      adjustment({ id: 'hotter', from: { kind: 'action', actionId: 'stoke' } }),
      adjustment({ id: 'colder', from: { kind: 'action', actionId: 'idle' } }),
    ],
    statuses: [
      { id: 'molten', label: 'Molten' },
      { id: 'brittle', label: 'Brittle' },
    ],
  };
  const system = systemOf(library);
  const recipe = new Recipe(
    clone({
      ...RECIPE,
      iterative: {
        ...RECIPE.iterative,
        step: { actions: { mode: 'only', actionIds: ['stoke'] }, success: [HEAT_AT_TEN] },
      },
    })
  );
  const issue = (entityKind, entityId, code, severity = 'critical') => ({
    entityKind,
    entityId,
    code,
    severity,
  });
  const ISSUES = [
    issue('system', null, 'iterativeVersionUnsupported'),
    issue('system', null, 'iterativeInvalidAdjustment'),
    issue('system', null, 'iterativeInvalidEntry'),
    issue('actionAdjustment', 'hotter', 'iterativeInvalidExpression'),
    issue('actionAdjustment', 'colder', 'iterativeInvalidExpression'),
    issue('status', 'molten', 'iterativeInvalidEntry'),
    issue('status', 'brittle', 'iterativeInvalidEntry'),
    issue('status', null, 'iterativeInvalidEntry'),
    issue('everySession', 'flare', 'iterativeExplodeUnbounded'),
    issue('everySession', 'flare', 'iterativeUnknownCounter'),
    issue('circumstance', 'normal', 'iterativeCircumstanceUnnamed'),
    issue('circumstance', null, 'iterativeCircumstanceRollGaps', 'warning'),
    issue('recipe', 'r-blade', 'iterativeNoCounters'),
    issue('recipe', 'r-other', 'iterativeNoCounters'),
    issue('counter', 'heat', 'iterativeInvalidEntry'),
    issue('counter', 'ember', 'iterativeInvalidEntry'),
    issue('counter', 'frost', 'iterativeInvalidEntry'),
    issue('action', 'stoke', 'iterativeInvalidEntry'),
    issue('action', 'idle', 'iterativeInvalidEntry'),
    issue('action', 'stoke', 'iterativeUnknownMaterial', 'warning'),
    issue('counter', 'heat', 'iterativeInvalidEntry', 'warning'),
    issue('recipe', 'r-blade', 'iterativeNoCounters', 'warning'),
    issue('status', 'molten', 'iterativeInvalidEntry', 'warning'),
    issue('everySession', 'flare', 'iterativeExplodeUnbounded', 'warning'),
    issue('actionAdjustment', 'hotter', 'iterativeInvalidExpression', 'warning'),
    issue('system', null, 'iterativeVersionUnsupported', 'warning'),
  ];

  it('keeps each branch the policy names, with and without the system', () => {
    const blockers = {
      withSystem: iterativeStartBlockers(ISSUES, recipe, system),
      twoArguments: iterativeStartBlockers(ISSUES, recipe),
      nullRecipe: iterativeStartBlockers(ISSUES, null, system),
      nullIssues: iterativeStartBlockers(null, recipe, system),
      nonArrayIssues: iterativeStartBlockers('x', recipe, system),
    };
    assert.deepEqual(blockers, EXPECTED.startBlockers);
  });

  it('answers the first blocker of a real evaluation, else null', () => {
    const blocked = iterativeStartBlocker(
      systemOf(everyGroupLibrary(), {}, everyGroupCircumstances(true)),
      new Recipe(clone(MULTI_STEP_RECIPE)),
      { components: COMPONENTS, currencyUnits: UNITS }
    );
    const clean = iterativeStartBlocker(systemOf(clone(LIBRARY)), new Recipe(clone(RECIPE)), {
      components: COMPONENTS,
      currencyUnits: UNITS,
    });
    assert.deepEqual({ blocked, clean }, EXPECTED.startBlocker);
  });
});

describe('when the world currency ladder is read', () => {
  const withMaterials = (count = 1) => {
    const library = clone(LIBRARY);
    stoke(library).materials = [material('fuel', currencyOption('gp'))];
    for (let index = 1; index < count; index += 1) {
      library.actions.push({ ...clone(stoke(library)), id: `stoke${index}` });
    }
    return library;
  };
  const recipes = () => [new Recipe(clone(RECIPE))];
  const readsOf = (system, references = {}) =>
    withCurrencyStore(UNITS, (reads) => {
      evaluateIterativeReadiness(system, recipes(), references);
      evaluateIterativeReadiness(system, recipes(), references);
      return reads.count;
    });

  it('reads it once per readiness call only while materials need it', () => {
    const counts = {
      nonIterative: readsOf({ ...systemOf(withMaterials()), resolutionMode: 'standard' }),
      unsupported: readsOf({
        ...systemOf(withMaterials()),
        iterative: { version: ITERATIVE_LIBRARY_VERSION + 1, actions: withMaterials().actions },
      }),
      noMaterials: readsOf(systemOf(clone(LIBRARY))),
      unitsGiven: readsOf(systemOf(withMaterials()), { currencyUnits: UNITS }),
      nothingGiven: readsOf(systemOf(withMaterials())),
      severalMaterialActions: readsOf(systemOf(withMaterials(3))),
      nullUnits: readsOf(systemOf(withMaterials()), { currencyUnits: null }),
    };
    assert.deepEqual(counts, EXPECTED.readinessReads);
  });

  it('reads it at a run attempt only when the port seam gives no units', async () => {
    const attempt = (units) => {
      const port = {
        materials: {
          currencySeams: () => ({ getCurrencyConfig: () => ({ units }) }),
          select: () => ({
            missingGroups: [{ group: { id: 'fuel' }, have: 0 }],
            currencySpends: [],
          }),
        },
        recipes: { system: () => ({ requirements: { currency: { enabled: true } } }) },
      };
      return resolveAttemptMaterials(port, {
        action: { id: 'work', materials: [material('fuel', componentOption('coal', 'coal'))] },
        componentSourceActors: [],
        actor: {},
        recipe: {},
        prepared: { executionRecipe: {}, resolveComponent: () => null },
        tools: [],
      });
    };
    const fabricate = globalThis.game.fabricate;
    const reads = { count: 0 };
    globalThis.game.fabricate = {
      ...fabricate,
      getCurrencyConfigStore: () => {
        reads.count += 1;
        return { get: () => ({ units: UNITS }) };
      },
    };
    try {
      const seamed = await attempt(UNITS);
      const readsSeamed = reads.count;
      const unseamed = await attempt(undefined);
      const counts = { readsSeamed, readsUnseamed: reads.count - readsSeamed };
      assert.deepEqual({ seamed, unseamed, counts }, EXPECTED.runtimeReads);
    } finally {
      globalThis.game.fabricate = fabricate;
    }
  });
});

const MESSAGES = {
  iterativeAdjustmentMatchesNothing:
    'An adjustment names a counter, action or category that no action has.',
  iterativeCheckFactWithoutCheck: 'An action with no check reads a check result in an effect.',
  iterativeCheckLandingUnknown:
    'The crafting check is turned off, but the outcome a rolling action lands on can’t be found.',
  iterativeCircumstanceNeverChanges:
    'No circumstance has a range, so the circumstance never changes.',
  iterativeCircumstanceRollGaps: 'Some circumstance rolls match nothing.',
  iterativeCircumstanceRuleWhileOff: 'A rule reads circumstances, which are off.',
  iterativeCircumstanceStartMissing: 'No starting circumstance is chosen.',
  iterativeCircumstancesEmpty: 'Circumstances are on, but none are set up.',
  iterativeCircumstancesInvalid: 'This system’s circumstance settings can’t be read.',
  iterativeDifficultyInvalidForKind:
    'An action difficulty’s custom difficulty adjustment isn’t valid for how the check adjusts its target.',
  iterativeExplodeUnbounded: 'An exploding die in an expression can never stop.',
  iterativeInvalidAdjustment: 'An adjustment can’t be read, so no new workpiece can start.',
  iterativeInvalidEntry: 'An iterative setting cannot be read.',
  iterativeInvalidExpression: 'An amount or start formula cannot be read as an expression here.',
  iterativeInvalidRecipeValue: 'A recipe value’s name or default can’t be read.',
  iterativeInvalidStartRule: 'A starting-counter rule can’t be read.',
  iterativeMaterialCurrencyOff:
    "A material can be paid in currency while this system's currency is turned off.",
  iterativeSessionSupplyInvalid: 'This system’s session supply settings can’t be read.',
  iterativeStatusNameInvalid: 'A status has no name, or shares its name with another.',
  iterativeUnknownAction: 'An action reference names a crafting action that does not exist.',
  iterativeUnknownCircumstance: 'A step or rule names a circumstance that does not exist.',
  iterativeUnknownCounter: 'A counter reference names a counter that does not exist.',
  iterativeUnknownMaterial: 'A material names a component or currency unit that does not exist.',
  iterativeUnknownRecipeValue: 'An amount reads a recipe value that doesn’t exist.',
  iterativeUnknownStatus: 'A status reference names a status that does not exist.',
};

/** The Action Adjustment sentences #3161 re-worded, each the same headless and in `en.json`. */
const REWORDED = [
  ['iterativeInvalidAdjustment', 'IssueIterativeInvalidAdjustment', ADJUSTMENT_READINESS_MESSAGES],
  [
    'iterativeAdjustmentMatchesNothing',
    'IssueIterativeAdjustmentMatchesNothing',
    ADJUSTMENT_READINESS_MESSAGES,
  ],
  [
    'iterativeDifficultyInvalidForKind',
    'IssueIterativeDifficultyInvalidForKind',
    ITERATIVE_READINESS_MESSAGES,
  ],
];

describe('the re-worded adjustment issue sentences (#3161)', () => {
  for (const [code, langKey, headless] of REWORDED) {
    it(`${code} reads its sentence headless and in en.json`, () => {
      assert.equal(headless[code], MESSAGES[code]);
      assert.equal(
        shippedString(`FABRICATE.Admin.Manager.SystemOverview.${langKey}`),
        MESSAGES[code]
      );
    });
  }
});

/** A library issue as `evaluateIterativeReadiness` builds it. */
const lib = (entityKind, entityId, entityName, severity, code) => ({
  kind: 'system',
  entityKind,
  entityId,
  entityName,
  severity,
  blocks: undefined,
  code,
  message: MESSAGES[code],
  nav: { view: 'system-overview' },
});

/** A recipe issue as `evaluateIterativeReadiness` builds it, `address` its counter or action. */
const rec = (entityId, entityName, severity, blocks, code, stepIndex, stepId, address = {}) => ({
  stepId,
  stepIndex,
  kind: 'recipe',
  entityKind: 'recipe',
  entityId,
  entityName,
  severity,
  blocks,
  code,
  message: MESSAGES[code],
  nav: { view: 'recipe-edit', tab: 'overview' },
  ...address,
});

const EXPECTED = {
  clean: [],
  everyGroup: [
    lib('system', null, 'Forge', 'critical', 'iterativeSessionSupplyInvalid'),
    lib('system', null, 'Forge', 'critical', 'iterativeCheckLandingUnknown'),
    lib('counter', 'frost', 'Frost', 'critical', 'iterativeInvalidEntry'),
    lib('action', 'stoke', 'Stoke', 'critical', 'iterativeUnknownMaterial'),
    lib('action', 'tap', 'Tap', 'warning', 'iterativeCheckFactWithoutCheck'),
    lib('action', 'tap', 'Tap', 'critical', 'iterativeUnknownCircumstance'),
    lib('actionAdjustment', 'temper', 'Temper', 'warning', 'iterativeAdjustmentMatchesNothing'),
    lib('actionAdjustment', 'broken', 'Broken', 'critical', 'iterativeInvalidAdjustment'),
    lib('recipeValue', 'grit', 'grit', 'critical', 'iterativeInvalidRecipeValue'),
    lib('componentRule', 'coal', 'Coal', 'critical', 'iterativeInvalidStartRule'),
    lib('status', 'molten', 'molten', 'warning', 'iterativeStatusNameInvalid'),
    lib('everySession', 'flare', 'flare', 'critical', 'iterativeUnknownCounter'),
    lib('everySession', 'flare', 'flare', 'critical', 'iterativeExplodeUnbounded'),
    lib('circumstance', 'bad', 'Bad', 'critical', 'iterativeCircumstancesInvalid'),
    rec('r-multi', 'Multi', 'critical', 'enable', 'iterativeUnknownAction', 1, 's-2', {
      actionId: 'ghost',
      actionName: 'ghost',
    }),
  ],
  everyGroupCircumstancesOff: [
    lib('system', null, 'Forge', 'critical', 'iterativeSessionSupplyInvalid'),
    lib('system', null, 'Forge', 'critical', 'iterativeCheckLandingUnknown'),
    lib('counter', 'frost', 'Frost', 'critical', 'iterativeInvalidEntry'),
    lib('action', 'stoke', 'Stoke', 'critical', 'iterativeUnknownMaterial'),
    lib('action', 'tap', 'Tap', 'warning', 'iterativeCheckFactWithoutCheck'),
    lib('action', 'tap', 'Tap', 'critical', 'iterativeUnknownCircumstance'),
    lib('action', 'tap', 'Tap', 'warning', 'iterativeCircumstanceRuleWhileOff'),
    lib('actionAdjustment', 'temper', 'Temper', 'warning', 'iterativeAdjustmentMatchesNothing'),
    lib('actionAdjustment', 'broken', 'Broken', 'critical', 'iterativeInvalidAdjustment'),
    lib('recipeValue', 'grit', 'grit', 'critical', 'iterativeInvalidRecipeValue'),
    lib('componentRule', 'coal', 'Coal', 'critical', 'iterativeInvalidStartRule'),
    lib('status', 'molten', 'molten', 'warning', 'iterativeStatusNameInvalid'),
    lib('everySession', 'flare', 'flare', 'critical', 'iterativeUnknownCounter'),
    lib('everySession', 'flare', 'flare', 'critical', 'iterativeExplodeUnbounded'),
    lib('circumstance', 'bad', 'Bad', 'warning', 'iterativeCircumstancesInvalid'),
    rec('r-multi', 'Multi', 'critical', 'enable', 'iterativeUnknownAction', 1, 's-2', {
      actionId: 'ghost',
      actionName: 'ghost',
    }),
  ],
  materialRows: {
    unknown: [lib('action', 'stoke', 'Stoke', 'critical', 'iterativeUnknownMaterial')],
    mixedOff: [lib('action', 'stoke', 'Stoke', 'warning', 'iterativeMaterialCurrencyOff')],
    allOff: [
      lib('action', 'stoke', 'Stoke', 'critical', 'iterativeUnknownMaterial'),
      lib('action', 'stoke', 'Stoke', 'critical', 'iterativeMaterialCurrencyOff'),
    ],
  },
  checkFactThenCircumstance: [
    lib('action', 'stoke', 'Stoke', 'warning', 'iterativeCheckFactWithoutCheck'),
    lib('action', 'stoke', 'Stoke', 'critical', 'iterativeUnknownCircumstance'),
    lib('action', 'stoke', 'Stoke', 'warning', 'iterativeCircumstanceRuleWhileOff'),
  ],
  actionAmountOrder: [
    lib('action', 'stoke', 'Stoke', 'critical', 'iterativeInvalidExpression'),
    lib('action', 'stoke', 'Stoke', 'critical', 'iterativeExplodeUnbounded'),
    lib('action', 'stoke', 'Stoke', 'critical', 'iterativeUnknownCounter'),
    lib('action', 'stoke', 'Stoke', 'critical', 'iterativeUnknownRecipeValue'),
    lib('action', 'stoke', 'Stoke', 'critical', 'iterativeUnknownStatus'),
    lib('action', 'stoke', 'Stoke', 'warning', 'iterativeCheckFactWithoutCheck'),
    lib('action', 'stoke', 'Stoke', 'critical', 'iterativeUnknownCircumstance'),
    lib('action', 'stoke', 'Stoke', 'warning', 'iterativeCircumstanceRuleWhileOff'),
    rec('r-blade', 'Blade', 'critical', 'enable', 'iterativeUnknownCounter', null, null, {
      counterId: 'ghost',
      counterName: 'ghost',
    }),
  ],
  effectExplode: [lib('action', 'stoke', 'Stoke', 'critical', 'iterativeExplodeUnbounded')],
  everySessionExplode: [
    [lib('everySession', 'flare', 'flare', 'critical', 'iterativeExplodeUnbounded')],
    [lib('everySession', 'flare', 'flare', 'critical', 'iterativeExplodeUnbounded')],
  ],
  adjustmentExplode: [
    ['iterativeInvalidExpression'],
    ['iterativeInvalidExpression'],
    ['iterativeInvalidExpression'],
    ['iterativeInvalidExpression'],
  ],
  adjustmentOrder: [
    [
      lib('actionAdjustment', 'temper', 'Temper', 'critical', 'iterativeInvalidExpression'),
      lib('actionAdjustment', 'temper', 'Temper', 'critical', 'iterativeUnknownCounter'),
      lib('actionAdjustment', 'temper', 'Temper', 'critical', 'iterativeUnknownRecipeValue'),
      lib('actionAdjustment', 'temper', 'Temper', 'critical', 'iterativeUnknownStatus'),
      lib('actionAdjustment', 'temper', 'Temper', 'warning', 'iterativeAdjustmentMatchesNothing'),
      lib('actionAdjustment', 'temper', 'Temper', 'critical', 'iterativeUnknownCircumstance'),
      lib('actionAdjustment', 'temper', 'Temper', 'warning', 'iterativeCircumstanceRuleWhileOff'),
    ],
    [
      lib('actionAdjustment', 'temper', 'Temper', 'critical', 'iterativeInvalidExpression'),
      lib('actionAdjustment', 'temper', 'Temper', 'critical', 'iterativeUnknownCounter'),
      lib('actionAdjustment', 'temper', 'Temper', 'critical', 'iterativeUnknownRecipeValue'),
      lib('actionAdjustment', 'temper', 'Temper', 'critical', 'iterativeUnknownStatus'),
      lib('actionAdjustment', 'temper', 'Temper', 'warning', 'iterativeAdjustmentMatchesNothing'),
      lib('actionAdjustment', 'temper', 'Temper', 'critical', 'iterativeUnknownCircumstance'),
      lib('actionAdjustment', 'temper', 'Temper', 'warning', 'iterativeCircumstanceRuleWhileOff'),
    ],
  ],
  everySessionOrder: [
    lib('everySession', 'flare', 'flare', 'critical', 'iterativeUnknownCounter'),
    lib('everySession', 'flare', 'flare', 'critical', 'iterativeUnknownCircumstance'),
    lib('everySession', 'flare', 'flare', 'warning', 'iterativeCircumstanceRuleWhileOff'),
    lib('everySession', 'flare', 'flare', 'critical', 'iterativeExplodeUnbounded'),
    lib('everySession', 'flare', 'flare', 'critical', 'iterativeUnknownRecipeValue'),
    lib('everySession', 'flare', 'flare', 'critical', 'iterativeUnknownStatus'),
  ],
  duplicateStatusIds: [
    lib('status', 'molten', 'Molten', 'warning', 'iterativeStatusNameInvalid'),
    lib('status', 'molten', 'molten', 'warning', 'iterativeStatusNameInvalid'),
  ],
  circumstancesInvalid: [
    [lib('circumstance', null, 'Forge', 'warning', 'iterativeCircumstancesInvalid')],
    [lib('circumstance', null, 'Forge', 'critical', 'iterativeCircumstancesInvalid')],
    [lib('circumstance', null, 'Forge', 'critical', 'iterativeCircumstancesInvalid')],
    [lib('circumstance', 'bad', 'Bad', 'warning', 'iterativeCircumstancesInvalid')],
    [
      lib('circumstance', 'bad', 'Bad', 'critical', 'iterativeCircumstancesInvalid'),
      lib('circumstance', null, 'Forge', 'critical', 'iterativeCircumstanceStartMissing'),
      lib('circumstance', null, 'Forge', 'warning', 'iterativeCircumstanceRollGaps'),
      lib('circumstance', null, 'Forge', 'warning', 'iterativeCircumstanceNeverChanges'),
    ],
  ],
  defaultWarnings: [
    lib('actionAdjustment', 'temper', 'Temper', 'warning', 'iterativeAdjustmentMatchesNothing'),
    lib('status', 'molten', 'molten', 'warning', 'iterativeStatusNameInvalid'),
    lib('circumstance', null, 'Forge', 'warning', 'iterativeCircumstanceRollGaps'),
  ],
  systemAddressed: {
    empty: [lib('circumstance', null, 'Forge', 'critical', 'iterativeCircumstancesEmpty')],
    neverChanges: [
      lib('circumstance', null, 'Forge', 'warning', 'iterativeCircumstanceRollGaps'),
      lib('circumstance', null, 'Forge', 'warning', 'iterativeCircumstanceNeverChanges'),
    ],
    nonLists: [
      lib('status', null, 'Forge', 'critical', 'iterativeInvalidEntry'),
      lib('everySession', null, 'Forge', 'critical', 'iterativeInvalidEntry'),
    ],
  },
  worldLadder: [[lib('action', 'stoke', 'Stoke', 'critical', 'iterativeUnknownMaterial')], []],
  basisSources: {
    given: {
      componentIds: new Set(['coal', 'sand']),
      unitIds: new Set(['gp']),
      currencyEnabled: true,
    },
    systemOnly: {
      componentIds: new Set(['iron']),
      unitIds: new Set(['sp']),
      currencyEnabled: true,
    },
    explicitNulls: {
      componentIds: new Set(['iron']),
      unitIds: new Set(['sp']),
      currencyEnabled: true,
    },
    empties: {
      componentIds: new Set(),
      unitIds: new Set(),
      currencyEnabled: true,
    },
    nonArray: {
      componentIds: null,
      unitIds: new Set(['sp']),
      currencyEnabled: false,
    },
    nullSystem: {
      componentIds: null,
      unitIds: new Set(['sp']),
      currencyEnabled: false,
    },
    undefinedSystem: {
      componentIds: null,
      unitIds: new Set(['sp']),
      currencyEnabled: false,
    },
  },
  basisNoUnits: {
    none: {
      componentIds: null,
      unitIds: null,
      currencyEnabled: false,
    },
    nonArray: {
      componentIds: null,
      unitIds: null,
      currencyEnabled: false,
    },
  },
  currencyEnabled: [true, false, false, false, false],
  unknownTable: [
    [false, true, false, true],
    [true, true, true, true],
    [false, false, false, false],
  ],
  availableTable: [
    [true, false, true, false],
    [true, false, false, false],
    [false, false, false, false],
    [false, false, false, false],
    [true, true, true, true],
    [true, true, false, false],
  ],
  cardJudge: {
    withUnits: [true, false, true, false],
    withoutUnits: [true, false, false, true],
    cover: [
      {
        covers: true,
        held: 1,
      },
      {
        covers: false,
        held: 1,
      },
      {
        covers: true,
        held: 5,
      },
      {
        covers: false,
        held: 0,
      },
    ],
    readsWithUnits: 0,
    readsWithout: 1,
  },
  startBlockers: {
    withSystem: [
      {
        entityKind: 'system',
        entityId: null,
        code: 'iterativeVersionUnsupported',
        severity: 'critical',
      },
      {
        entityKind: 'system',
        entityId: null,
        code: 'iterativeInvalidAdjustment',
        severity: 'critical',
      },
      {
        entityKind: 'actionAdjustment',
        entityId: 'hotter',
        code: 'iterativeInvalidExpression',
        severity: 'critical',
      },
      {
        entityKind: 'status',
        entityId: 'molten',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
      {
        entityKind: 'status',
        entityId: null,
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
      {
        entityKind: 'everySession',
        entityId: 'flare',
        code: 'iterativeExplodeUnbounded',
        severity: 'critical',
      },
      {
        entityKind: 'circumstance',
        entityId: 'normal',
        code: 'iterativeCircumstanceUnnamed',
        severity: 'critical',
      },
      {
        entityKind: 'recipe',
        entityId: 'r-blade',
        code: 'iterativeNoCounters',
        severity: 'critical',
      },
      {
        entityKind: 'counter',
        entityId: 'heat',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
      {
        entityKind: 'counter',
        entityId: 'ember',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
      {
        entityKind: 'action',
        entityId: 'stoke',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
    ],
    twoArguments: [
      {
        entityKind: 'system',
        entityId: null,
        code: 'iterativeVersionUnsupported',
        severity: 'critical',
      },
      {
        entityKind: 'system',
        entityId: null,
        code: 'iterativeInvalidAdjustment',
        severity: 'critical',
      },
      {
        entityKind: 'everySession',
        entityId: 'flare',
        code: 'iterativeExplodeUnbounded',
        severity: 'critical',
      },
      {
        entityKind: 'circumstance',
        entityId: 'normal',
        code: 'iterativeCircumstanceUnnamed',
        severity: 'critical',
      },
      {
        entityKind: 'recipe',
        entityId: 'r-blade',
        code: 'iterativeNoCounters',
        severity: 'critical',
      },
      {
        entityKind: 'counter',
        entityId: 'heat',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
      {
        entityKind: 'action',
        entityId: 'stoke',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
    ],
    nullRecipe: [
      {
        entityKind: 'system',
        entityId: null,
        code: 'iterativeVersionUnsupported',
        severity: 'critical',
      },
      {
        entityKind: 'system',
        entityId: null,
        code: 'iterativeInvalidAdjustment',
        severity: 'critical',
      },
      {
        entityKind: 'actionAdjustment',
        entityId: 'hotter',
        code: 'iterativeInvalidExpression',
        severity: 'critical',
      },
      {
        entityKind: 'actionAdjustment',
        entityId: 'colder',
        code: 'iterativeInvalidExpression',
        severity: 'critical',
      },
      {
        entityKind: 'status',
        entityId: 'molten',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
      {
        entityKind: 'status',
        entityId: 'brittle',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
      {
        entityKind: 'status',
        entityId: null,
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
      {
        entityKind: 'everySession',
        entityId: 'flare',
        code: 'iterativeExplodeUnbounded',
        severity: 'critical',
      },
      {
        entityKind: 'circumstance',
        entityId: 'normal',
        code: 'iterativeCircumstanceUnnamed',
        severity: 'critical',
      },
      {
        entityKind: 'counter',
        entityId: 'ember',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
      {
        entityKind: 'counter',
        entityId: 'frost',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
      {
        entityKind: 'action',
        entityId: 'stoke',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
      {
        entityKind: 'action',
        entityId: 'idle',
        code: 'iterativeInvalidEntry',
        severity: 'critical',
      },
    ],
    nullIssues: [],
    nonArrayIssues: [],
  },
  startBlocker: {
    blocked: lib('system', null, 'Forge', 'critical', 'iterativeSessionSupplyInvalid'),
    clean: null,
  },
  readinessReads: {
    nonIterative: 0,
    unsupported: 0,
    noMaterials: 0,
    unitsGiven: 0,
    nothingGiven: 2,
    severalMaterialActions: 2,
    nullUnits: 2,
  },
  runtimeReads: {
    seamed: {
      refusal: {
        success: false,
        reason: 'material-short',
        detail: {
          materialId: 'fuel',
          held: [
            {
              optionId: 'coal',
              held: 0,
            },
          ],
        },
      },
    },
    unseamed: {
      refusal: {
        success: false,
        reason: 'material-short',
        detail: {
          materialId: 'fuel',
          held: [
            {
              optionId: 'coal',
              held: 0,
            },
          ],
        },
      },
    },
    counts: {
      readsSeamed: 0,
      readsUnseamed: 1,
    },
  },
};
