import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { d100TaskSuccessChance } from '../src/systems/gatheringDropChance.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';

function makeService() {
  const settings = new Map([[SETTING_KEYS.GATHERING_CONFIG, {}]]);
  return new GatheringRichStateService({
    getSetting: (key) => settings.get(key),
    setSetting: async (key, value) => settings.set(key, value),
    settingKey: SETTING_KEYS.GATHERING_CONFIG,
    getUserId: () => 'user-1',
    hooks: { callAll: () => {} },
  });
}

const BIOME_MODIFIERS = [
  { conditionId: 'forest', value: 10 },
  { conditionId: 'swamp', operator: '-', value: 20 },
  { conditionId: 'cave', value: 30 },
  { conditionId: 'bog', operator: '-', value: 5 },
];

function d100Task(extra = {}) {
  return {
    resolutionMode: 'd100',
    dropRows: [
      {
        id: 'ore',
        dropRate: 40,
        conditionModifiers: {
          weather: [{ conditionId: 'rain', value: 20 }],
          timeOfDay: [{ conditionId: 'night', operator: '-', value: 10 }],
          biome: BIOME_MODIFIERS,
        },
      },
      { id: 'herb', dropRate: 25 },
    ],
    ...extra,
  };
}

function composed(rules) {
  return {
    conditions: { weather: 'rain', timeOfDay: 'night' },
    biomes: ['forest', 'swamp', 'cave', 'bog'],
    rules,
  };
}

const FIXTURES = [
  ['strongestOfEach', 'additive', 0.6],
  ['strongestOfEach', 'multiplicative', 0.48],
  ['cumulative', 'additive', 0.65],
  ['cumulative', 'multiplicative', 0.5],
  ['dominant', 'additive', 0.8],
  ['dominant', 'multiplicative', 0.56],
];

const NO_ROLL_FACES = (d100) => ({ gatheringCraftingCheck: { d100 } });
const SIMPLE_ROW = (extra = {}) => ({
  resolutionMode: 'd100',
  dropRows: [{ dropRate: 100, ...extra }],
});

test('the player chance mixes condition modifiers by biome aggregation and drop mode', () => {
  const service = makeService();
  for (const [biomeModifierAggregation, dropModifierMode, expected] of FIXTURES) {
    const environment = composed({ biomeModifierAggregation, dropModifierMode });
    const actual = service.taskSuccessChance(d100Task(), environment);
    assert.equal(actual, expected, `${biomeModifierAggregation} ${dropModifierMode}`);
    assert.equal(d100TaskSuccessChance(d100Task(), environment), expected);
  }
});

test('the player chance is the authored chance without an environment or active conditions', () => {
  const service = makeService();
  assert.equal(service.taskSuccessChance(d100Task(), null), 0.4);
  assert.equal(service.taskSuccessChance(d100Task(), undefined), 0.4);
  assert.equal(d100TaskSuccessChance(d100Task(), null), 0.4);
  const idle = { conditions: { weather: 'clear', timeOfDay: 'day' }, biomes: [] };
  assert.equal(service.taskSuccessChance(d100Task(), idle), 0.4);
});

test('the player chance is capped by the failure rule of the system', () => {
  const service = makeService();
  const task = SIMPLE_ROW();
  const threshold = NO_ROLL_FACES({ failureRule: 'threshold', failureBelow: 11 });
  assert.equal(service.taskSuccessChance(task, null, threshold), 0.9);
  assert.equal(d100TaskSuccessChance(task, null, threshold), 0.9);
  assert.equal(
    service.taskSuccessChance(task, null, NO_ROLL_FACES({ failureRule: 'natural1' })),
    0.99
  );
  assert.equal(service.taskSuccessChance(task, null), 1);
});

test('the player chance has no value for other modes or without enabled rows', () => {
  const service = makeService();
  assert.equal(service.taskSuccessChance(SIMPLE_ROW({ enabled: false }), null), null);
  assert.equal(service.taskSuccessChance({ resolutionMode: 'd100', dropRows: [] }, null), null);
  assert.equal(service.taskSuccessChance({ ...d100Task(), resolutionMode: 'routed' }, null), null);
  assert.equal(
    d100TaskSuccessChance({ resolutionMode: 'routed', dropRows: [{ dropRate: 5 }] }, null),
    null
  );
});

test('the player chance reads legacy itemDrops rows', () => {
  const service = makeService();
  const task = { resolutionMode: 'd100', itemDrops: [{ dropRate: 30 }] };
  assert.equal(service.taskSuccessChance(task, null), 0.3);
  assert.equal(d100TaskSuccessChance(task, null), 0.3);
});

test('a multiplicative condition modifier past -100 percent floors at nothing', () => {
  const service = makeService();
  const modifiers = {
    weather: [{ conditionId: 'rain', operator: '-', value: 150 }],
    timeOfDay: [{ conditionId: 'night', operator: '-', value: 150 }],
  };
  const task = {
    resolutionMode: 'd100',
    dropRows: [{ dropRate: 40, conditionModifiers: modifiers }],
  };
  const environment = composed({ dropModifierMode: 'multiplicative' });
  assert.equal(service.taskSuccessChance(task, environment), 0);
  assert.equal(d100TaskSuccessChance(task, environment), 0);
});
