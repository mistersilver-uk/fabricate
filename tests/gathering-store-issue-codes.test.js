import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import {
  GATHERING_ENVIRONMENT_ISSUE_CODES as ENV,
  GatheringEnvironmentStore,
  GatheringEnvironmentValidationError,
} from '../src/systems/GatheringEnvironmentStore.js';
import {
  GATHERING_PARTY_ISSUE_CODES as PARTY,
  GatheringPartyStore,
  GatheringPartyValidationError,
} from '../src/systems/GatheringPartyStore.js';

function envStore() {
  const settings = new Map([[SETTING_KEYS.GATHERING_ENVIRONMENTS, []]]);
  return new GatheringEnvironmentStore({
    getSetting: (key) => settings.get(key),
    setSetting: async (key, value) => settings.set(key, value),
    getSystems: () => [{ id: 'system-a', features: { gathering: true } }],
    travelStore: { list: () => [] },
    randomID: () => 'env-x',
  });
}

function partyStore() {
  const settings = new Map([[SETTING_KEYS.GATHERING_PARTIES, []]]);
  return new GatheringPartyStore({
    getSetting: (key) => settings.get(key),
    setSetting: async (key, value) => settings.set(key, value),
    randomID: () => 'party-x',
  });
}

const valid = { id: 'e', name: 'E', craftingSystemId: 'system-a', selectionMode: 'targeted' };

function issueTuples(result) {
  return result.issues.map((i) => [i.code, i.params]);
}

test('party issue codes are pinned literal values', () => {
  assert.deepEqual(PARTY, {
    DUPLICATE_PARTY_ID: 'DUPLICATE_PARTY_ID',
    ACTOR_IN_MULTIPLE_ENABLED_PARTIES: 'ACTOR_IN_MULTIPLE_ENABLED_PARTIES',
    INVALID_OVERRIDE_MODE: 'INVALID_OVERRIDE_MODE',
  });
  assert.ok(Object.isFrozen(PARTY));
});

test('environment issue codes are pinned literal values', () => {
  assert.deepEqual(ENV, {
    MISSING_CRAFTING_SYSTEM_ID: 'MISSING_CRAFTING_SYSTEM_ID',
    UNRESOLVED_CRAFTING_SYSTEM_ID: 'UNRESOLVED_CRAFTING_SYSTEM_ID',
    UNKNOWN_INCLUDED_REALM: 'UNKNOWN_INCLUDED_REALM',
    UNKNOWN_EXCLUDED_REALM: 'UNKNOWN_EXCLUDED_REALM',
    INVALID_SELECTION_MODE: 'INVALID_SELECTION_MODE',
    INVALID_COMPOSITION_MODE: 'INVALID_COMPOSITION_MODE',
    INVALID_DANGER_LEVEL: 'INVALID_DANGER_LEVEL',
    NO_TASK_SOURCE: 'NO_TASK_SOURCE',
    INVALID_RISK: 'INVALID_RISK',
    DROP_RATE_ADJUSTMENTS_NOT_OBJECT: 'DROP_RATE_ADJUSTMENTS_NOT_OBJECT',
    DROP_RATE_ADJUSTMENT_KEY_EMPTY: 'DROP_RATE_ADJUSTMENT_KEY_EMPTY',
    DROP_RATE_ADJUSTMENT_TASK_ID_EMPTY: 'DROP_RATE_ADJUSTMENT_TASK_ID_EMPTY',
    DROP_RATE_ADJUSTMENT_EVENT_ID_EMPTY: 'DROP_RATE_ADJUSTMENT_EVENT_ID_EMPTY',
    DROP_RATE_ADJUSTMENT_INVALID: 'DROP_RATE_ADJUSTMENT_INVALID',
    DROP_RATE_ADJUSTMENT_ENABLED_NOT_BOOLEAN: 'DROP_RATE_ADJUSTMENT_ENABLED_NOT_BOOLEAN',
  });
  assert.ok(Object.isFrozen(ENV));
});

test('a party validation error renders errors from its issues', async () => {
  const store = partyStore();
  const error = await store.save([{ id: 'dup' }, { id: 'dup' }]).then(
    () => null,
    (error_) => error_
  );
  assert.ok(error instanceof GatheringPartyValidationError);
  assert.deepEqual(
    error.errors,
    error.issues.map((i) => i.message)
  );
  assert.deepEqual(
    error.issues.map((i) => [i.code, i.params]),
    [[PARTY.DUPLICATE_PARTY_ID, { id: 'dup' }]]
  );
});

test('party issues carry the offending data as params', () => {
  const store = partyStore();
  const parties = [
    { id: 'a', enabled: true, memberActorUuids: ['Actor.x'] },
    { id: 'b', enabled: true, memberActorUuids: ['Actor.x'] },
    { id: 'c', name: 'C', currentRealmOverride: { mode: 'bogus' } },
  ];
  const issues = store._validateList(parties, parties);
  assert.deepEqual(
    issues.map((i) => [i.code, i.params]),
    [
      [PARTY.ACTOR_IN_MULTIPLE_ENABLED_PARTIES, { actorUuid: 'Actor.x' }],
      [PARTY.INVALID_OVERRIDE_MODE, { partyName: 'C', mode: 'bogus' }],
    ]
  );
});

test('an environment validation error renders errors from its issues', async () => {
  const store = envStore();
  const error = await store.save([{ id: 'e', name: 'E' }]).then(
    () => null,
    (error_) => error_
  );
  assert.ok(error instanceof GatheringEnvironmentValidationError);
  assert.deepEqual(
    error.errors,
    error.issues.map((i) => i.message)
  );
  assert.equal(error.issues[0].code, ENV.MISSING_CRAFTING_SYSTEM_ID);
  assert.deepEqual(error.issues[0].params, { environment: 'E' });
});

test('validate records an issue per site with id-free params', () => {
  const store = envStore();
  assert.deepEqual(store.validate(valid).issues, [
    {
      code: ENV.NO_TASK_SOURCE,
      params: { environment: 'E' },
      message: store.validate(valid).errors[0],
    },
  ]);
  const result = store.validate({
    ...valid,
    craftingSystemId: 'nope',
    selectionMode: 'x',
    compositionMode: 'x',
    dangerLevel: 'x',
    risk: 'x',
    taskDropRateAdjustments: { t: 5, '': {} },
    taskDropRateAdjustmentsEnabled: { '': true, t: 'no' },
    eventDropRateAdjustments: [],
    eventDropRateAdjustmentsEnabled: { '': true },
  });
  assert.deepEqual(
    result.errors,
    result.issues.map((i) => i.message)
  );
  assert.equal(result.valid, false);
  const codes = issueTuples(result).map(([code]) => code);
  assert.deepEqual(codes, [
    ENV.UNRESOLVED_CRAFTING_SYSTEM_ID,
    ENV.INVALID_SELECTION_MODE,
    ENV.INVALID_COMPOSITION_MODE,
    ENV.INVALID_DANGER_LEVEL,
    ENV.DROP_RATE_ADJUSTMENTS_NOT_OBJECT,
    ENV.DROP_RATE_ADJUSTMENT_TASK_ID_EMPTY,
    ENV.DROP_RATE_ADJUSTMENT_TASK_ID_EMPTY,
    ENV.DROP_RATE_ADJUSTMENT_ENABLED_NOT_BOOLEAN,
    ENV.DROP_RATE_ADJUSTMENTS_NOT_OBJECT,
    ENV.DROP_RATE_ADJUSTMENT_EVENT_ID_EMPTY,
    ENV.NO_TASK_SOURCE,
    ENV.INVALID_RISK,
  ]);
  const byCode = (code) => result.issues.filter((i) => i.code === code).map((i) => i.params);
  assert.deepEqual(byCode(ENV.UNRESOLVED_CRAFTING_SYSTEM_ID), [
    { environment: 'E', craftingSystemId: 'nope' },
  ]);
  assert.deepEqual(byCode(ENV.DROP_RATE_ADJUSTMENT_ENABLED_NOT_BOOLEAN), [
    { environment: 'E', field: 'taskDropRateAdjustmentsEnabled', key: 't' },
  ]);
});

test('nested and out-of-range adjustment issues carry the task id and key as params', () => {
  const store = envStore();
  const result = store.validate({
    ...valid,
    taskDropRateAdjustments: { t1: { r1: 500, '': 1 }, t2: 'bad' },
    eventDropRateAdjustments: { e1: 101 },
  });
  assert.deepEqual(
    result.issues
      .filter((i) => i.code.startsWith('DROP_RATE_ADJUSTMENT_'))
      .map((i) => [i.code, i.params]),
    [
      [
        ENV.DROP_RATE_ADJUSTMENT_INVALID,
        { environment: 'E', field: 'taskDropRateAdjustments', taskId: 't1', key: 'r1' },
      ],
      [
        ENV.DROP_RATE_ADJUSTMENT_KEY_EMPTY,
        { environment: 'E', field: 'taskDropRateAdjustments', taskId: 't1' },
      ],
      [
        ENV.DROP_RATE_ADJUSTMENT_INVALID,
        { environment: 'E', field: 'eventDropRateAdjustments', key: 'e1' },
      ],
    ]
  );
  assert.ok(
    result.issues.some(
      (i) => i.code === ENV.DROP_RATE_ADJUSTMENTS_NOT_OBJECT && i.params.taskId === 't2'
    )
  );
});

test('realm issues name the list through the code and the realm id through params', async () => {
  const store = envStore();
  const result = store.validate({ ...valid, includedRealmIds: ['a'], excludedRealmIds: ['b'] });
  assert.deepEqual(
    issueTuples(result).filter(([code]) => code.includes('REALM')),
    [
      [ENV.UNKNOWN_INCLUDED_REALM, { environment: 'E', realmId: 'a' }],
      [ENV.UNKNOWN_EXCLUDED_REALM, { environment: 'E', realmId: 'b' }],
    ]
  );
});
