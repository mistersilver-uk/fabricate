/** Tests for stale preferences cleanup. Pure unit tests — no FoundryVTT globals required. */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  cleanupStalePreferences,
  isGatheringActorSelectableByUser
} from '../src/config/preferencesCleanup.js';

// Test helpers

function makeSettings(initial = {}) {
  const store = new Map(Object.entries({
    lastGatheringActor: '',
    lastManagedCraftingSystem: '',
    lastAlchemySystem: '',
    progressiveResultOrder: {},
    ...initial
  }));
  const calls = { get: [], set: [] };

  function getSetting(key) {
    calls.get.push(key);
    return store.get(key) ?? null;
  }

  async function setSetting(key, value) {
    calls.set.push({ key, value });
    store.set(key, value);
    return value;
  }

  return { store, calls, getSetting, setSetting };
}

function makeGatheringActorResolvers({ actorsById = {}, selectableActorIds = [] } = {}) {
  const selectable = new Set(selectableActorIds);

  return {
    // REQUIRED. `cleanupStalePreferences` throws without it rather than pruning
    // every `salvage:` key against an empty set, so every fixture must state the component
    // corpus it is pruning against — here, an empty one.
    validSalvageComponentsBySystem: new Map(),
    validGatheringTasksBySystem: new Map(),
    resolveGatheringActor: (actorId) => actorsById[actorId] ?? null,
    isSelectableGatheringActor: (actor) => selectable.has(actor?.id)
  };
}

// Group 1: lastManagedCraftingSystem validation

test('resets lastManagedCraftingSystem to empty when it references a missing system', async () => {
  const { store, calls, getSetting, setSetting } = makeSettings({
    lastManagedCraftingSystem: 'system-gone'
  });

  await cleanupStalePreferences(new Set(), new Set(), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map()
  });

  assert.equal(store.get('lastManagedCraftingSystem'), '');
  const setCall = calls.set.find(c => c.key === 'lastManagedCraftingSystem');
  assert.ok(setCall, 'setSetting should be called for lastManagedCraftingSystem');
  assert.equal(setCall.value, '');
});

test('leaves lastManagedCraftingSystem unchanged when it references a valid system', async () => {
  const { store, calls, getSetting, setSetting } = makeSettings({
    lastManagedCraftingSystem: 'system-a'
  });

  await cleanupStalePreferences(new Set(['system-a', 'system-b']), new Set(), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map()
  });

  assert.equal(store.get('lastManagedCraftingSystem'), 'system-a');
  const setCall = calls.set.find(c => c.key === 'lastManagedCraftingSystem');
  assert.equal(setCall, undefined, 'setSetting should NOT be called when value is valid');
});

test('resets lastAlchemySystem when it references a missing system', async () => {
  const { store, calls, getSetting, setSetting } = makeSettings({
    lastAlchemySystem: 'system-deleted'
  });

  await cleanupStalePreferences(new Set(['system-other']), new Set(), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map()
  });

  assert.equal(store.get('lastAlchemySystem'), '');
  const setCall = calls.set.find(c => c.key === 'lastAlchemySystem');
  assert.ok(setCall, 'setSetting should be called for lastAlchemySystem');
  assert.equal(setCall.value, '');
});

test('leaves lastAlchemySystem unchanged when it references a valid system', async () => {
  const { store, calls, getSetting, setSetting } = makeSettings({
    lastAlchemySystem: 'system-a'
  });

  await cleanupStalePreferences(new Set(['system-a']), new Set(), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map()
  });

  assert.equal(store.get('lastAlchemySystem'), 'system-a');
  const setCall = calls.set.find(c => c.key === 'lastAlchemySystem');
  assert.equal(setCall, undefined, 'setSetting should NOT be called when value is valid');
});

test('leaves lastManagedCraftingSystem unchanged when it is already empty', async () => {
  const { store, calls, getSetting, setSetting } = makeSettings({
    lastManagedCraftingSystem: ''
  });

  await cleanupStalePreferences(new Set(), new Set(), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map()
  });

  assert.equal(store.get('lastManagedCraftingSystem'), '');
  const setCall = calls.set.find(c => c.key === 'lastManagedCraftingSystem');
  assert.equal(setCall, undefined, 'setSetting should NOT be called when value is already empty');
});

// Group 2: lastGatheringActor cleanup

test('resets lastGatheringActor when the remembered actor no longer resolves', async () => {
  const { store, calls, getSetting, setSetting } = makeSettings({
    lastGatheringActor: 'actor-gone'
  });

  await cleanupStalePreferences(
    new Set(),
    new Set(),
    getSetting,
    setSetting,
    makeGatheringActorResolvers()
  );

  assert.equal(store.get('lastGatheringActor'), '');
  const setCall = calls.set.find(c => c.key === 'lastGatheringActor');
  assert.ok(setCall, 'setSetting should be called for lastGatheringActor');
  assert.equal(setCall.value, '');
});

test('resets lastGatheringActor when the remembered actor is no longer selectable', async () => {
  const rememberedActor = { id: 'actor-1', name: 'Gatherer' };
  const { store, calls, getSetting, setSetting } = makeSettings({
    lastGatheringActor: rememberedActor.id
  });

  await cleanupStalePreferences(
    new Set(),
    new Set(),
    getSetting,
    setSetting,
    makeGatheringActorResolvers({
      actorsById: { [rememberedActor.id]: rememberedActor },
      selectableActorIds: []
    })
  );

  assert.equal(store.get('lastGatheringActor'), '');
  const setCall = calls.set.find(c => c.key === 'lastGatheringActor');
  assert.ok(setCall, 'setSetting should be called for an unselectable remembered actor');
  assert.equal(setCall.value, '');
});

test('preserves lastGatheringActor when the remembered actor still resolves and is selectable', async () => {
  const rememberedActor = { id: 'actor-1', name: 'Gatherer' };
  const { store, calls, getSetting, setSetting } = makeSettings({
    lastGatheringActor: rememberedActor.id
  });

  await cleanupStalePreferences(
    new Set(),
    new Set(),
    getSetting,
    setSetting,
    makeGatheringActorResolvers({
      actorsById: { [rememberedActor.id]: rememberedActor },
      selectableActorIds: [rememberedActor.id]
    })
  );

  assert.equal(store.get('lastGatheringActor'), rememberedActor.id);
  const setCall = calls.set.find(c => c.key === 'lastGatheringActor');
  assert.equal(setCall, undefined, 'setSetting should not be called for a valid remembered actor');
});

test('preserves lastGatheringActor when cleanup runs without gathering actor resolver options', async () => {
  const { store, calls, getSetting, setSetting } = makeSettings({
    lastGatheringActor: 'actor-1',
    lastManagedCraftingSystem: 'dead-system'
  });

  await cleanupStalePreferences(
    new Set(),
    new Set(),
    getSetting,
    setSetting,
    { validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map() }
  );

  assert.equal(store.get('lastGatheringActor'), 'actor-1');
  assert.equal(store.get('lastManagedCraftingSystem'), '');
  assert.equal(
    calls.set.find(c => c.key === 'lastGatheringActor'),
    undefined,
    'setSetting should not be called for lastGatheringActor without resolver seams'
  );
  assert.ok(
    calls.set.find(c => c.key === 'lastManagedCraftingSystem'),
    'stale system cleanup should still run'
  );
});

test('gathering actor selectability is based on actor existence and ownership only', () => {
  assert.equal(isGatheringActorSelectableByUser(null, { isGM: true }), false);
  assert.equal(isGatheringActorSelectableByUser({ id: 'npc-1', type: 'npc' }, { isGM: true }), true);
  // Ownership is asked of the PASSED user and no one else.
  assert.equal(
    isGatheringActorSelectableByUser({
      id: 'group-1',
      type: 'group',
      isOwner: true
    }, { id: 'user-1', isGM: false }),
    false,
    'a hard-coded isOwner is not an answer about this user and must not authorize one'
  );
  assert.equal(
    isGatheringActorSelectableByUser({
      id: 'npc-2',
      type: 'npc',
      testUserPermission: (_user, permission) => permission === 'OWNER'
    }, { id: 'user-1', isGM: false }),
    true
  );
  assert.equal(isGatheringActorSelectableByUser({ id: 'actor-1', type: 'character' }, { id: 'user-1', isGM: false }), false);
});

// The two shapes that are REACHABLE because the `isOwner` disjunct does not short-circuit ahead
// of `testUserPermission`.
test('the ownership predicate denies a nullish or id-string user rather than throwing', () => {
  const actor = {
    id: 'actor-1',
    type: 'character',
    // Foundry's real `testUserPermission` reads `user.isGM` as its FIRST statement, so a null
    // viewer throws there rather than returning false.
    testUserPermission: (user, permission) => user.isGM === true || permission === 'OWNER'
  };

  assert.equal(isGatheringActorSelectableByUser(actor, null), false, 'null denies');
  assert.equal(isGatheringActorSelectableByUser(actor, undefined), false, 'undefined denies');
  // `getUserLevel` reads `this.ownership[user.id]`; a string has no `.id`, so it falls
  // through to `ownership.default` and would return true for ANY string in a world whose
  // actor grants "All Players" Owner. The predicate takes a User document, never an id.
  assert.equal(isGatheringActorSelectableByUser(actor, 'user-1'), false, 'a user id denies');
});

// Group 3: Progressive-order preferences cleanup. Keys are NAMESPACED (`recipe:<id>` /
// `salvage:<componentId>`). The keys are the load-bearing part: a prefix-blind
// `validRecipeIds.has(key)` is false for every namespaced key, so the first run would wipe the
// whole map, and under `user` scope that wipe is a replicated document write destructive across
// every device the player uses.

test('removes progressive-order entries for missing recipes', async () => {
  const { store, getSetting, setSetting } = makeSettings({
    progressiveResultOrder: {
      'recipe:recipe-gone': ['r1', 'r2'],
      'recipe:recipe-valid': ['r3', 'r4']
    }
  });

  await cleanupStalePreferences(new Set(), new Set(['recipe-valid']), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map()
  });

  const result = store.get('progressiveResultOrder');
  assert.deepEqual(result, { 'recipe:recipe-valid': ['r3', 'r4'] });
});

test('retains all progressive-order entries when all recipes are valid', async () => {
  const order = { 'recipe:recipe-a': ['r1'], 'recipe:recipe-b': ['r2', 'r3'] };
  const { store, calls, getSetting, setSetting } = makeSettings({
    progressiveResultOrder: order
  });

  await cleanupStalePreferences(new Set(), new Set(['recipe-a', 'recipe-b']), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map()
  });

  assert.deepEqual(store.get('progressiveResultOrder'), order);
  const setCall = calls.set.find(c => c.key === 'progressiveResultOrder');
  assert.equal(setCall, undefined, 'setSetting should NOT be called when no entries need removal');
});

test('does not call setSetting for progressiveResultOrder when no entries need removal', async () => {
  // The load-bearing no-op assertion: a prefix-blind implementation drops this
  // namespaced key, sets `changed`, and writes a wiped map.
  const { calls, getSetting, setSetting } = makeSettings({
    progressiveResultOrder: { 'recipe:recipe-x': ['r1', 'r2'] }
  });

  await cleanupStalePreferences(new Set(), new Set(['recipe-x']), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map()
  });

  const setKeys = calls.set.map(c => c.key);
  assert.ok(!setKeys.includes('progressiveResultOrder'), 'setSetting should not be called for progressiveResultOrder');
});

test('keeps a salvage: entry for a valid component and prunes it for an invalid one', async () => {
  const { store, getSetting, setSetting } = makeSettings({
    progressiveResultOrder: {
      'salvage:comp-live': ['r1', 'r2'],
      'salvage:comp-gone': ['r3']
    }
  });

  await cleanupStalePreferences(new Set(), new Set(), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map([['sys-a', new Set(['comp-live'])]]), validGatheringTasksBySystem: new Map()
  });

  assert.deepEqual(store.get('progressiveResultOrder'), { 'salvage:comp-live': ['r1', 'r2'] });
});

test('keeps a system-qualified salvage key only while that system holds that component', async () => {
  const { store, getSetting, setSetting } = makeSettings({
    progressiveResultOrder: {
      'salvage:sys-a:comp-1': ['r1'],
      'salvage:sys-b:comp-2': ['r2'],
      'salvage:sys-b:comp-1': ['r3'],
      'salvage:sys-gone:comp-1': ['r4'],
      'salvage:sys-a:comp-gone': ['r5']
    }
  });

  await cleanupStalePreferences(new Set(), new Set(), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map([
      ['sys-a', new Set(['comp-1'])],
      ['sys-b', new Set(['comp-2'])]
    ]), validGatheringTasksBySystem: new Map()
  });

  assert.deepEqual(Object.keys(store.get('progressiveResultOrder')), [
    'salvage:sys-a:comp-1',
    'salvage:sys-b:comp-2'
  ]);
});

test('keeps a salvage key whose system id itself contains a colon', async () => {
  const { store, getSetting, setSetting } = makeSettings({
    progressiveResultOrder: {
      'salvage:world:sys-a:comp-1': ['r1'],
      'salvage:world:sys-a:comp-gone': ['r2']
    }
  });

  await cleanupStalePreferences(new Set(), new Set(), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map([['world:sys-a', new Set(['comp-1'])]]), validGatheringTasksBySystem: new Map()
  });

  assert.deepEqual(Object.keys(store.get('progressiveResultOrder')), ['salvage:world:sys-a:comp-1']);
});

test('does not call setSetting when every namespaced entry is live (recipe AND salvage)', async () => {
  const order = { 'recipe:recipe-a': ['r1'], 'salvage:comp-a': ['r2'] };
  const { calls, getSetting, setSetting } = makeSettings({ progressiveResultOrder: order });

  await cleanupStalePreferences(new Set(), new Set(['recipe-a']), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map([['sys-a', new Set(['comp-a'])]]), validGatheringTasksBySystem: new Map()
  });

  const setKeys = calls.set.map(c => c.key);
  assert.ok(!setKeys.includes('progressiveResultOrder'), 'a fully-live map is never rewritten');
});

test('scopes the two namespaces separately — a component id does not validate a recipe: key', async () => {
  const { store, getSetting, setSetting } = makeSettings({
    progressiveResultOrder: {
      'recipe:shared-id': ['r1'],
      'salvage:shared-id': ['r2']
    }
  });

  // `shared-id` is a live COMPONENT but not a live recipe: only the salvage: key survives.
  await cleanupStalePreferences(new Set(), new Set(), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map([['sys-a', new Set(['shared-id'])]]), validGatheringTasksBySystem: new Map()
  });

  assert.deepEqual(store.get('progressiveResultOrder'), { 'salvage:shared-id': ['r2'] });
});

test('drops unknown-prefix and legacy BARE-id keys', async () => {
  const { store, getSetting, setSetting } = makeSettings({
    progressiveResultOrder: {
      // A legacy bare id: nothing ever wrote this setting, so there is no data to
      // preserve, and retaining unknowns would make them unprunable forever.
      'recipe-valid': ['r1'],
      'gathering:task-1': ['r2'],
      'recipe:': ['r3'],
      ':recipe-valid': ['r4'],
      'recipe:recipe-valid': ['r5']
    }
  });

  await cleanupStalePreferences(new Set(), new Set(['recipe-valid']), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map()
  });

  assert.deepEqual(
    store.get('progressiveResultOrder'),
    { 'recipe:recipe-valid': ['r5'] },
    'only the recognised, live namespaced key survives'
  );
});

// Group 4: Combined behaviour

test('cleans both stale system and stale recipe preferences in one call', async () => {
  const { store, calls, getSetting, setSetting } = makeSettings({
    lastManagedCraftingSystem: 'dead-system',
    progressiveResultOrder: {
      'recipe:dead-recipe': ['r1', 'r2'],
      'recipe:live-recipe': ['r2', 'r1']
    }
  });

  await cleanupStalePreferences(
    new Set(['live-system']),
    new Set(['live-recipe']),
    getSetting,
    setSetting,
    { validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map() }
  );

  assert.equal(store.get('lastManagedCraftingSystem'), '');
  assert.deepEqual(store.get('progressiveResultOrder'), { 'recipe:live-recipe': ['r2', 'r1'] });

  const setKeys = calls.set.map(c => c.key);
  assert.ok(setKeys.includes('lastManagedCraftingSystem'));
  assert.ok(setKeys.includes('progressiveResultOrder'));
});

test('does nothing when all preferences are valid — no setSetting calls for either', async () => {
  const { calls, getSetting, setSetting } = makeSettings({
    lastManagedCraftingSystem: 'system-1',
    progressiveResultOrder: { 'recipe:recipe-1': ['r1', 'r2'] }
  });

  await cleanupStalePreferences(
    new Set(['system-1']),
    new Set(['recipe-1']),
    getSetting,
    setSetting,
    { validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map() }
  );

  assert.equal(calls.set.length, 0, 'setSetting should not be called at all when all preferences are valid');
});

// Group 5: the component id set is REQUIRED

test('omitting validSalvageComponentsBySystem throws rather than pruning every salvage: key', async () => {
  // An omitted ARGUMENT, rather than an incomplete corpus, must throw instead of pruning.
  const { store, calls, getSetting, setSetting } = makeSettings({
    progressiveResultOrder: { 'salvage:comp-live': ['r1', 'r2'] }
  });

  await assert.rejects(
    () => cleanupStalePreferences(new Set(), new Set(), getSetting, setSetting),
    /validSalvageComponentsBySystem/,
    'the omission is refused by name'
  );

  assert.equal(calls.set.length, 0, 'and nothing was written before it refused');
  assert.deepEqual(
    store.get('progressiveResultOrder'),
    { 'salvage:comp-live': ['r1', 'r2'] },
    'the salvage preference the old default would have dropped is intact'
  );
});

test('an explicitly empty validSalvageComponentsBySystem still prunes, so the guard is not a blanket refusal', async () => {
  const { store, getSetting, setSetting } = makeSettings({
    progressiveResultOrder: { 'salvage:comp-gone': ['r1'] }
  });

  await cleanupStalePreferences(new Set(), new Set(), getSetting, setSetting, {
    validSalvageComponentsBySystem: new Map(), validGatheringTasksBySystem: new Map()
  });

  assert.deepEqual(
    store.get('progressiveResultOrder'),
    {},
    'a caller that really means "no live components" still gets the prune'
  );
});
