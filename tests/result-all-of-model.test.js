/**
 * The result-side All-of Alternative as persisted and validated: its shape, the one-row
 * normalization, id uniqueness across a group's rows, the root and nesting refusals, and the
 * recipe modes and salvage results that refuse it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => 'minted', getProperty: () => undefined } },
  game: { user: { isGM: true }, actors: [], fabricate: null },
});

const { Result, RESULT_ISSUE_CODES: CODES } = await import('../src/models/Result.js');
const { Recipe } = await import('../src/models/Recipe.js');
const { RECIPE_MODE_ISSUE_CODES } = await import('../src/systems/resolutionModeIssueCodes.js');
const { validateAllOfAlternatives } = await import('../src/systems/recipeValidation.js');
const { normalizeSalvageResult } = await import('../src/systems/normalize/salvage.js');
const { evaluateSystemValidation } = await import('../src/systems/systemValidation.js');
const { systemValidationGroups } =
  await import('../src/ui/svelte/apps/manager/systemValidationGroups.js');

const gem = (id = 'gem', extra = {}) => ({ id, componentId: 'gem', quantity: 2, ...extra });
const coin = (id = 'coin', extra = {}) => ({ id, kind: 'currency', unit: 'gp', ...extra });
const bundle = (id = 'bundle', rows = [gem('r1'), coin('r2')], extra = {}) => ({
  id,
  allOf: rows,
  ...extra,
});
const range = (from, to) => ({ selectionRange: { from, to } });

const rolled = (alternatives) => ({
  id: 'loot',
  chooser: 'rolled',
  selectionFormula: '1d10',
  alternatives,
});

const codes = (payload) => new Result(payload).validate().issues.map((issue) => issue.code);
const coded = (payload) =>
  new Result(payload).validate().issues.map(({ code, params }) => ({ code, params }));

describe('Result normalization', () => {
  it('holds an All-of member as a Result whose rows are Results without a range', () => {
    const group = new Result(
      rolled([
        bundle('bundle', [gem('r1', range(1, 2)), coin('r2')], range(1, 5)),
        gem('g', range(6, 10)),
      ])
    );
    const [all] = group.alternatives;
    assert.ok(all.allOf.every((row) => row instanceof Result));
    assert.deepEqual(all.selectionRange, { from: 1, to: 5 });
    assert.ok(all.allOf.every((row) => row.selectionRange === null));
  });

  it('serializes an All-of member as its id, rows and range alone', () => {
    const json = new Result(
      rolled([bundle('bundle', undefined, range(1, 5)), gem('g', range(6, 10))])
    ).toJSON();
    assert.deepEqual(Object.keys(json.alternatives[0]), ['id', 'allOf', 'selectionRange']);
    const unrolled = new Result({ id: 'pick', alternatives: [bundle(), gem('g')] }).toJSON();
    assert.deepEqual(Object.keys(unrolled.alternatives[0]), ['id', 'allOf']);
  });

  it('normalizes a one-row All-of to that row, which keeps its id and takes the range', () => {
    const group = new Result(
      rolled([bundle('bundle', [gem('r1')], range(1, 5)), gem('g', range(6, 10))])
    );
    const [row] = group.alternatives;
    assert.equal(row.allOf, null);
    assert.equal(row.id, 'r1');
    assert.deepEqual(row.selectionRange, { from: 1, to: 5 });
  });

  it('round-trips a recipe holding an All-of byte-stable', () => {
    const recipe = new Recipe({
      id: 'r',
      name: 'Hoard',
      craftingSystemId: 'sys',
      resultGroups: [
        {
          id: 'rg',
          results: [rolled([bundle('bundle', undefined, range(1, 5)), gem('g', range(6, 10))])],
        },
      ],
    });
    const json = recipe.toJSON();
    const again = new Recipe(JSON.parse(JSON.stringify(json))).toJSON();
    assert.equal(JSON.stringify(again), JSON.stringify(json));
  });
});

describe('Result.validate', () => {
  it('accepts a group offering a valid All-of, its range read on the ladder', () => {
    assert.deepEqual(codes({ id: 'pick', alternatives: [bundle(), gem('g')] }), []);
    assert.deepEqual(
      codes(rolled([bundle('bundle', undefined, range(1, 5)), gem('g', range(6, 10))])),
      []
    );
  });

  it('refuses an All-of at the root', () => {
    assert.deepEqual(codes(bundle()), [CODES.ALL_OF_AT_ROOT]);
  });

  it('refuses ids repeated across the members and the All-of rows', () => {
    for (const alternatives of [
      [bundle('bundle', [gem('g'), coin('r2')]), gem('g')],
      [bundle('bundle', [gem('r1'), coin('r1')]), gem('g')],
      [bundle('g'), gem('g')],
    ]) {
      assert.ok(codes({ id: 'pick', alternatives }).includes(CODES.GROUP_DUPLICATE_IDS));
    }
  });

  it('refuses an empty All-of and names a nested or invalid row by its position', () => {
    assert.deepEqual(coded({ id: 'pick', alternatives: [gem('g'), bundle('b', [])] }), [
      { code: CODES.ALL_OF_TOO_FEW, params: { alternative: 2 } },
    ]);
    const nestedRows = [gem('r1'), { id: 'r2', alternatives: [] }];
    assert.deepEqual(coded({ id: 'pick', alternatives: [gem('g'), bundle('b', nestedRows)] }), [
      { code: CODES.ALTERNATIVE_NESTED, params: { alternative: 2, row: 2 } },
    ]);
    const innerAllOf = [gem('r1'), bundle('r2')];
    assert.deepEqual(codes({ id: 'pick', alternatives: [gem('g'), bundle('b', innerAllOf)] }), [
      CODES.ALTERNATIVE_NESTED,
    ]);
    const unnamed = [gem('r1'), { id: 'r2', kind: 'currency' }];
    assert.deepEqual(coded({ id: 'pick', alternatives: [gem('g'), bundle('b', unnamed)] }), [
      { code: CODES.CURRENCY_UNIT_MISSING, params: { alternative: 2, row: 2 } },
    ]);
  });
});

describe('validateAllOfAlternatives on results', () => {
  const recipeWith = (results, steps = []) =>
    new Recipe({
      id: 'r',
      name: 'Hoard',
      craftingSystemId: 'sys',
      resultGroups: [{ id: 'rg', name: 'Spoils', results }],
      steps,
    });
  const offering = () => [{ id: 'pick', alternatives: [bundle(), gem('g')] }];
  const issueCodes = (recipe, mode) =>
    validateAllOfAlternatives(recipe, mode).issues.map((issue) => issue.code);

  it('accepts the recipe-set modes', () => {
    for (const mode of ['simple', 'routedByIngredients', 'routedByCheck', undefined]) {
      assert.deepEqual(issueCodes(recipeWith(offering()), mode), [], mode);
    }
  });

  it('refuses alchemy and iterative, and leaves progressive to its own choice-group refusal', () => {
    for (const mode of ['alchemy', 'iterative']) {
      const validation = validateAllOfAlternatives(recipeWith(offering()), mode);
      assert.deepEqual(
        validation.issues.map(({ code, params }) => ({ code, params })),
        [{ code: RECIPE_MODE_ISSUE_CODES.RESULT_ALL_OF_MODE, params: { group: 'Spoils', mode } }]
      );
    }
    assert.deepEqual(issueCodes(recipeWith(offering()), 'progressive'), []);
  });

  it('refuses an All-of in a step result set too, and ignores a group without one', () => {
    const steps = [
      { id: 's1', ingredientSets: [], resultGroups: [{ id: 'srg', results: offering() }] },
    ];
    assert.deepEqual(issueCodes(recipeWith([gem('g')], steps), 'alchemy'), [
      RECIPE_MODE_ISSUE_CODES.RESULT_ALL_OF_MODE,
    ]);
    const plain = [{ id: 'pick', alternatives: [gem('a'), gem('b')] }];
    assert.deepEqual(issueCodes(recipeWith(plain), 'alchemy'), []);
  });

  it('raises an enable-blocking issue on the system Validation page, addressed to the results tab', () => {
    const system = { id: 'sys', name: 'Still', resolutionMode: 'alchemy' };
    const report = evaluateSystemValidation(system, {
      recipes: [recipeWith(offering())],
      components: [],
    });
    const code = RECIPE_MODE_ISSUE_CODES.RESULT_ALL_OF_MODE;
    const issue = report.issues.find((entry) => entry.code === code);
    assert.ok(issue, 'the refusal reaches the report');
    assert.deepEqual(
      [issue.kind, issue.severity, issue.blocks, issue.entityId, issue.nav.tab],
      ['recipe', 'critical', 'enable', 'r', 'results']
    );
    const asked = [];
    systemValidationGroups(report, {
      system,
      text: (key, fallback) => {
        asked.push(key);
        return fallback;
      },
    });
    assert.ok(asked.some((key) => key.endsWith('.IssueResultAllOfMode')));
  });
});

describe('salvage results', () => {
  it('refuses an All-of at the normalizer', () => {
    assert.equal(normalizeSalvageResult(bundle()), null);
    assert.ok(normalizeSalvageResult(gem('g')));
  });
});
