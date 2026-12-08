/**
 * The full authoring fixture switched to `iterative` mode, with every persisted iterative key
 * authored in the shape its normalizer emits, so a round trip can compare each field verbatim:
 * one of each library key (two statuses and two every-session effects), a status effect and a
 * status rule, a recipe ingredient's start-rule override, step recipe values, and circumstances on
 * with a rolled follower, a step allow-list and a circumstance rule.
 * Built on a fresh `buildFullAuthoringFixture()` result, which it never edits.
 */
import { ITERATIVE_LIBRARY_VERSION } from '../../src/systems/normalize/iterativeLibrary.js';

import { buildFullAuthoringFixture, FIXTURE_SYSTEM_ID } from './fullAuthoringFixture.js';

export const ITERATIVE_SINGLE_RECIPE_ID = 'recipe-tempered-blade';
export const ITERATIVE_MULTI_RECIPE_ID = 'recipe-forged-shield';

const atLeast = (counterId, value) => ({ source: 'counter', counterId, op: '>=', value });
const statusRule = (op, ...statusIds) => ({ source: 'status', op, statusIds });

/** The world Character Prerequisite the hammer and the blade name; ids are world scope. */
export const STRONG_PREREQUISITE_ID = 'prereq-strong';

/** Normal, Good and Poor on a d100; Good is followed by Poor on a 1 or 2 of a d6. */
const CIRCUMSTANCES = Object.freeze({
  enabled: true,
  startId: 'normal',
  roll: '1d100',
  list: [
    {
      id: 'normal',
      label: 'Normal',
      tint: null,
      range: { min: 1, max: 60 },
      next: null,
      checkBonus: 0,
    },
    {
      id: 'good',
      label: 'Good',
      description: 'The forge runs hot.',
      tint: 'sage',
      range: { min: 61, max: 90 },
      next: { circumstanceId: 'poor', always: false, roll: '1d6', range: { min: 1, max: 2 } },
      checkBonus: 2,
    },
    {
      id: 'poor',
      label: 'Poor',
      tint: 'rose',
      range: { min: 91, max: null },
      next: null,
      checkBonus: -1,
    },
  ],
});

function iterativeLibrary() {
  return {
    version: ITERATIVE_LIBRARY_VERSION,
    counters: [
      {
        id: 'heat',
        label: 'Heat',
        description: 'How hot the work is.',
        limit: 'perRecipe',
        min: 0,
        max: 20,
      },
      { id: 'ember', label: 'Embers', limit: 'global', min: 0, max: 5 },
    ],
    actions: [
      {
        id: 'inspect',
        label: 'Inspect',
        categories: [],
        usesSession: false,
        availability: { combine: 'all', rules: [] },
        costs: [],
        check: 'none',
        effects: [],
        difficulty: { dc: 18 },
      },
      {
        id: 'hammer',
        label: 'Hammer',
        description: 'Strike while the iron is hot.',
        icon: 'fas fa-hammer',
        categories: ['shaping'],
        usesSession: true,
        availability: {
          combine: 'any',
          rules: [
            { source: 'previousAction', actionIds: ['inspect'] },
            { source: 'sessionCount', op: '<', value: 4 },
            { source: 'circumstance', op: 'notIn', circumstanceIds: ['poor'] },
          ],
        },
        costs: [{ id: 'stoke', counterId: 'ember', amount: '1', needsEnough: true }],
        check: 'roll',
        difficulty: { tierId: 'tier-hard' },
        materials: [
          {
            id: 'fuel',
            options: [
              { id: 'ember', quantity: 2, match: { type: 'component', componentId: 'ember' } },
              { id: 'coin', quantity: 1, match: { type: 'currency', unit: 'gp', amount: 5 } },
            ],
          },
        ],
        effects: [
          {
            id: 'shape',
            name: 'Shape',
            description: 'A clean strike.',
            when: {
              combine: 'all',
              checkOutcomeIds: ['tier-hit'],
              success: true,
              value: { op: '>=', value: 12 },
              rules: [atLeast('heat', 5)],
            },
            target: { kind: 'counter', counterId: 'heat' },
            op: 'add',
            amount: '1d4 + @counter.ember',
          },
          {
            id: 'melt',
            when: { combine: 'all', rules: [statusRule('notIn', 'brittle')] },
            target: { kind: 'status', statusId: 'molten' },
            op: 'apply',
            amount: '2',
          },
        ],
        prerequisiteIds: [STRONG_PREREQUISITE_ID],
      },
    ],
    sessionSupply: {
      mode: 'both',
      start: 2,
      every: 1,
      unit: 'days',
      bankLimited: true,
      bankLimit: 4,
    },
    actionAdjustments: [
      {
        id: 'hotStrike',
        name: 'Hot strike',
        op: 'multiply',
        target: 'cost',
        counterId: 'ember',
        from: { kind: 'category', category: 'shaping' },
        amount: '0.5',
        when: { combine: 'all', rules: [atLeast('heat', 10)] },
      },
    ],
    recipeValues: [
      {
        id: 'quench',
        label: 'Quench time',
        description: 'Minutes in the trough.',
        defaultValue: 2,
      },
    ],
    componentRules: [
      {
        componentId: 'ember',
        rules: [
          { id: 'emberHeat', counterId: 'heat', op: 'add', amount: '1d4', per: 'unit', cap: 6 },
          { id: 'emberDraw', counterId: 'heat', op: 'subtract', amount: '1', per: 'once' },
        ],
      },
    ],
    check: { enabled: false, landingOutcomeId: 'tier-hit' },
    statuses: [
      { id: 'molten', label: 'Molten', description: 'The metal flows.', maxStacks: 3 },
      { id: 'brittle', label: 'Brittle', maxStacks: 1 },
    ],
    everySession: [
      {
        id: 'cool',
        description: 'The forge cools.',
        when: { combine: 'all', rules: [statusRule('notIn', 'molten')] },
        target: { kind: 'counter', counterId: 'heat' },
        op: 'subtract',
        amount: '1',
      },
      {
        id: 'flare',
        when: { combine: 'any' },
        target: { kind: 'counter', counterId: 'heat' },
        op: 'add',
        amount: '1d4',
      },
    ],
    circumstances: structuredClone(CIRCUMSTANCES),
  };
}

const REST = {
  time: { years: 0, months: 0, days: 1, hours: 6, minutes: 0 },
  label: 'Quench',
  description: 'Let the steel settle.',
};

const quenchFor = (value) => [{ recipeValueId: 'quench', value }];

const stepConfig = (actionIds, extra = {}) => ({
  actions: { mode: 'only', actionIds },
  hiddenCounterIds: ['ember'],
  lockedCounterIds: [],
  success: [atLeast('heat', 10)],
  failure: [{ source: 'counter', counterId: 'heat', op: '<=', value: 0 }],
  ...extra,
});

function resultGroups(prefix) {
  return [
    {
      id: `${prefix}-made`,
      name: 'Made',
      producedWhen: [
        { end: 'success', rules: [atLeast('heat', 15)] },
        { end: 'success', rules: [] },
      ],
      results: [{ id: `${prefix}-ore`, componentId: 'comp-ore', quantity: 1 }],
    },
    {
      id: `${prefix}-slag`,
      name: 'Slag',
      role: 'failure',
      producedWhen: [{ end: 'failure', rules: [] }],
      results: [{ id: `${prefix}-ember`, componentId: 'ember', quantity: 1 }],
    },
  ];
}

const ingredientSets = (id) => [
  { id, ingredientOptions: [{ id: `${id}-opt`, ingredients: { 'comp-ore': 1 } }] },
];

function singleStepRecipe() {
  return {
    id: ITERATIVE_SINGLE_RECIPE_ID,
    name: 'Tempered Blade',
    craftingSystemId: FIXTURE_SYSTEM_ID,
    enabled: true,
    iterative: {
      counters: [
        {
          counterId: 'heat',
          start: 2,
          startFormula: '1d4',
          min: 1,
          max: 18,
          target: 12,
          visible: true,
        },
        { counterId: 'ember', start: 3, visible: false },
      ],
      step: stepConfig(['inspect', 'hammer']),
      prerequisiteIds: [STRONG_PREREQUISITE_ID],
      actionDifficulty: [{ actionId: 'hammer', difficulty: { dc: 14 } }],
    },
    ingredientSets: [
      {
        id: 'blade-set',
        ingredientGroups: [
          {
            id: 'blade-embers',
            name: 'Embers',
            // The recipe's override replaces the ember component's own rules.
            options: [
              {
                quantity: 1,
                match: { type: 'component', componentId: 'ember' },
                startingCounterRules: [
                  { id: 'bladeEmber', counterId: 'heat', op: 'add', amount: '2', per: 'once' },
                ],
              },
            ],
          },
        ],
      },
    ],
    resultGroups: resultGroups('blade'),
  };
}

function multiStepRecipe() {
  const step = (id, name, actionIds, extra = {}) => ({
    id,
    name,
    description: '',
    ingredientSets: ingredientSets(`${id}-set`),
    resultGroups: resultGroups(id),
    toolIds: [],
    timeRequirement: null,
    outcomeRouting: null,
    resultSelection: null,
    iterative: stepConfig(actionIds, extra),
  });
  return {
    id: ITERATIVE_MULTI_RECIPE_ID,
    name: 'Forged Shield',
    craftingSystemId: FIXTURE_SYSTEM_ID,
    enabled: true,
    iterative: { counters: [{ counterId: 'heat', start: 0, visible: true }] },
    steps: [
      step('shield-rough', 'Rough out', ['hammer'], { rest: REST, values: quenchFor(3) }),
      step('shield-finish', 'Finish', ['inspect'], {
        values: quenchFor(5),
        circumstances: { mode: 'only', circumstanceIds: ['normal', 'good'] },
      }),
    ],
  };
}

/** An iterative system with multi-step recipes on, its library, and one single- and one multi-step recipe. */
export function buildIterativeAuthoringFixture() {
  const fixture = buildFullAuthoringFixture();
  const { system } = fixture;
  system.resolutionMode = 'iterative';
  system.features = { ...system.features, multiStepRecipes: true };
  system.craftingCheck.routed = {
    type: 'fixed',
    rollFormula: '1d20',
    fixedOutcomes: [{ id: 'tier-hit', name: 'Hit', success: true, start: 10 }],
    tiers: [{ id: 'tier-hard', name: 'Hard', dc: 5, adjustment: null, successes: null }],
  };
  system.components.push({
    id: 'ember',
    name: 'Ember',
    originItemUuid: 'Compendium.world.items.Item.ember',
    categories: ['Reagents'],
    tags: [],
    essences: {},
    aliasItemUuids: [],
  });
  system.iterative = iterativeLibrary();
  fixture.recipes.push(singleStepRecipe(), multiStepRecipe());
  return fixture;
}
