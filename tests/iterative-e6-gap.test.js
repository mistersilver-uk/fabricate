/**
 * Boundary and non-array cases of the E6 iterative model that `iterative-e6-normalize`,
 * `iterative-component-rule-references` and `iterative-step-state` leave open: each fault code at
 * its edge, a repeated or non-array authored list, the terms snapshot with no reachable action, and
 * the component-rule reference helpers on a hand-edited payload.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import { installFoundryStubs } from './helpers/worldScopeCorpus.js';

installFoundryEnv();
installFoundryStubs();

const { Recipe } = await import('../src/models/Recipe.js');
const { ITERATIVE_LIBRARY_VERSION, normalizeIterativeLibrary } =
  await import('../src/systems/normalize/iterativeLibrary.js');
const { actionAdjustmentFault } = await import('../src/systems/normalize/iterativeAdjustments.js');
const { startRuleFault } = await import('../src/systems/normalize/iterativeStartRules.js');
const { iterativeTermsEntry } = await import('../src/systems/iterative/iterativeTerms.js');
const {
  pruneComponentRules,
  reportIterativeComponentRuleReferences,
  rewriteIterativeComponentRuleReferences,
} = await import('../src/systems/iterativeComponentRuleReferences.js');
const { deleteComponentSet } = await import('../src/systems/manager/deleteCascades.js');

const library = (extra = {}) => normalizeIterativeLibrary({ counters: [], actions: [], ...extra });
const adjustment = (extra = {}) => ({
  id: 'halfCost',
  op: 'add',
  target: 'cost',
  amount: '1',
  ...extra,
});
const rule = (extra = {}) => ({ id: 'warm', counterId: 'heat', op: 'add', amount: '1', ...extra });

describe('actionAdjustmentFault at its edges', () => {
  const faults = [
    [{ id: 'Bad id' }, 'id'],
    [{ id: undefined }, 'id'],
    [{ from: { kind: 'action' } }, 'from'],
    [{ from: { kind: 'action', actionId: 'Bad id' } }, 'from'],
    [{ from: { kind: 'category' } }, 'from'],
    [{ from: ['all'] }, 'from'],
    [{ counterId: '' }, 'counterId'],
    [{ amount: Number.NaN }, 'amount'],
    [{ amount: undefined }, null],
    [{ amount: ' ' }, null],
    [{ when: 'always' }, 'when'],
    [{ when: ['all'] }, 'when'],
    [{ when: { combine: 'all', rules: 'x' } }, 'when'],
    [{ from: { kind: 'all' } }, null],
    [{ from: { kind: 'action', actionId: 'hammer' } }, null],
    [{ from: null, when: null, counterId: null }, null],
    [{ when: {} }, null],
    [{ when: { combine: 'any', rules: [] }, op: 'multiply', target: 'reduction' }, null],
    [{ op: 'subtract', target: 'increase', amount: 3 }, null],
  ];

  it('names each fault, and passes a well-formed entry', () => {
    for (const [extra, fault] of faults) {
      assert.equal(actionAdjustmentFault(adjustment(extra)), fault, JSON.stringify(extra));
    }
  });
});

describe('startRuleFault and the cap at their edges', () => {
  it('requires an id and a counter, however the counter is missing', () => {
    assert.equal(startRuleFault({}), 'id');
    assert.equal(startRuleFault(rule({ id: 'Bad id' })), 'id');
    assert.equal(startRuleFault(rule({ counterId: undefined })), 'counterId');
    assert.equal(startRuleFault(rule({ counterId: null })), 'counterId');
    assert.equal(startRuleFault(rule({ op: 'set' })), 'op');
    assert.equal(startRuleFault(rule({ amount: Number.POSITIVE_INFINITY })), 'amount');
    assert.equal(startRuleFault(rule()), null);
  });

  it('keeps only a positive finite cap, and reads per case-sensitively', () => {
    const read = library({
      componentRules: [
        {
          componentId: 'ore',
          rules: [
            rule({ id: 'a', cap: 2.5 }),
            rule({ id: 'b', cap: -2 }),
            rule({ id: 'c', cap: Number.NaN }),
            rule({ id: 'd', cap: Number.POSITIVE_INFINITY }),
            rule({ id: 'e', cap: true }),
            rule({ id: 'f', cap: '' }),
            rule({ id: 'g', per: 'ONCE', cap: 3 }),
          ],
        },
      ],
    });
    const [entry] = read.componentRules;
    assert.deepEqual(
      entry.rules.map(({ id, per, cap }) => [id, per, cap]),
      [
        ['a', 'unit', 2.5],
        ['b', 'unit', undefined],
        ['c', 'unit', undefined],
        ['d', 'unit', undefined],
        ['e', 'unit', undefined],
        ['f', 'unit', undefined],
        ['g', 'unit', 3],
      ]
    );
  });
});

describe('componentRules and the other E6 lists when repeated, mistyped or hand-edited', () => {
  it('de-duplicates by trimmed component id, the first entry winning', () => {
    const read = library({
      componentRules: [
        { componentId: ' ore ', rules: [rule()] },
        { componentId: 'ore', rules: [rule({ id: 'later' })] },
      ],
    });
    assert.deepEqual(read.componentRules, [
      { componentId: 'ore', rules: [{ ...rule(), per: 'unit' }] },
    ]);
  });

  it('drops an entry that is not an object or holds no rules, and keeps a mistyped list as authored', () => {
    const read = library({
      componentRules: [
        null,
        'ore',
        7,
        { componentId: 'ore', rules: 'warm' },
        { componentId: 'coal', rules: { warm: rule() } },
        { componentId: 'gem' },
      ],
    });
    assert.deepEqual(read.componentRules, [
      { componentId: 'ore', rules: 'warm' },
      { componentId: 'coal', rules: { warm: rule() } },
    ]);
  });

  it('lets an entry with no rules leave the component to a later entry that holds some', () => {
    const read = library({
      componentRules: [
        { componentId: 'ore', rules: [] },
        { componentId: 'ore', rules: [rule()] },
        { componentId: 'ore', rules: [rule({ id: 'later' })] },
      ],
    });
    assert.deepEqual(read.componentRules, [
      { componentId: 'ore', rules: [{ ...rule(), per: 'unit' }] },
    ]);
  });

  it('reads a library key that is not a list as absent, and never throws', () => {
    for (const value of ['x', 7, true, {}, { id: 'halfCost' }]) {
      const read = library({
        actionAdjustments: value,
        recipeValues: value,
        componentRules: value,
      });
      assert.deepEqual(Object.keys(read), ['version', 'counters', 'actions'], String(value));
    }
  });

  it('reads a step `values` that is not a list as absent', () => {
    for (const values of ['x', 7, { recipeValueId: 'quench', value: 1 }]) {
      const json = new Recipe({
        id: 'r-gap',
        name: 'Gap',
        steps: [{ id: 's-1', iterative: { values } }],
      }).toJSON();
      assert.ok(!Object.hasOwn(json.steps[0].iterative, 'values'), String(values));
    }
  });
});

describe('the terms snapshot with nothing reachable', () => {
  const componentOption = (componentId) => ({
    quantity: 1,
    match: { type: 'component', componentId },
  });
  const system = () => ({
    resolutionMode: 'iterative',
    iterative: {
      version: ITERATIVE_LIBRARY_VERSION,
      counters: [],
      actions: [{ id: 'stoke', prerequisiteIds: ['strong'] }],
      actionAdjustments: [
        { id: 'everyAction', op: 'add', target: 'cost', amount: '1', from: { kind: 'all' } },
        { id: 'unreadable', op: 'divide', target: 'cost', amount: '1' },
      ],
      componentRules: [
        { componentId: 'ore', rules: [{ id: 'warm', counterId: 'heat', op: 'add', amount: '1' }] },
      ],
    },
  });
  const store = {
    isSeeded: () => true,
    listCharacterPrerequisites: () => [{ id: 'strong', name: 'Strong', type: 'formula' }],
  };
  // A plain recipe object, with no `toJSON`, whose only step allows an action the library lacks.
  const recipe = {
    iterative: { counters: [], step: { actions: { mode: 'only', actionIds: ['ghost'] } } },
    ingredientSets: [{ ingredientGroups: [{ options: [componentOption('ore')] }] }],
  };

  it('matches no `from: all` adjustment and names no prerequisite, but keeps an unreadable one', () => {
    const { iterative } = iterativeTermsEntry(recipe, system(), store);
    assert.deepEqual(
      iterative.actionAdjustments.map((entry) => entry.id),
      ['unreadable']
    );
    assert.ok(!Object.hasOwn(iterative, 'prerequisites'));
  });

  it('reads a plain recipe object for its component options', () => {
    const { iterative } = iterativeTermsEntry(recipe, system(), store);
    assert.deepEqual(
      iterative.componentRules.map((entry) => entry.componentId),
      ['ore']
    );
  });
});

describe('the component-rule reference helpers on a hand-edited payload', () => {
  const systemWith = (componentRules) => ({
    iterative: { version: ITERATIVE_LIBRARY_VERSION, counters: [], actions: [], componentRules },
  });

  it('skip a componentRules that is not a list', () => {
    for (const value of ['x', 7, { componentId: 'ore' }]) {
      const system = systemWith(value);
      const pushed = [];
      rewriteIterativeComponentRuleReferences(system, () => 'moved');
      reportIterativeComponentRuleReferences(system, new Set(), (...args) => pushed.push(args));
      pruneComponentRules(system, new Set(['ore']));
      assert.deepEqual(system.iterative.componentRules, value);
      assert.deepEqual(pushed, []);
    }
  });

  it('skip an entry that is not an object and report no blank or non-string id', () => {
    const entries = [null, 'ore', { componentId: '' }, { componentId: 7 }];
    const system = systemWith(structuredClone(entries));
    const pushed = [];
    reportIterativeComponentRuleReferences(system, new Set(), (...args) => pushed.push(args));
    assert.deepEqual(pushed, []);
    rewriteIterativeComponentRuleReferences(system, (id) => id);
    pruneComponentRules(system, new Set(['ore']));
    assert.deepEqual(system.iterative.componentRules, entries);
  });

  it('prune one component among entries it does not name, and keep the rest in order', () => {
    const entry = (componentId) => ({ componentId, rules: [] });
    const system = systemWith([entry('coal'), entry('ore'), entry('gem')]);
    pruneComponentRules(system, new Set(['ore', 'absent']));
    assert.deepEqual(
      system.iterative.componentRules.map((kept) => kept.componentId),
      ['coal', 'gem']
    );
  });
});

describe('deleting a component from a system that is not in iterative mode', () => {
  it('still removes its rules, since the library is kept inert under every mode', async () => {
    const sys = {
      id: 'sys',
      name: 'Forge',
      resolutionMode: 'simple',
      components: [{ id: 'ore', name: 'Ore' }],
      essenceDefinitions: [],
      iterative: {
        version: ITERATIVE_LIBRARY_VERSION,
        counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
        actions: [],
        componentRules: [
          {
            componentId: 'ore',
            rules: [{ id: 'warm', counterId: 'heat', op: 'add', amount: '1' }],
          },
        ],
      },
    };
    const saves = [];
    const io = {
      getSystem: () => sys,
      stripComponentsFromRecipes: async () => ({ recipesUpdated: 0, recipesDisabled: 0 }),
      cleanupSalvageRunsForComponent: async () => {},
      saveSystems: async (change) => {
        saves.push({ ...change, put: structuredClone(change.put) });
      },
      persistedSystems: () => null,
    };
    await deleteComponentSet(io, 'sys', ['ore']);
    assert.equal(saves.length, 1);
    assert.ok(!Object.hasOwn(saves[0].put.iterative, 'componentRules'));
    assert.ok(saves[0].domains.includes('resolution-config'));
  });
});
