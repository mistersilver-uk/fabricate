/**
 * A place's own event rules, retired at `1.41.0`: the store keeps none of them, its crafting
 * system's gathering rules apply, and a write that still sends them is warned about once.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { GatheringEnvironmentStore } from '../src/systems/GatheringEnvironmentStore.js';

const RETIRED_RULE_KEYS = [
  'eventSelectionMode',
  'eventLimit',
  'eventPolicy',
  'hazardSelectionMode',
  'hazardLimit',
  'hazardPolicy',
];
const OWN_RULES = {
  eventSelectionMode: 'highestRankedDrop',
  eventLimit: 2,
  eventPolicy: 'failureWithEvent',
  hazardLimit: 3,
};

function makeMemoryStore({ saved = [] } = {}) {
  const settings = new Map([
    [SETTING_KEYS.GATHERING_ENVIRONMENTS, saved],
    [SETTING_KEYS.GATHERING_CONFIG, {}],
  ]);
  const warnings = [];
  const nextIds = ['env-copy'];
  const store = new GatheringEnvironmentStore({
    getSetting: (key) => settings.get(key),
    setSetting: async (key, value) => {
      settings.set(key, value);
      return value;
    },
    getSystems: () => [{ id: 'system-a', features: { gathering: true }, components: [] }],
    travelStore: { list: () => [] },
    warn: (message) => {
      warnings.push(message);
    },
    randomID: () => {
      const next = nextIds.shift();
      if (!next) throw new Error('test ID queue exhausted');
      return next;
    },
  });
  return { store, settings, warnings };
}

const storedKeys = (settings) =>
  settings
    .get(SETTING_KEYS.GATHERING_ENVIRONMENTS)
    .flatMap((env) => RETIRED_RULE_KEYS.filter((key) => Object.hasOwn(env, key)));

test('a write carrying a place’s own event rules stores none of them and warns once, naming them', async () => {
  const { store, settings, warnings } = makeMemoryStore();
  await store.create({
    id: 'env-own',
    craftingSystemId: 'system-a',
    selectionMode: 'targeted',
    enabled: false,
    ...OWN_RULES,
  });
  assert.deepEqual(storedKeys(settings), []);
  assert.equal(warnings.length, 1, 'one write, one warning');
  for (const key of Object.keys(OWN_RULES)) assert.ok(warnings[0].includes(key), key);
  assert.equal(warnings[0].includes('hazardPolicy'), false, 'only the keys the write carried');

  await store.update('env-own', {
    hazardPolicy: 'failureWithHazard',
    eventPolicy: 'failureWithEvent',
  });
  await store.save([{ ...store.get('env-own'), eventSelectionMode: 'allDrops' }]);
  await store.replaceForSystem('system-a', [
    { ...store.get('env-own'), hazardSelectionMode: 'allDrops' },
  ]);
  await store.mutate((list) => list.map((env) => ({ ...env, eventLimit: 4 })));
  await store.duplicate('env-own', { eventPolicy: 'failureWithEvent' });
  assert.deepEqual(storedKeys(settings), []);
  assert.equal(warnings.length, 6, 'each write that carried them warns once');

  await store.update('env-own', { name: 'Renamed' });
  assert.equal(warnings.length, 6, 'a write that carries none warns nothing');
});

test('loading places stored with their own event rules drops them without a warning', () => {
  const { store, warnings } = makeMemoryStore({
    saved: [
      {
        id: 'env-old',
        craftingSystemId: 'system-a',
        selectionMode: 'targeted',
        ...OWN_RULES,
        hazardPolicy: 'failureWithHazard',
      },
    ],
  });
  const [loaded] = store.load();
  for (const key of RETIRED_RULE_KEYS) assert.equal(Object.hasOwn(loaded, key), false, key);
  assert.deepEqual(warnings, []);
});

test('a write the store refuses warns of nothing it carried', async () => {
  const { store, settings, warnings } = makeMemoryStore();
  // Enabled with no task, the place fails the validation made as the list is saved, so nothing is
  // written. Break: warn before the save, and a refused write warns of keys it never dropped.
  await assert.rejects(() =>
    store.save([{ id: 'env-refused', craftingSystemId: 'system-a', ...OWN_RULES }])
  );
  assert.deepEqual(settings.get(SETTING_KEYS.GATHERING_ENVIRONMENTS), []);
  assert.deepEqual(warnings, []);
});
