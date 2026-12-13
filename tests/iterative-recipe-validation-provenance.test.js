/**
 * The iterative recipe Validation tab's provenance: each result set's routes, numbered
 * per step across its sets by authored Produced-when line, the Requirements names, the checks the
 * readiness mapper emits for them, and the words each row reads.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

installFoundryEnv();

const { iterativeReadinessInput } = await import('../src/ui/model/iterativeRecipeIssues.js');
const { iterativeRecipeReadiness } =
  await import('../src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipeReadiness.js');
const { blocksEnable, countRecipeReadiness, evaluateRecipeReadiness } =
  await import('../src/ui/svelte/apps/manager/recipe/recipeReadiness.js');
const { prerequisiteNamesOf } =
  await import('../src/ui/svelte/apps/manager/iterative/prerequisitePicks.js');
const { iterativeProvenanceLabel } =
  await import('../src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js');

const success = { end: 'success', rules: [] };
const failure = { end: 'failure' };
const group = (id, name, producedWhen = null, extra = {}) => ({
  id,
  name,
  results: [],
  ...(producedWhen !== null && { producedWhen }),
  ...extra,
});

/** The parity seed's shape: Steel scrap on step 1 route 1, Longsword on step 2 route 3. */
const SEED = {
  id: 'seed',
  steps: [
    { id: 'heat', name: 'Heat', resultGroups: [group('scrap', 'Steel scrap', [success])] },
    {
      id: 'forge',
      name: 'Forge',
      resultGroups: [
        group('bent', 'Bent blade', [failure, failure], { role: 'failure' }),
        group('sword', 'Longsword', [success]),
      ],
    },
  ],
};

const setsOf = (recipe) => iterativeReadinessInput([], recipe).resultSets;
const routesOf = (recipe) => setsOf(recipe).map((set) => set.routes);
const SLOTTED = createKeyedI18n({ fillSlots: true });
const words = (check) => iterativeProvenanceLabel(check, (key) => SLOTTED.localize(key));
const VALIDATION = 'FABRICATE.Admin.Manager.Recipe.Validation';
const said = (key, data = {}) => rendered(`${VALIDATION}.${key}`, data);
const requires = (names) => said('CheckIterativeRequires', { names });
const produced = (name, sources) => said('CheckIterativeResultSetProduced', { name, sources });
const stepRoute = (n, m) =>
  said('CheckIterativeResultSetStepRoute', { n: String(n), m: String(m) });
const route = (m) => said('CheckIterativeResultSetRoute', { m: String(m) });

describe('the result sets of an iterative recipe', () => {
  it('numbers routes per step across its sets, so the seed reads step 1 route 1 and step 2 route 3', () => {
    assert.deepEqual(setsOf(SEED), [
      {
        id: 'scrap',
        stepIndex: 0,
        setIndex: 0,
        name: 'Steel scrap',
        routes: [{ step: 0, route: 1 }],
      },
      {
        id: 'bent',
        stepIndex: 1,
        setIndex: 0,
        name: 'Bent blade',
        routes: [
          { step: 1, route: 1 },
          { step: 1, route: 2 },
        ],
      },
      {
        id: 'sword',
        stepIndex: 1,
        setIndex: 1,
        name: 'Longsword',
        routes: [{ step: 1, route: 3 }],
      },
    ]);
  });

  it('gives a recipe without steps a null step, and one explicit step its index', () => {
    const single = { resultGroups: [group('a', 'A', [success, failure])] };
    assert.deepEqual(setsOf(single)[0].stepIndex, null);
    assert.deepEqual(routesOf(single), [
      [
        { step: null, route: 1 },
        { step: null, route: 2 },
      ],
    ]);
    const one = { steps: [{ id: 's', resultGroups: [group('a', 'A', [success])] }] };
    assert.deepEqual(routesOf(one), [[{ step: 0, route: 1 }]]);
    const check = iterativeRecipeReadiness(iterativeReadinessInput([], one)).checks.find((entry) =>
      entry.id.startsWith('iterativeResultSet:')
    );
    assert.equal(check.id, 'iterativeResultSet:0:0');
    assert.equal(words(check), produced('A', stepRoute(1, 1)));
  });

  it('counts only well-formed lines, and no or malformed lines give no route', () => {
    const recipe = {
      resultGroups: [
        group('none', 'None'),
        group('odd', 'Odd', 'success'),
        group('bad', 'Bad', [{ end: 'maybe' }, null, { end: 'success', rules: 'x' }]),
        group('mixed', 'Mixed', [{ end: 'nope' }, failure]),
      ],
    };
    assert.deepEqual(routesOf(recipe), [[], [], [], [{ step: null, route: 1 }]]);
    assert.deepEqual(setsOf({ resultGroups: [] }), []);
    assert.deepEqual(setsOf(null), []);
  });

  it('names a set by its trimmed authored name, blank when unnamed or whitespace', () => {
    const recipe = {
      resultGroups: [group('a', ' Ingot '), group('a', null), group('', ' \t ')],
    };
    assert.deepEqual(
      setsOf(recipe).map(({ id, name }) => [id, name]),
      [
        ['a', 'Ingot'],
        ['a', ''],
        ['', ''],
      ]
    );
  });
});

describe('the Requirements names', () => {
  const library = [
    { id: 'smith', name: 'Proficient with Smith’s Tools' },
    { id: 'lab', label: 'Lab access' },
    { id: 'bare' },
  ];

  it('resolves in id order through name, label, then id', () => {
    assert.deepEqual(prerequisiteNamesOf(['bare', 'smith', 'lab'], library), [
      'bare',
      'Proficient with Smith’s Tools',
      'Lab access',
    ]);
  });

  it('names nobody for an absent or empty list, with or without a library', () => {
    assert.deepEqual(prerequisiteNamesOf(undefined, undefined), []);
    assert.deepEqual(prerequisiteNamesOf([], library), []);
  });

  it('is null for a partly unresolved list, a non-list, or ids without a library', () => {
    assert.equal(prerequisiteNamesOf(['smith', 'gone'], library), null);
    assert.equal(prerequisiteNamesOf('smith', library), null);
    assert.equal(prerequisiteNamesOf(['smith'], undefined), null);
  });
});

describe('the provenance checks', () => {
  const checksOf = (input) =>
    iterativeRecipeReadiness(input).checks.filter((check) => !check.id.startsWith('iterativeStep'));

  it('emits one ownerless check per set, unsatisfied when the set has no route', () => {
    const input = iterativeReadinessInput([], {
      resultGroups: [group('a', 'A', [success]), group('b', 'B')],
    });
    const checks = checksOf(input).filter((check) => check.id.startsWith('iterativeResultSet:'));
    assert.deepEqual(
      checks.map(({ id, satisfied, owners }) => [id, satisfied, owners]),
      [
        ['iterativeResultSet:single:0', true, []],
        ['iterativeResultSet:single:1', false, []],
      ]
    );
    assert.deepEqual(
      checksOf(iterativeReadinessInput([], SEED))
        .map((check) => check.id)
        .slice(1),
      ['iterativeResultSet:0:0', 'iterativeResultSet:1:0', 'iterativeResultSet:1:1']
    );
  });

  it('emits the Requirements pass from the input alone', () => {
    const named = (prerequisiteNames) =>
      checksOf(iterativeReadinessInput([], SEED, { prerequisiteNames })).filter(
        (check) => check.id === 'iterativeRequirements'
      );
    assert.deepEqual(named(['Smithing']), [
      { id: 'iterativeRequirements', satisfied: true, owners: [], prerequisiteNames: ['Smithing'] },
    ]);
    assert.equal(named([]).length, 1);
    assert.equal(named(null).length, 0, 'an unresolved list suppresses it, issue or none');
    assert.equal(checksOf(iterativeReadinessInput([], SEED)).length, 4, 'no names, no row');
  });

  it('adds nothing for an input without the new keys', () => {
    assert.deepEqual(
      iterativeRecipeReadiness({ issues: [], steps: [], counterIds: [] }).checks.map((c) => c.id),
      ['iterativeCounters', 'iterativeStep:single']
    );
  });

  it('counts a never-produced set as a warning that does not block enabling', () => {
    const recipe = {
      name: 'Blade',
      ingredientSets: [{ id: 'i', ingredients: [] }],
      resultGroups: [group('a', 'A', [success]), group('b', 'B')],
    };
    const iterative = iterativeReadinessInput([], recipe, { prerequisiteNames: [] });
    const readiness = evaluateRecipeReadiness(recipe, { iterative });
    const base = countRecipeReadiness(evaluateRecipeReadiness(recipe));
    const counts = countRecipeReadiness(readiness);
    assert.equal(counts.warnings, base.warnings + 1);
    assert.equal(counts.blocking, base.blocking);
    assert.equal(
      blocksEnable(readiness.issues),
      blocksEnable(evaluateRecipeReadiness(recipe).issues)
    );
  });
});

describe('the provenance words', () => {
  const setCheck = (resultSet) => ({ id: `iterativeResultSet:x:${resultSet.setIndex}`, resultSet });

  it('reads Requires with the names, else that any character can attempt it', () => {
    const requirements = (prerequisiteNames) => ({
      id: 'iterativeRequirements',
      prerequisiteNames,
    });
    assert.equal(
      words(requirements(['Proficient with Smith’s Tools'])),
      requires('Proficient with Smith’s Tools')
    );
    assert.equal(words(requirements(['A', 'B'])), requires('A, B'));
    assert.equal(words(requirements([])), said('CheckIterativeAnyCharacter'));
  });

  it('names each source, by step and route or by route alone', () => {
    const [scrap, , sword] = setsOf(SEED);
    assert.equal(words(setCheck(scrap)), produced('Steel scrap', stepRoute(1, 1)));
    assert.equal(words(setCheck(sword)), produced('Longsword', stepRoute(2, 3)));
    const [single] = setsOf({ resultGroups: [group('a', 'Ingot', [failure, success])] });
    assert.equal(words(setCheck(single)), produced('Ingot', `${route(1)}, ${route(2)}`));
  });

  it('says a routeless set is never produced, under the Set placeholder when unnamed', () => {
    const [, blank] = setsOf({ resultGroups: [group('a', 'A', [success]), group('b', ' ')] });
    const placeholder = rendered(
      'FABRICATE.Admin.Manager.Component.SalvageEditor.GroupNamePlaceholder',
      { n: '2' }
    );
    assert.equal(
      words(setCheck(blank)),
      said('CheckIterativeResultSetNeverProduced', { name: placeholder })
    );
    assert.equal(words({ id: 'iterativeCounters' }), '');
  });
});
