/**
 * The Validation tab's report on an All-of Alternative on either side: too few parts or an empty
 * part blocks enabling, a repeated part and more than four parts are advice, and each issue
 * addresses its requirement and names the option, with its set in a step of several sets or its
 * choice group in a result set of several. A recipe without an All-of draws no row for it, and
 * every issue the module raises is worded in the language file.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  ALL_OF_ISSUE_LABELS,
  ALL_OF_ISSUES,
  RESULT_ALL_OF_ISSUES,
} from '../src/ui/svelte/apps/manager/recipe/recipeAllOfReadiness.js';
import {
  CHECK_TO_ISSUES,
  evaluateRecipeReadiness,
  recipeValidationRowStates,
} from '../src/ui/svelte/apps/manager/recipe/recipeReadiness.js';
import { setDisplayName } from '../src/ui/svelte/apps/manager/recipe/setDrafts.js';

const component = (componentId) => ({ quantity: 1, match: { type: 'component', componentId } });
const currency = (amount) => ({ quantity: 1, match: { type: 'currency', unit: 'gp', amount } });
const EMPTY = { quantity: 1, match: { type: 'component', componentId: null } };
const allOf = (...parts) => ({ allOf: parts });

/** The readiness of one set holding `groups`, naming parts from `componentOptions`. */
const readinessOf = (groups, extra = {}, componentOptions = []) =>
  evaluateRecipeReadiness(
    {
      name: 'Wrap',
      ingredientSets: [{ id: 's1', ingredientGroups: groups }],
      resultGroups: [{ id: 'r1', results: [component('axe')] }],
      ...extra,
    },
    { componentOptions }
  );
const allOfIssues = (readiness) =>
  readiness.issues.filter((issue) => ALL_OF_ISSUES.includes(issue.id));
const checkOf = (readiness) => readiness.checks.find((check) => check.id === 'allOfOptionsValid');

describe('an All-of Alternative’s readiness issues', () => {
  it('an empty part blocks enabling, naming the option and the requirement', () => {
    const readiness = readinessOf([
      { id: 'g1', name: 'Grip', options: [component('bone'), allOf(component('oak'), EMPTY)] },
    ]);
    assert.deepEqual(allOfIssues(readiness), [
      {
        id: 'allOfPartEmpty',
        severity: 'critical',
        blocks: 'enable',
        target: 'ingredients',
        params: { option: 2, name: 'Grip' },
        focusTarget: 'ingredient-group-g1-option-2',
      },
    ]);
    assert.equal(checkOf(readiness).satisfied, false);
  });

  it('a repeated part is advice, with no block, naming the part', () => {
    const [issue] = allOfIssues(
      readinessOf([{ id: 'g1', options: [allOf(component('oak'), component('oak'))] }], {}, [
        { id: 'oak', name: 'Oak Haft' },
      ])
    );
    assert.equal(issue.id, 'allOfPartRepeated');
    assert.equal(issue.severity, 'warning');
    assert.ok(!('blocks' in issue), 'no blocks key');
    assert.deepEqual(issue.params, { option: 1, requirement: 1, part: 'Oak Haft' });
  });

  it('names a repeated tag part by its tags, and a component without a name by its id', () => {
    const tags = { quantity: 1, match: { type: 'tags', tags: ['hide', 'raw'], tagMatch: 'any' } };
    const [byTags] = allOfIssues(readinessOf([{ id: 'g1', options: [allOf(tags, tags)] }]));
    assert.equal(byTags.params.part, 'hide, raw');
    const [byId] = allOfIssues(
      readinessOf([{ id: 'g1', options: [allOf(component('oak'), component('oak'))] }])
    );
    assert.equal(byId.params.part, 'oak');
  });

  it('one currency unit at two amounts is one subject listed twice', () => {
    const issues = allOfIssues(
      readinessOf([{ id: 'g1', options: [allOf(currency(2), currency(5))] }])
    );
    assert.deepEqual(
      issues.map((issue) => issue.id),
      ['allOfPartRepeated']
    );
  });

  it('more than four parts is advice, and four is not', () => {
    const parts = ['a', 'b', 'c', 'd', 'e'].map(component);
    const long = allOfIssues(readinessOf([{ id: 'g1', options: [allOf(...parts)] }]));
    assert.deepEqual(
      long.map(({ id, severity, blocks }) => ({ id, severity, blocks })),
      [{ id: 'allOfTooLong', severity: 'warning', blocks: undefined }]
    );
    const four = readinessOf([{ id: 'g1', options: [allOf(...parts.slice(0, 4))] }]);
    assert.deepEqual(allOfIssues(four), []);
    assert.equal(checkOf(four).satisfied, true);
  });

  it('numbers the requirement by its place in its set when it has no name', () => {
    const issues = allOfIssues(
      readinessOf([
        { id: 'g1', name: 'Grip', options: [component('bone')] },
        {
          id: 'g2',
          options: [component('hide'), component('bone'), allOf(EMPTY, component('oak'))],
        },
      ])
    );
    assert.deepEqual(issues[0].params, { option: 3, requirement: 2 });
    assert.equal(issues[0].focusTarget, 'ingredient-group-g2-option-3');
  });

  it('an All-of of fewer than two parts blocks enabling as too few, even with an empty part', () => {
    for (const parts of [[], [component('oak')], [EMPTY]]) {
      const readiness = readinessOf([{ id: 'g1', options: [allOf(...parts), component('bone')] }]);
      const issues = allOfIssues(readiness);
      assert.deepEqual(
        issues.map(({ id }) => id),
        ['allOfTooFew'],
        `${parts.length} part(s)`
      );
      const [issue] = issues;
      assert.equal(issue.blocks, 'enable');
      assert.equal(checkOf(readiness).satisfied, false);
    }
  });

  it('a currency part of no amount is an empty part, as the editor edges it', () => {
    const readiness = readinessOf([
      { id: 'g1', options: [allOf(component('oak'), currency(0)), component('bone')] },
    ]);
    assert.deepEqual(
      allOfIssues(readiness).map((issue) => issue.id),
      ['allOfPartEmpty']
    );
  });

  it('names the set when its step holds several, and not when it holds one', () => {
    const broken = { id: 'g1', options: [allOf(component('oak'), EMPTY), component('bone')] };
    const plain = { id: 'g0', options: [component('ash')] };
    for (const sets of [
      [
        { id: 's1', name: 'Salvage', ingredientGroups: [broken] },
        { id: 's2', ingredientGroups: [plain] },
      ],
      [
        { id: 's1', ingredientGroups: [plain] },
        { id: 's2', ingredientGroups: [broken] },
      ],
    ]) {
      const index = sets.findIndex((set) => set.ingredientGroups.includes(broken));
      const [issue] = allOfIssues(readinessOf([], { ingredientSets: sets }));
      assert.equal(issue.setName, setDisplayName(sets[index], index));
    }
    const [single] = allOfIssues(readinessOf([broken]));
    assert.ok(!('setName' in single), 'a single-set step names no set');
  });

  it('carries the step of a multi-step recipe', () => {
    const readiness = evaluateRecipeReadiness({
      name: 'Wrap',
      steps: [
        {
          id: 'st1',
          name: 'Bind',
          ingredientSets: [
            { id: 's1', ingredientGroups: [{ id: 'g1', options: [allOf(EMPTY, EMPTY)] }] },
          ],
          resultGroups: [{ id: 'r1' }],
        },
      ],
    });
    const [issue] = allOfIssues(readiness);
    assert.equal(issue.stepId, 'st1');
    assert.equal(issue.stepName, 'Bind');
  });

  it('a recipe without an All-of draws no row for it', () => {
    const readiness = readinessOf([{ id: 'g1', options: [component('oak'), component('bone')] }]);
    assert.equal(checkOf(readiness), undefined);
    assert.deepEqual(allOfIssues(readiness), []);
  });

  it('the check owns every issue, and an empty part makes its row block', () => {
    assert.deepEqual(CHECK_TO_ISSUES.allOfOptionsValid, ALL_OF_ISSUES);
    const rows = recipeValidationRowStates(
      readinessOf([{ id: 'g1', options: [allOf(component('oak'), EMPTY)] }])
    );
    const row = rows.find((entry) => entry.checkId === 'allOfOptionsValid');
    assert.equal(row.status, 'block');
    assert.equal(row.issue.id, 'allOfPartEmpty');
  });
});

describe('an All-of’s parts in either order', () => {
  it('[A,B] beside [B,A] still reads as duplicateAlternative', () => {
    const readiness = readinessOf([
      {
        id: 'g1',
        options: [
          allOf(component('oak'), component('hide')),
          allOf(component('hide'), component('oak')),
        ],
      },
    ]);
    const duplicates = readiness.issues.filter((issue) => issue.id === 'duplicateAlternative');
    assert.equal(duplicates.length, 1);
    assert.deepEqual(allOfIssues(readiness), []);
  });

  it('reads bare componentId parts as the match they save as, in either order', () => {
    const bare = (componentId) => ({ componentId, quantity: 1 });
    const readiness = readinessOf([
      { id: 'g1', options: [allOf(bare('oak'), bare('hide')), allOf(bare('hide'), bare('oak'))] },
    ]);
    const duplicates = readiness.issues.filter((issue) => issue.id === 'duplicateAlternative');
    assert.equal(duplicates.length, 1);
  });
});

describe('a result All-of’s readiness issue', () => {
  const row = (id, componentId = 'axe') => ({ id, componentId, quantity: 1 });
  /** The readiness of one result set, named `name` or not, holding a group of `alternatives`. */
  const resultsOf = (alternatives, name = '') =>
    readinessOf([{ id: 'g1', options: [component('bone')] }], {
      resultGroups: [{ id: 'r1', ...(name && { name }), results: [{ id: 'loot', alternatives }] }],
    });
  const raised = (readiness) =>
    readiness.issues.filter((issue) => issue.id === 'resultAllOfPartEmpty');

  it('an empty row blocks enabling, naming the option and the set’s place, on its box', () => {
    const readiness = resultsOf([row('a'), { id: 'kit', allOf: [row('k1'), row('k2', null)] }]);
    assert.deepEqual(raised(readiness), [
      {
        id: 'resultAllOfPartEmpty',
        severity: 'critical',
        blocks: 'enable',
        target: 'results',
        params: { option: 2, set: 1 },
        focusTarget: 'result-choice-loot-option-2',
      },
    ]);
    const check = readiness.checks.find(({ id }) => id === 'choiceGroupsValid');
    assert.equal(check.satisfied, false, 'under the choice groups’ own check');
    assert.ok(CHECK_TO_ISSUES.choiceGroupsValid.includes('resultAllOfPartEmpty'));
  });

  it('an All-of of fewer than two rows raises the too-few issue instead, named by its set', () => {
    const readiness = resultsOf([{ id: 'kit', allOf: [row('k1', null)] }, row('a')], 'Spoils');
    assert.deepEqual(raised(readiness), [], 'not the empty-row issue, though its row is empty');
    const few = readiness.issues.filter(({ id }) => id === 'resultAllOfTooFew');
    assert.equal(few.length, 1);
    assert.deepEqual(few[0].params, { option: 1, name: 'Spoils' });
    assert.equal(few[0].blocks, 'enable');
    assert.equal(few[0].focusTarget, 'result-choice-loot-option-1');
    assert.ok(CHECK_TO_ISSUES.choiceGroupsValid.includes('resultAllOfTooFew'));
  });

  it('places each option in its choice group when the set holds several', () => {
    const kit = { id: 'kit', allOf: [row('k1'), row('k2', null)] };
    const readiness = readinessOf([{ id: 'g1', options: [component('bone')] }], {
      resultGroups: [
        {
          id: 'r1',
          results: [
            { id: 'first', alternatives: [row('a'), kit] },
            { id: 'second', alternatives: [kit, row('b')] },
          ],
        },
      ],
    });
    assert.deepEqual(
      raised(readiness).map(({ params, focusTarget }) => [params, focusTarget]),
      [
        [{ option: 2, set: 1, group: 1 }, 'result-choice-first-option-2'],
        [{ option: 1, set: 1, group: 2 }, 'result-choice-second-option-1'],
      ]
    );
    assert.ok(!('group' in raised(resultsOf([row('a'), kit]))[0].params), 'one group, no place');
  });

  it('advises on a repeated row, named, and on more than four rows, and blocks on neither', () => {
    const advice = (readiness) =>
      readiness.issues
        .filter(({ id }) => RESULT_ALL_OF_ISSUES.includes(id))
        .map(({ id, severity, blocks, params }) => ({ id, severity, blocks, params }));
    const named = (alternatives) =>
      evaluateRecipeReadiness(
        {
          name: 'Wrap',
          ingredientSets: [
            { id: 's1', ingredientGroups: [{ id: 'g1', options: [component('bone')] }] },
          ],
          resultGroups: [{ id: 'r1', results: [{ id: 'loot', alternatives }] }],
        },
        {
          componentOptions: [{ id: 'axe', name: 'Hand Axe' }],
          systemRecipes: [{ id: 'r9', name: 'Tanning' }],
        }
      );
    const lesson = (id) => ({ id, kind: 'knowledge', recipeId: 'r9', quantity: 1 });
    for (const [parts, part] of [
      [[row('k1'), row('k2')], 'Hand Axe'],
      [[lesson('l1'), row('k1'), lesson('l2')], 'Tanning'],
    ]) {
      assert.deepEqual(advice(named([{ id: 'kit', allOf: parts }, row('a')])), [
        {
          id: 'resultAllOfPartRepeated',
          severity: 'warning',
          blocks: undefined,
          params: { option: 1, set: 1, part },
        },
      ]);
    }
    const rows = ['b', 'c', 'd', 'e'].map((id) => row(id, `c-${id}`));
    assert.deepEqual(advice(named([{ id: 'kit', allOf: rows }, row('a')])), []);
    assert.deepEqual(advice(named([{ id: 'kit', allOf: [...rows, row('f', 'c-f')] }, row('a')])), [
      {
        id: 'resultAllOfTooLong',
        severity: 'warning',
        blocks: undefined,
        params: { option: 1, set: 1 },
      },
    ]);
    for (const id of ['resultAllOfPartRepeated', 'resultAllOfTooLong']) {
      assert.ok(CHECK_TO_ISSUES.choiceGroupsValid.includes(id), `${id} under the choice check`);
    }
  });

  it('one coin unit at two amounts is one row listed twice, and a third listing adds nothing', () => {
    const coin = (id, quantity) => ({ id, kind: 'currency', unit: 'gp', quantity });
    const repeats = (parts) =>
      resultsOf([{ id: 'kit', allOf: parts }, row('a')]).issues.filter(
        ({ id }) => id === 'resultAllOfPartRepeated'
      );
    assert.deepEqual(
      repeats([coin('c1', 2), coin('c2', 5)]).map(({ params }) => params.part),
      ['gp']
    );
    assert.equal(repeats([row('k1'), row('k2'), row('k3')]).length, 1, 'one issue for three rows');
  });

  it('words a repeated taught recipe by its own keys, as nothing can be combined', () => {
    const lesson = (id) => ({ id, kind: 'knowledge', recipeId: 'r9', quantity: 1 });
    const repeated = (parts) =>
      resultsOf([{ id: 'kit', allOf: parts }, row('a')]).issues.find(
        ({ id }) => id === 'resultAllOfPartRepeated'
      );
    const taught = repeated([lesson('l1'), lesson('l2')]);
    assert.equal(taught.copy, 'resultAllOfKnowledgeRepeated');
    assert.deepEqual(
      ALL_OF_ISSUE_LABELS[taught.copy].filter((_, index) => index % 2 === 0),
      ['IssueResultAllOfKnowledgeRepeated', 'IssueResultAllOfKnowledgeRepeatedAt']
    );
    const item = repeated([row('k1'), row('k2')]);
    assert.ok(!('copy' in item), 'a repeated component keeps the combine advice');
  });

  it('a chosen currency or taught recipe names its subject, so nothing is raised', () => {
    const coin = { id: 'c', kind: 'currency', unit: 'gp', quantity: 2 };
    const lesson = { id: 'l', kind: 'knowledge', recipeId: 'r9', quantity: 1 };
    assert.deepEqual(
      raised(resultsOf([{ id: 'kit', allOf: [row('k1'), coin, lesson] }, row('a')])),
      []
    );
  });
});

describe('a failing check row’s owner', () => {
  const resultSet = (id, alternatives) => ({ id, results: [{ id: `${id}-loot`, alternatives }] });
  const item = (id, componentId = 'axe') => ({ id, componentId, quantity: 1 });
  const checkRow = (resultGroups) =>
    recipeValidationRowStates(
      readinessOf([{ id: 'g1', options: [component('bone')] }], { resultGroups })
    ).find(({ checkId }) => checkId === 'choiceGroupsValid');

  it('blocks on a later set’s too-few option over an earlier set’s repeated row', () => {
    const row = checkRow([
      resultSet('r1', [{ id: 'kit', allOf: [item('k1'), item('k2')] }, item('a')]),
      resultSet('r2', [{ id: 'kit2', allOf: [item('k3')] }, item('b')]),
    ]);
    assert.equal(row.status, 'block');
    assert.equal(row.issue.id, 'resultAllOfTooFew');
  });

  it('blocks on a later option’s too-few rows over an earlier option’s repeat', () => {
    const row = checkRow([
      resultSet('r1', [
        { id: 'kit', allOf: [item('k1'), item('k2')] },
        { id: 'kit2', allOf: [item('k3', 'hoe')] },
      ]),
    ]);
    assert.equal(row.status, 'block');
    assert.equal(row.issue.id, 'resultAllOfTooFew');
  });

  it('warns on a complete recipe’s repeated result, under a check worded for advice too', () => {
    const row = checkRow([
      resultSet('r1', [{ id: 'kit', allOf: [item('k1'), item('k2')] }, item('a')]),
    ]);
    assert.equal(row.status, 'warn');
    assert.equal(row.issue.id, 'resultAllOfPartRepeated');
    const lang = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
    const checks = lang.FABRICATE.Admin.Manager.Recipe.Validation;
    assert.equal(typeof checks.CheckChoiceGroupsValid, 'string', 'the check has a lang key');
    assert.doesNotMatch(
      checks.CheckChoiceGroupsValid,
      /\bvalid\b/i,
      'it reads as advice, not a verdict'
    );
  });
});

describe('the All-of readiness copy', () => {
  const lang = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
  const validation = lang.FABRICATE.Admin.Manager.Recipe.Validation;
  const pascal = (id) => id[0].toUpperCase() + id.slice(1);

  it('words every issue the module raises, named and by position, with its slots', () => {
    for (const id of ALL_OF_ISSUES) {
      const named = validation[`Issue${pascal(id)}`];
      const placed = validation[`Issue${pascal(id)}At`];
      assert.equal(typeof named, 'string', `${id} has a lang key`);
      assert.equal(typeof placed, 'string', `${id} has a positional lang key`);
      for (const sentence of [named, placed])
        assert.match(sentence, /\{option\}/, `${id} names the option`);
      assert.match(named, /\{name\}/, `${id} names the requirement`);
      assert.match(placed, /\{requirement\}/, `${id} places the requirement`);
    }
    for (const sentence of [
      validation.IssueAllOfPartRepeated,
      validation.IssueAllOfPartRepeatedAt,
    ]) {
      assert.match(sentence, /\{part\}/, 'the repeated part is named');
    }
    assert.equal(typeof validation.CheckAllOfOptionsValid, 'string', 'the check has a lang key');
    for (const id of RESULT_ALL_OF_ISSUES) {
      assert.match(validation[`Issue${pascal(id)}`], /\{name\}.*\{option\}/, `${id} by name`);
      assert.match(validation[`Issue${pascal(id)}At`], /\{set\}.*\{option\}/, `${id} by place`);
    }
    assert.match(validation.IssueResultAllOfPartRepeated, /\{part\}/);
    assert.match(validation.IssueResultAllOfPartRepeatedAt, /\{part\}/);
    for (const key of [
      'IssueResultAllOfKnowledgeRepeated',
      'IssueResultAllOfKnowledgeRepeatedAt',
    ]) {
      assert.match(validation[key], /\{part\}/, key);
      assert.notEqual(validation[key], validation[key.replace('Knowledge', 'Part')], key);
    }
    assert.match(validation.OptionInChoice, /\{option\}.*\{group\}|\{group\}.*\{option\}/);
    assert.match(validation.IssueResultAllOfPartEmpty, /\{name\}.*\{option\}/);
    assert.match(validation.IssueResultAllOfPartEmptyAt, /\{set\}.*\{option\}/);
    assert.match(validation.IssueResultAllOfTooFew, /\{name\}.*\{option\}/);
    assert.match(validation.IssueResultAllOfTooFewAt, /\{set\}.*\{option\}/);
    assert.notEqual(
      validation.IssueResultAllOfTooFew,
      validation.IssueResultAllOfPartEmpty,
      'too few rows is worded apart from an empty row'
    );
  });
});
