/** A Crafting Action's materials in the persisted library (`data-models` CraftingSystem 37). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const {
  ACTION_MATERIAL_LIMIT,
  actionEntryFaults,
  ITERATIVE_LIBRARY_VERSION,
  normalizeIterativeLibrary,
} = await import('../src/systems/normalize/iterativeLibrary.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { importModeRefusal } = await import('../src/systems/resolutionModeAvailability.js');

const coal = (extra = {}) => ({
  id: 'coal',
  quantity: 2,
  match: { type: 'component', componentId: 'comp-coal' },
  ...extra,
});
const coin = (extra = {}) => ({
  id: 'coin',
  quantity: 1,
  match: { type: 'currency', unit: 'gp', amount: 5 },
  ...extra,
});
const fuel = (options = [coal(), coin()], id = 'fuel') => ({ id, options });

const libraryWith = (materials) => ({
  version: 2,
  counters: [],
  actions: [{ id: 'stoke', label: 'Stoke', ...(materials !== undefined && { materials }) }],
});
const normalizedAction = (materials) =>
  normalizeIterativeLibrary(libraryWith(materials)).actions[0];
const normalizedMaterials = (materials) => normalizedAction(materials).materials;

/** The action-scoped codes readiness raises for `materials`. */
function actionCodes(materials) {
  const system = {
    resolutionMode: 'iterative',
    components: [{ id: 'comp-coal' }],
    requirements: { currency: { enabled: true } },
    iterative: normalizeIterativeLibrary(libraryWith(materials)),
  };
  return evaluateIterativeReadiness(system, [], { currencyUnits: [{ id: 'gp' }] })
    .filter((issue) => issue.entityKind === 'action')
    .map((issue) => issue.code);
}

describe('a well-formed material', () => {
  it('keeps each option kind in its fixed key set', () => {
    assert.deepEqual(normalizedMaterials([fuel()]), [fuel()]);
    assert.deepEqual(actionCodes([fuel()]), []);
  });

  it('drops unknown keys at every level', () => {
    const noisy = {
      id: 'fuel',
      junk: 1,
      options: [
        { ...coal(), junk: 1, match: { ...coal().match, junk: 1 } },
        { ...coin(), junk: 1, match: { ...coin().match, junk: 1 } },
      ],
    };
    assert.deepEqual(normalizedMaterials([noisy]), [fuel()]);
  });

  it('defaults a component quantity to 1 and writes a currency quantity as 1', () => {
    const { quantity: _omitted, ...bare } = coal();
    assert.deepEqual(normalizedMaterials([fuel([bare, coin({ quantity: 7 })])]), [
      fuel([coal({ quantity: 1 }), coin()]),
    ]);
  });

  it('emits no materials key for an action with none, absent or empty', () => {
    assert.ok(!Object.hasOwn(normalizedAction(undefined), 'materials'));
    assert.ok(!Object.hasOwn(normalizedAction([]), 'materials'));
    assert.ok(!Object.hasOwn(normalizedAction(null), 'materials'));
  });

  it('keeps 32 materials and the authored order', () => {
    const many = Array.from({ length: ACTION_MATERIAL_LIMIT }, (_, n) => fuel([coal()], `m${n}`));
    assert.deepEqual(normalizedMaterials(many), many);
    assert.deepEqual(actionCodes(many), []);
  });
});

/** One row per data-models fault: the authored material and what it is kept as. */
const FAULTS = [
  ['a material with no id', [{ options: [coal()] }], [{ options: [coal()] }]],
  ['a material with a malformed id', [fuel([coal()], 'Fuel')], [fuel([coal()], 'Fuel')]],
  ['a repeated material id', [fuel([coal()]), fuel([coin()])], [fuel([coal()]), fuel([coin()])]],
  ['an empty options list', [fuel([])], [fuel([])]],
  [
    'options that are not a list',
    [{ id: 'fuel', options: 'coal' }],
    [{ id: 'fuel', options: 'coal' }],
  ],
  ['an option with no id', [fuel([{ quantity: 1, match: coal().match }])], null],
  ['a repeated option id', [fuel([coal(), coal({ quantity: 3 })])], null],
  [
    'an unknown match type',
    [fuel([coal({ match: { type: 'essence', essenceId: 'x' } })])],
    [fuel([coal({ match: { type: 'essence' } })])],
  ],
  [
    'a component option with no componentId',
    [fuel([coal({ match: { type: 'component' } })])],
    null,
  ],
  [
    'a currency option with no unit',
    [fuel([coin({ match: { type: 'currency', amount: 5 } })])],
    null,
  ],
  ['a zero component quantity', [fuel([coal({ quantity: 0 })])], null],
  ['a fractional component quantity', [fuel([coal({ quantity: 1.5 })])], null],
  ['a string component quantity', [fuel([coal({ quantity: '2' })])], null],
  ['a zero amount', [fuel([coin({ match: { type: 'currency', unit: 'gp', amount: 0 } })])], null],
  [
    'a negative amount',
    [fuel([coin({ match: { type: 'currency', unit: 'gp', amount: -1 } })])],
    null,
  ],
  [
    'a string amount',
    [fuel([coin({ match: { type: 'currency', unit: 'gp', amount: '5' } })])],
    null,
  ],
];

describe('a material or option that does not parse', () => {
  for (const [name, authored, kept] of FAULTS) {
    it(`keeps ${name} with only its known keys and raises iterativeInvalidEntry`, () => {
      const materials = normalizedMaterials(structuredClone(authored));
      assert.deepEqual(materials, kept ?? authored, 'kept as authored, never dropped');
      assert.ok(actionEntryFaults({ materials }).length > 0, 'the fault is reported');
      assert.ok(actionCodes(structuredClone(authored)).includes('iterativeInvalidEntry'));
      assert.deepEqual(normalizedMaterials(materials), materials, 'a second pass changes nothing');
    });
  }

  it('drops unknown keys from an option kept as authored', () => {
    const authored = [fuel([coal({ quantity: 0, junk: 1, match: { ...coal().match, junk: 1 } })])];
    assert.deepEqual(normalizedMaterials(authored), [fuel([coal({ quantity: 0 })])]);
  });

  it('keeps a material’s parsing options normalized beside one kept as authored', () => {
    const authored = [fuel([{ ...coal(), junk: 1 }, coin({ quantity: 'x', id: 'Coin' })])];
    assert.deepEqual(normalizedMaterials(authored), [
      fuel([coal(), coin({ quantity: 'x', id: 'Coin' })]),
    ]);
  });

  it('normalizes the parsing options of a material that is itself kept as authored', () => {
    const authored = [fuel([{ ...coal(), junk: 1, quantity: undefined }, coin()], 'Fuel')];
    assert.deepEqual(normalizedMaterials(authored), [
      fuel([coal({ quantity: 1 }), coin()], 'Fuel'),
    ]);
  });

  it('raises iterativeInvalidEntry for an infinite amount, never a finite one', () => {
    const infinite = coin({ match: { type: 'currency', unit: 'gp', amount: Infinity } });
    const authored = [fuel([infinite])];
    assert.deepEqual(
      actionEntryFaults({ materials: authored }).map(({ kind, fault }) => [kind, fault]),
      [['materialOption', 'amount']]
    );
    assert.ok(actionCodes(authored).includes('iterativeInvalidEntry'));
  });

  it('keeps the 33rd material with its known keys and raises iterativeInvalidEntry', () => {
    const many = Array.from({ length: ACTION_MATERIAL_LIMIT + 1 }, (_, n) =>
      fuel([coal()], `m${n}`)
    );
    many.at(-1).junk = 1;
    const materials = normalizedMaterials(many);
    assert.equal(materials.length, ACTION_MATERIAL_LIMIT + 1);
    assert.deepEqual(materials.at(-1), fuel([coal()], `m${ACTION_MATERIAL_LIMIT}`));
    assert.deepEqual(
      actionEntryFaults({ materials }).map(({ kind, fault }) => [kind, fault]),
      [['material', 'limit']]
    );
    assert.ok(actionCodes(many).includes('iterativeInvalidEntry'));
  });

  it('keeps a present non-array materials as authored and raises iterativeInvalidEntry', () => {
    assert.deepEqual(normalizedMaterials({ fuel: 1 }), { fuel: 1 });
    assert.deepEqual(normalizedMaterials('coal'), 'coal');
    assert.ok(actionCodes({ fuel: 1 }).includes('iterativeInvalidEntry'));
  });
});

describe('the library version', () => {
  it('is pinned, and a version-1, -2 or unversioned library reads as this version with no materials', () => {
    assert.equal(ITERATIVE_LIBRARY_VERSION, 3);
    for (const version of [1, 2, undefined]) {
      const read = normalizeIterativeLibrary({ ...libraryWith(undefined), version });
      assert.equal(read.version, ITERATIVE_LIBRARY_VERSION);
      assert.ok(!Object.hasOwn(read.actions[0], 'materials'));
      assert.deepEqual(normalizeIterativeLibrary(read), read, 'a second normalization is equal');
    }
  });

  it('keeps a newer library verbatim and refuses it on import', () => {
    const newer = {
      ...libraryWith([{ id: 'Bad' }]),
      version: ITERATIVE_LIBRARY_VERSION + 1,
      futureKey: true,
    };
    assert.deepEqual(normalizeIterativeLibrary(newer), newer);
    assert.equal(importModeRefusal({ iterative: newer })?.reason, 'iterativeVersionUnsupported');
    assert.equal(importModeRefusal({ iterative: libraryWith([fuel()]) }), null);
  });
});
