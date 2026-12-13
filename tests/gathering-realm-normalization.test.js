import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GATHERING_REALM_MODIFIER_KINDS,
  GATHERING_REALM_MODIFIER_OPERATIONS,
  normalizeGatheringRealm,
  normalizeGatheringRealmList,
  normalizeGatheringRealmModifier,
  normalizeGatheringRealmSceneMapping,
  normalizeGatheringRealmSettings,
  normalizeTravelConfig,
  validateGatheringRealm,
  validateGatheringRealmList,
  validateGatheringRealmSettings,
  validateTravelConfig
} from '../src/systems/gatheringRealms.js';

let counter = 0;
const randomID = () => `id-${++counter}`;

test('normalizeGatheringRealm applies defaults and carries NO owning system', () => {
  // Realms are world scope, so a supplied owner is simply dropped rather than overwritten.
  const realm = normalizeGatheringRealm(
    { name: 'Verdant Expanse', craftingSystemId: 'foreign-system' },
    { randomID }
  );
  assert.equal('craftingSystemId' in realm, false);
  assert.equal(realm.enabled, true);
  assert.equal(realm.secret, false);
  assert.deepEqual(realm.biomes, []);
  assert.deepEqual(realm.sceneMappings, []);
  assert.deepEqual(realm.modifiers, []);
  assert.ok(realm.id);
});

test('normalizeGatheringRealm honors explicit enabled/secret/biomes', () => {
  const realm = normalizeGatheringRealm(
    { id: 'r1', name: 'Ashen March', enabled: false, secret: true, biomes: ['Volcanic', 'volcanic', 'Ash'] },
    { randomID }
  );
  assert.equal(realm.id, 'r1');
  assert.equal(realm.enabled, false);
  assert.equal(realm.secret, true);
  assert.deepEqual(realm.biomes, ['volcanic', 'ash']);
});

test('normalizeGatheringRealmModifier coerces unknown enums and non-finite value on read', () => {
  const modifier = normalizeGatheringRealmModifier(
    { id: 'm1', kind: 'bogus', operation: 'divide', visibility: 'whoKnows', value: 'NaN' },
    { randomID }
  );
  assert.equal(modifier.kind, 'custom');
  assert.equal(modifier.operation, 'add');
  assert.equal(modifier.visibility, 'visible');
  assert.equal(modifier.value, 0);
  assert.equal(modifier.enabled, true);
});

test('normalizeGatheringRealmModifier keeps known enums, finite values, and default enabled', () => {
  const modifier = normalizeGatheringRealmModifier(
    { id: 'm1', kind: 'yield', operation: 'multiply', visibility: 'gmOnly', value: 1.5, note: ' extra ' },
    { randomID }
  );
  assert.equal(modifier.kind, 'yield');
  assert.equal(modifier.operation, 'multiply');
  assert.equal(modifier.visibility, 'gmOnly');
  assert.equal(modifier.value, 1.5);
  assert.equal(modifier.note, 'extra');
});

test('normalizeGatheringRealmSceneMapping preserves stale uuids verbatim', () => {
  const mapping = normalizeGatheringRealmSceneMapping(
    { id: 'sm1', sceneUuid: 'Scene.gone', sceneRegionUuid: 'Scene.gone.Realm.poof' },
    { randomID }
  );
  assert.equal(mapping.sceneUuid, 'Scene.gone');
  assert.equal(mapping.sceneRegionUuid, 'Scene.gone.Realm.poof');
});

test('validateGatheringRealm rejects unknown modifier enums and non-finite values', () => {
  const valid = { id: 'm1', kind: 'yield', operation: 'add', visibility: 'visible', value: 1 };
  const errorsWith = (patch) => validateGatheringRealm({ name: 'Bad', modifiers: [{ ...valid, ...patch }] });
  assert.deepEqual(errorsWith({}), []);
  // Each defect is refused on its own, one error apiece naming the modifier; an enum's error
  // lists that enum's own allowed ids.
  const cases = [
    [{ kind: 'bogus' }, GATHERING_REALM_MODIFIER_KINDS],
    [{ operation: 'divide' }, GATHERING_REALM_MODIFIER_OPERATIONS],
    [{ visibility: 'private' }, []],
    [{ value: Infinity }, []],
  ];
  for (const [patch, allowed] of cases) {
    const errors = errorsWith(patch);
    assert.equal(errors.length, 1, JSON.stringify(patch));
    assert.ok(errors[0].includes('"m1"'), JSON.stringify(patch));
    if (allowed.length > 0) assert.ok(errors[0].includes(allowed.join(', ')), JSON.stringify(patch));
  }
});

test('validateGatheringRealm rejects duplicate modifier ids and duplicate scene mapping ids', () => {
  const errors = validateGatheringRealm({
    name: 'Dupes',
    modifiers: [
      { id: 'm1', kind: 'yield', operation: 'add', visibility: 'visible', value: 1 },
      { id: 'm1', kind: 'yield', operation: 'add', visibility: 'visible', value: 1 }
    ],
    sceneMappings: [
      { id: 'sm1', sceneUuid: 'a', sceneRegionUuid: 'b' },
      { id: 'sm1', sceneUuid: 'c', sceneRegionUuid: 'd' }
    ]
  });
  assert.equal(errors.length, 2);
  assert.ok(errors[0].includes('"m1"'));
  assert.ok(errors[1].includes('"sm1"'));
});

test('validateGatheringRealmList rejects duplicate realm ids', () => {
  const errors = validateGatheringRealmList([
    { id: 'r1', name: 'A' },
    { id: 'r1', name: 'B' }
  ]);
  assert.equal(errors.length, 1);
  assert.ok(errors[0].includes('"r1"'));
});

test('normalizeGatheringRealmSettings emits PARTICIPATION ONLY', () => {
  // `revealMode` and `modifierVisibility` describe the world's realms, not one system's
  // relationship to them, and live in `travelConfig`.
  assert.deepEqual(normalizeGatheringRealmSettings({}), { enabled: false });
  assert.deepEqual(
    normalizeGatheringRealmSettings({ enabled: true, revealMode: 'alwaysVisible', modifierVisibility: 'gmOnly' }),
    { enabled: true }
  );
});

test('normalizeGatheringRealmSettings: enabled defaults false and only explicit true enables', () => {
  assert.equal(normalizeGatheringRealmSettings({}).enabled, false, 'missing → false');
  assert.equal(normalizeGatheringRealmSettings({ enabled: true }).enabled, true, 'true → true');
  assert.equal(normalizeGatheringRealmSettings({ enabled: false }).enabled, false, 'false → false');
  // Non-boolean truthy/falsey coerce to false (only an explicit boolean true enables).
  assert.equal(normalizeGatheringRealmSettings({ enabled: 'true' }).enabled, false, 'string "true" → false');
  assert.equal(normalizeGatheringRealmSettings({ enabled: 1 }).enabled, false, 'number 1 → false');
});

test('validateTravelConfig rejects unknown WORLD values at the save boundary', () => {
  // The scalars are validated where they now live. `validateGatheringRealmSettings` keeps only
  // the participation flag.
  assert.deepEqual(validateTravelConfig({ revealMode: 'manual', modifierVisibility: 'visible' }), []);
  assert.equal(validateTravelConfig({ revealMode: 'bogus', modifierVisibility: 'whoKnows' }).length, 2);
  assert.equal(validateTravelConfig({ revealMode: 'bogus', modifierVisibility: 'visible' }).length, 1);
  assert.equal(validateTravelConfig({ revealMode: 'manual', modifierVisibility: 'whoKnows' }).length, 1);
});

test('normalizeTravelConfig coerces unknown WORLD values to defaults on read', () => {
  assert.deepEqual(normalizeTravelConfig({}), {
    revealMode: 'manual',
    modifierVisibility: 'visible',
    realms: []
  });
  const coerced = normalizeTravelConfig({ revealMode: 'bogus', modifierVisibility: 'whoKnows' });
  assert.equal(coerced.revealMode, 'manual');
  assert.equal(coerced.modifierVisibility, 'visible');
});

test('validateGatheringRealmSettings rejects a non-boolean enabled but accepts booleans', () => {
  assert.deepEqual(validateGatheringRealmSettings({ enabled: true }), []);
  assert.deepEqual(validateGatheringRealmSettings({ enabled: false }), []);
  const errors = validateGatheringRealmSettings({ enabled: 'yes' });
  assert.equal(errors.length, 1);
});

test('normalizeGatheringRealmList preserves stale scene mappings as readable', () => {
  const list = normalizeGatheringRealmList(
    [{ id: 'r1', name: 'A', sceneMappings: [{ id: 'sm1', sceneUuid: 'Scene.stale', sceneRegionUuid: 'gone' }] }],
    { randomID }
  );
  assert.equal(list[0].sceneMappings[0].sceneUuid, 'Scene.stale');
  assert.equal(list[0].sceneMappings[0].sceneRegionUuid, 'gone');
});
