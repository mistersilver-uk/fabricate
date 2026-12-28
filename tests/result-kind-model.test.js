/**
 * The `Result` kinds (`component`, `currency`, `knowledge`) as persisted, validated,
 * imported and refused at the gathering, salvage and progressive boundaries.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

Object.assign(globalThis, { foundry: { utils: { randomID: () => 'minted' } } });
Object.assign(globalThis, { game: { time: { worldTime: 0 } } });

const { Result, RESULT_ISSUE_CODES: CODES } = await import('../src/models/Result.js');
const { Recipe } = await import('../src/models/Recipe.js');
const { gatheringResultAmountErrors } = await import('../src/systems/gatheringResultGroups.js');
const { normalizeSalvageResult } = await import('../src/systems/normalize/salvage.js');
const { ResolutionModeService } = await import('../src/systems/ResolutionModeService.js');
const { REFERENCE_KINDS, rebindCopyRecipeIds, resolveImportReferences } =
  await import('../src/systems/importReferenceResolver.js');
const { versionedResultPlan } = await import('../src/systems/resultKindAward.js');
const { awardHistory } = await import('../src/systems/resultKindAward.js');
const { attachAwardReceipts, historyEvidenceFields } =
  await import('../src/systems/runHistoryEvidence.js');

/** `Result.toJSON` strings captured at the base commit (9e3c4ed97) for these inputs. */
const BASE_RESULTS = [
  [
    { id: 'r1', componentId: 'ore', quantity: 2 },
    '{"id":"r1","componentId":"ore","systemItemId":"ore","itemUuid":null,"quantity":2,"propertyMacroUuid":null}',
  ],
  [
    {
      id: 'r2',
      systemItemId: 'ore',
      quantity: 3,
      quantityFormula: '1d4+1',
      propertyMacroUuid: 'Macro.x',
    },
    '{"id":"r2","componentId":"ore","systemItemId":"ore","itemUuid":null,"quantity":3,"quantityFormula":"1d4+1","propertyMacroUuid":"Macro.x"}',
  ],
  [
    { id: 'r3', itemUuid: 'Item.abc', quantity: 1 },
    '{"id":"r3","componentId":null,"systemItemId":null,"itemUuid":"Item.abc","quantity":1,"propertyMacroUuid":null}',
  ],
];

const currency = (extra = {}) => ({
  id: 'c1',
  kind: 'currency',
  unit: 'gp',
  quantity: 25,
  ...extra,
});
const knowledge = (extra = {}) => ({ id: 'k1', kind: 'knowledge', recipeId: 'taught', ...extra });

test('a component-kind Result re-serialises byte-identically and gains no new key', () => {
  for (const [input, base] of BASE_RESULTS) {
    assert.equal(JSON.stringify(new Result(input).toJSON()), base);
    assert.equal(JSON.stringify(Result.fromJSON(JSON.parse(base)).toJSON()), base, 'round-trips');
  }
  const explicit = new Result({ id: 'r1', kind: 'component', componentId: 'ore', quantity: 2 });
  assert.equal(JSON.stringify(explicit.toJSON()), BASE_RESULTS[0][1], 'component is the absence');
});

test('a component-only Recipe, step record and award plan are byte-identical', () => {
  const recipe = new Recipe({
    id: 'recipe',
    name: 'Tonic',
    craftingSystemId: 'sys',
    ingredientSets: [{ id: 'set', ingredientGroups: [] }],
    resultGroups: [{ id: 'g', name: 'Out', results: [BASE_RESULTS[0][0]] }],
  });
  const json = JSON.stringify(recipe.toJSON());
  assert.equal(JSON.stringify(Recipe.fromJSON(JSON.parse(json)).toJSON()), json);
  assert.ok(!json.includes('"kind"'), 'no kind key is written for a component');

  const step = { status: 'succeeded', createdResults: [] };
  assert.deepEqual(historyEvidenceFields(step), {}, 'no credit or grant key appears');
  const items = attachAwardReceipts([], []);
  assert.equal(JSON.stringify(awardHistory(items)), '{"createdResults":[]}');

  const plan = versionedResultPlan([{ results: [BASE_RESULTS[0][0], BASE_RESULTS[2][0]] }]);
  assert.equal(
    JSON.stringify(plan),
    '[{"resultId":"r1","componentId":"ore","itemUuid":null,"quantity":2},' +
      '{"resultId":"r3","componentId":null,"itemUuid":"Item.abc","quantity":1}]'
  );
});

test('every kind round-trips its own fields and omits the rest', () => {
  for (const payload of [
    currency(),
    currency({ label: 'Guild bounty', reason: 'For the commission', quantityFormula: '2d6' }),
    knowledge(),
  ]) {
    const json = new Result(payload).toJSON();
    assert.deepEqual(new Result(json).toJSON(), json);
    for (const [key, value] of Object.entries(payload)) assert.equal(json[key], value, key);
  }
  assert.equal(new Result(knowledge({ quantity: 7 })).quantity, 1, 'knowledge persists one');
  assert.ok(!('unit' in new Result(knowledge()).toJSON()), 'an absent unit is omitted');
});

test('the Result issue code table keeps its literal values', () => {
  assert.deepEqual(
    { ...CODES },
    {
      KIND_UNKNOWN: 'RESULT_KIND_UNKNOWN',
      COMPONENT_MISSING: 'RESULT_COMPONENT_MISSING',
      CURRENCY_UNIT_MISSING: 'RESULT_CURRENCY_UNIT_MISSING',
      KNOWLEDGE_RECIPE_MISSING: 'RESULT_KNOWLEDGE_RECIPE_MISSING',
      KNOWLEDGE_AMOUNT_ROLLED: 'RESULT_KNOWLEDGE_AMOUNT_ROLLED',
      LABEL_NOT_CURRENCY: 'RESULT_LABEL_NOT_CURRENCY',
      MACRO_NOT_COMPONENT: 'RESULT_MACRO_NOT_COMPONENT',
      QUANTITY_NOT_POSITIVE: 'RESULT_QUANTITY_NOT_POSITIVE',
      FORMULA_UNROLLABLE: 'RESULT_FORMULA_UNROLLABLE',
      FORMULA_NEVER_POSITIVE: 'RESULT_FORMULA_NEVER_POSITIVE',
      MACRO_UUID_INVALID: 'RESULT_MACRO_UUID_INVALID',
      GROUP_TOO_FEW: 'RESULT_GROUP_TOO_FEW',
      GROUP_DUPLICATE_IDS: 'RESULT_GROUP_DUPLICATE_IDS',
      ALTERNATIVE_NESTED: 'RESULT_ALTERNATIVE_NESTED',
      ALL_OF_AT_ROOT: 'RESULT_ALL_OF_AT_ROOT',
      ALL_OF_TOO_FEW: 'RESULT_ALL_OF_TOO_FEW',
      CHOOSER_UNKNOWN: 'RESULT_CHOOSER_UNKNOWN',
      AWARD_STRATEGY_UNKNOWN: 'RESULT_AWARD_STRATEGY_UNKNOWN',
      COUNT_NOT_WHOLE: 'RESULT_COUNT_NOT_WHOLE',
      COUNT_AMBIGUOUS: 'RESULT_COUNT_AMBIGUOUS',
      SELECTION_FORMULA_MISSING: 'RESULT_SELECTION_FORMULA_MISSING',
      LADDER_UNRANGED: 'RESULT_LADDER_UNRANGED',
      LADDER_FRACTION: 'RESULT_LADDER_FRACTION',
      LADDER_INVERTED: 'RESULT_LADDER_INVERTED',
      LADDER_OVERLAP: 'RESULT_LADDER_OVERLAP',
    }
  );
});

test('Result.validate requires each kind its own subject and refuses misplaced fields', () => {
  const codes = (payload) => new Result(payload).validate().issues.map((issue) => issue.code);
  assert.deepEqual(codes(currency()), []);
  assert.deepEqual(codes(knowledge()), []);
  assert.deepEqual(codes(currency({ unit: '' })), [CODES.CURRENCY_UNIT_MISSING]);
  assert.deepEqual(codes(knowledge({ recipeId: null })), [CODES.KNOWLEDGE_RECIPE_MISSING]);
  assert.deepEqual(codes(knowledge({ quantityFormula: '1d4' })), [CODES.KNOWLEDGE_AMOUNT_ROLLED]);
  assert.deepEqual(codes(knowledge({ label: 'x' })), [CODES.LABEL_NOT_CURRENCY]);
  assert.deepEqual(codes(currency({ propertyMacroUuid: 'Macro.m' })), [CODES.MACRO_NOT_COMPONENT]);
  const unknown = new Result({ id: 'a', kind: 'activity', quantity: 1 }).validate();
  assert.deepEqual(
    unknown.issues.map(({ code, params }) => ({ code, params })),
    [{ code: CODES.KIND_UNKNOWN, params: { kind: 'activity' } }]
  );
  assert.deepEqual(codes({ id: 'a', quantity: 1 }), [CODES.COMPONENT_MISSING]);
  const several = new Result(knowledge({ recipeId: null, label: 'x', quantity: -1 })).validate();
  assert.deepEqual(
    several.errors,
    several.issues.map((issue) => issue.message)
  );
});

test('replace mode keeps every kind, copy mode remaps a taught recipe', async () => {
  const payload = () => ({
    system: { components: [], recipeItemDefinitions: [] },
    currencyConfig: { units: [{ id: 'gp' }] },
    recipes: [
      { id: 'taught', name: 'Taught', resultGroups: [] },
      {
        id: 'teacher',
        name: 'Teacher',
        resultGroups: [
          { results: [knowledge(), currency(), knowledge({ id: 'k2', recipeId: 'gone' })] },
        ],
        steps: [
          { resultGroups: [{ results: [knowledge({ id: 'k3' }), currency({ unit: 'mark' })] }] },
        ],
      },
    ],
  });
  const replaced = await resolveImportReferences(payload());
  assert.deepEqual(replaced.resolved.recipes, payload().recipes, 'replace mode keeps each kind');

  let next = 0;
  const copied = rebindCopyRecipeIds(payload(), { generateId: () => `copy-${++next}` });
  const [taught, teacher] = copied.recipes;
  assert.equal(taught.id, 'copy-1');
  assert.equal(teacher.resultGroups[0].results[0].recipeId, 'copy-1', 'top level');
  assert.equal(teacher.steps[0].resultGroups[0].results[0].recipeId, 'copy-1', 'per step');
  assert.equal(teacher.resultGroups[0].results[2].recipeId, 'gone', 'an absent id stays');

  const reported = (await resolveImportReferences(copied)).unresolvedReferences;
  assert.deepEqual(
    reported.map(({ kind, referenceValue }) => [kind, referenceValue]),
    [
      [REFERENCE_KINDS.RECIPE_LINK, 'gone'],
      [REFERENCE_KINDS.CURRENCY_UNIT, 'mark'],
    ]
  );
});

test('a raw gathering or salvage payload carrying another kind is refused', () => {
  const errorsOf = (result, shape = {}) =>
    gatheringResultAmountErrors([{ id: 'g', results: [result] }], null, shape);
  assert.deepEqual(errorsOf({ id: 'r', componentId: 'ore' }), []);
  assert.deepEqual(errorsOf(currency()), [], 'a gathering result set may award a currency');
  const [notComponent, ...moreKind] = errorsOf(knowledge());
  const [choiceGroup, ...moreGroup] = errorsOf({ id: 'r', alternatives: [] }, { choices: false });
  assert.deepEqual([moreKind, moreGroup], [[], []], 'one refusal each');
  assert.notEqual(notComponent, choiceGroup, 'another kind and a choice group read differently');
  // A group's carrier kind is not read while it is a group, as `Result.validate` reads it.
  assert.deepEqual(errorsOf(knowledge({ alternatives: [] })), [choiceGroup]);
  assert.deepEqual(errorsOf(currency(), { currency: false }), [notComponent], 'not on a stage');

  assert.equal(normalizeSalvageResult({ id: 'r', componentId: 'ore' })?.componentId, 'ore');
  assert.equal(normalizeSalvageResult(currency()), null, 'a currency salvage row never enters');
  assert.equal(normalizeSalvageResult(knowledge()), null);
  assert.equal(normalizeSalvageResult({ id: 'r', componentId: 'ore', alternatives: [] }), null);
});

test('a progressive result group refuses a non-component kind', () => {
  const system = {
    id: 'sys',
    resolutionMode: 'progressive',
    craftingCheck: { progressive: { awardMode: 'equal', rollFormula: '1d20' } },
    components: [{ id: 'ore', difficulty: 2 }],
  };
  const service = new ResolutionModeService({ getSystem: () => system });
  const step = (results) => ({
    id: 's',
    name: 'Stage',
    ingredientSets: [{ id: 'set', ingredientGroups: [] }],
    resultGroups: [{ id: 'g', results }],
  });
  const recipe = (results) => ({
    craftingSystemId: 'sys',
    getExecutionSteps: () => [step(results)],
  });
  assert.equal(service.validateRecipe(recipe([{ id: 'r', componentId: 'ore' }])).valid, true);
  for (const reward of [currency(), knowledge()]) {
    const result = service.validateRecipe(recipe([{ id: 'r', componentId: 'ore' }, reward]));
    assert.deepEqual(
      result.issues.map(({ code, params }) => ({ code, params })),
      [{ code: 'RECIPE_PROGRESSIVE_RESULT_NOT_COMPONENT', params: { result: 2 } }]
    );
  }
});

test('a blank currency label or reason is trimmed away rather than written empty', () => {
  const json = new Result(currency({ label: '  ', reason: '' })).toJSON();
  assert.ok(!('label' in json), 'a whitespace label is absent');
  assert.ok(!('reason' in json), 'an empty reason is absent');
});

test('a recipe and salvage result store the property macro uuid trimmed, blank as null', () => {
  const stored = (propertyMacroUuid) => [
    new Result({ id: 'r', componentId: 'ore', propertyMacroUuid }).propertyMacroUuid,
    normalizeSalvageResult({ id: 'r', componentId: 'ore', propertyMacroUuid }).propertyMacroUuid,
  ];
  for (const [input, expected] of [
    [' Macro.x ', 'Macro.x'],
    [' '.repeat(3), null],
    ['', null],
    [null, null],
    [undefined, null],
  ]) {
    assert.deepEqual(stored(input), [expected, expected], JSON.stringify(input));
  }
  assert.deepEqual(stored(42), [42, 42], 'a non-string is kept for validation to refuse');
  const { issues } = new Result({ id: 'r', componentId: 'ore', propertyMacroUuid: 42 }).validate();
  assert.deepEqual(
    issues.map((issue) => issue.code),
    [CODES.MACRO_UUID_INVALID]
  );
  assert.deepEqual(
    new Result({ id: 'r', componentId: 'ore', propertyMacroUuid: ' Macro.x ' }).validate().errors,
    []
  );
});
