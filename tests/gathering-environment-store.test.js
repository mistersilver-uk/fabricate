import assert from 'node:assert/strict';
import test from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { GATHERING_ENVIRONMENT_ISSUE_CODES as CODES, GatheringEnvironmentStore, GatheringEnvironmentValidationError } from '../src/systems/GatheringEnvironmentStore.js';
import { environmentHasLocationRules } from '../src/systems/gatheringLocation.js';
import { GatheringNodeService } from '../src/systems/GatheringNodeService.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';

import { hasIssue } from './helpers/issueAssertions.js';

function makeMemoryStore({
  saved = [],
  gatheringConfig = {},
  systems = [
    { id: 'system-a', features: { gathering: true }, components: [{ id: 'component-gem', difficulty: 1 }] },
    { id: 'system-disabled', features: { gathering: false } }
  ],
  ids = ['env-new', 'task-new', 'env-copy', 'task-copy-1', 'task-copy-2'],
  // Realms are world scope, so realm-reference validation resolves against
  // one library rather than the owning system's copy. `realms` is handed to the store BY
  // REFERENCE so a test can delete a realm mid-run, exactly as a realm delete does; pass
  // `travelStore: null` for a world whose library cannot be read at all.
  realms = [],
  travelStore,
  runCleanup = null
} = {}) {
  const settings = new Map([
    [SETTING_KEYS.GATHERING_ENVIRONMENTS, saved],
    [SETTING_KEYS.GATHERING_CONFIG, gatheringConfig]
  ]);
  const writes = [];
  const warnings = [];
  const nextIds = [...ids];
  const store = new GatheringEnvironmentStore({
    getSetting: key => settings.get(key),
    setSetting: async (key, value) => {
      settings.set(key, value);
      writes.push({ key, value });
      return value;
    },
    getSystems: () => systems,
    travelStore: travelStore === undefined ? { list: () => realms } : travelStore,
    warn: (message) => warnings.push(message),
    randomID: () => {
      const next = nextIds.shift();
      if (!next) throw new Error('test ID queue exhausted');
      return next;
    },
    runCleanup
  });

  return { store, settings, writes, warnings, realms };
}

function routedTask(overrides = {}) {
  return {
    id: 'task-a',
    name: 'Gather Iron',
    description: 'Mine a useful vein.',
    img: 'icons/svg/item-bag.svg',
    enabled: true,
    resolutionMode: 'routed',
    resultSelection: {
      provider: 'macroOutcome',
      macroUuid: 'Macro.outcome'
    },
    resultGroups: [
      {
        id: 'group-iron',
        name: 'Iron',
        results: [
          { id: 'result-iron', componentId: 'component-iron', quantity: 1 }
        ]
      }
    ],
    ...overrides
  };
}

function progressiveTask(overrides = {}) {
  return {
    id: 'task-progress',
    name: 'Pan Silt',
    description: '',
    img: 'icons/svg/item-bag.svg',
    enabled: true,
    resolutionMode: 'progressive',
    check: {
      formula: '@skills.sur.mod',
      threshold: '12'
    },
    progressive: {
      awardMode: 'partial'
    },
    resultGroups: [
      {
        id: 'group-gems',
        name: 'Gems',
        results: [
          { id: 'result-gem', componentId: 'component-gem', quantity: 1, difficulty: 1 }
        ]
      }
    ],
    ...overrides
  };
}

function environment(overrides = {}) {
  return {
    id: 'env-a',
    craftingSystemId: 'system-a',
    name: 'Old Mine',
    description: 'An abandoned mine.',
    enabled: true,
    selectionMode: 'targeted',
    sceneUuid: 'Scene.stale',
    // Manual composition, because that is what `enabledTaskIds` alone means: the
    // environment composes exactly this picked list.
    compositionMode: 'manual',
    enabledTaskIds: ['lib-task'],
    ...overrides
  };
}

test('create, update, list, reorder, and delete operate by crafting system', async () => {
  const { store, settings } = makeMemoryStore({
    saved: [
      environment({ id: 'env-1', name: 'One' }),
      environment({ id: 'env-2', name: 'Two' }),
      environment({ id: 'env-other', craftingSystemId: 'system-disabled', name: 'Other' })
    ]
  });
  store.load();

  const created = await store.create(environment({ id: undefined, name: 'Three' }));
  assert.equal(created.id, 'env-new');

  const updated = await store.update('env-1', { name: 'One Updated' });
  assert.equal(updated.name, 'One Updated');

  await store.reorder('system-a', ['env-new', 'env-1', 'env-2']);
  assert.deepEqual(store.listBySystem('system-a').map(env => env.id), ['env-new', 'env-1', 'env-2']);

  await store.delete('env-2');
  assert.deepEqual(store.listBySystem('system-a').map(env => env.id), ['env-new', 'env-1']);
  assert.deepEqual(settings.get(SETTING_KEYS.GATHERING_ENVIRONMENTS).map(env => env.id), ['env-new', 'env-1', 'env-other']);
});

test('targeted environments may compose gathering task-library records by enabledTaskIds', async () => {
  const { store } = makeMemoryStore();
  store.load();

  const created = await store.create(environment({
    id: 'env-library',
    tasks: [],
    enabledTaskIds: ['task-library-a', 'task-library-b']
  }));
  assert.deepEqual(created.enabledTaskIds, ['task-library-a', 'task-library-b']);
});

test('validation permits an automatic environment backed by a matching library task, and refuses a manual one backed only by a force list', async () => {
  const { store } = makeMemoryStore({
    gatheringConfig: {
      systems: {
        'system-a': {
          tasks: [
            { id: 'task-cave', name: 'Mine Ore', enabled: true, biomes: ['cave'], dropRows: [] },
            { id: 'task-disabled', name: 'Disabled', enabled: false, biomes: ['cave'], dropRows: [] },
            { id: 'task-desert', name: 'Dig Sand', enabled: true, biomes: ['desert'], dropRows: [] }
          ]
        }
      }
    }
  });
  store.load();

  const automatic = await store.create(environment({
    id: 'env-automatic-library',
    enabledTaskIds: [],
    compositionMode: 'automatic',
    biomes: ['cave']
  }));
  assert.deepEqual(automatic.enabledTaskIds, []);

  // Manual composes exactly `enabledTaskIds`, so a force list is not a task source
  // there — it is not consulted at all.
  const manualForced = store.validate(
    environment({
      id: 'env-manual-forced',
      enabledTaskIds: [],
      compositionMode: 'manual',
      forcedTaskIds: ['task-desert'],
    })
  );
  assert.deepEqual(manualForced.issues.map(i => i.code), [CODES.NO_TASK_SOURCE]);

  const unmatched = store.validate(environment({
    id: 'env-unmatched-library',
    enabledTaskIds: [],
    compositionMode: 'automatic',
    biomes: ['swamp']
  }));
  assert.deepEqual(unmatched.issues.map(i => i.code), [CODES.NO_TASK_SOURCE]);
});

test('a disabled environment may be saved without any task source', async () => {
  const { store } = makeMemoryStore();
  store.load();

  // No matching library task and no enabled/forced ids, but disabled — so it may
  // persist as a partially-authored draft. The task-source gate only blocks enable.
  const draft = environment({
    id: 'env-disabled-draft',
    enabled: false,
    enabledTaskIds: [],
    compositionMode: 'automatic',
    biomes: ['swamp']
  });

  const result = store.validate(draft);
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);

  const created = await store.create(draft);
  assert.equal(created.enabled, false);
  assert.deepEqual(created.enabledTaskIds, []);
});

test('enabling a saved task-less environment is rejected', async () => {
  const { store } = makeMemoryStore();
  store.load();

  const created = await store.create(environment({
    id: 'env-toggle-on',
    enabled: false,
    enabledTaskIds: [],
    compositionMode: 'automatic',
    biomes: ['swamp']
  }));
  assert.equal(created.enabled, false);

  await assert.rejects(
    () => store.update('env-toggle-on', { enabled: true }),
    error => {
      assert.ok(error instanceof GatheringEnvironmentValidationError);
      assert.deepEqual(error.issues.map(i => i.code), [CODES.NO_TASK_SOURCE]);
      return true;
    }
  );
  assert.equal(store.validate(store.get('env-toggle-on')).valid, true, 'valid while disabled');
});

test('drop-rate adjustments normalize to non-zero integer deltas and validate raw ranges', async () => {
  const { store } = makeMemoryStore();
  store.load();

  const created = await store.create(environment({
    id: 'env-adjustments',
    enabledTaskIds: ['task-library-a'],
    taskDropRateAdjustments: {
      ' task-library-a ': {
        ' drop-a ': 15,
        'drop-zero': 0
      },
      'task-empty': {
        'drop-empty': 0
      }
    },
    taskDropRateAdjustmentsEnabled: {
      ' task-library-a ': false,
      'task-library-default': true
    },
    eventDropRateAdjustments: {
      ' event-a ': -20,
      'event-zero': 0
    },
    eventDropRateAdjustmentsEnabled: {
      ' event-a ': false,
      'event-default': true
    }
  }));

  assert.deepEqual(created.taskDropRateAdjustments, {
    'task-library-a': { 'drop-a': 15 }
  });
  assert.deepEqual(created.taskDropRateAdjustmentsEnabled, {
    'task-library-a': false
  });
  assert.deepEqual(created.eventDropRateAdjustments, {
    'event-a': -20
  });
  assert.deepEqual(created.eventDropRateAdjustmentsEnabled, {
    'event-a': false
  });

  const invalid = store.validate(environment({
    id: 'env-invalid-adjustments',
    taskDropRateAdjustments: { 'task-library-a': { 'drop-a': 101 } },
    taskDropRateAdjustmentsEnabled: { 'task-library-a': 'false' },
    eventDropRateAdjustments: { 'event-a': -101 },
    eventDropRateAdjustmentsEnabled: { 'event-a': 'false' }
  }));
  assert.equal(invalid.valid, false);
  const tuples = invalid.issues.map(i => [i.code, i.params.field, i.params.taskId, i.params.key]);
  assert.deepEqual(tuples, [
    [CODES.DROP_RATE_ADJUSTMENT_INVALID, 'taskDropRateAdjustments', 'task-library-a', 'drop-a'],
    [CODES.DROP_RATE_ADJUSTMENT_ENABLED_NOT_BOOLEAN, 'taskDropRateAdjustmentsEnabled', undefined, 'task-library-a'],
    [CODES.DROP_RATE_ADJUSTMENT_INVALID, 'eventDropRateAdjustments', undefined, 'event-a'],
    [CODES.DROP_RATE_ADJUSTMENT_ENABLED_NOT_BOOLEAN, 'eventDropRateAdjustmentsEnabled', undefined, 'event-a'],
  ]);
});

test('save rejects an invalid selection mode without writing settings', async () => {
  const { store, writes } = makeMemoryStore();

  await assert.rejects(() => store.save([environment({ selectionMode: 'nonsense' })]), hasIssue(CODES.INVALID_SELECTION_MODE));
  assert.equal(writes.length, 0);
});

test('duplicate deep-clones with a fresh environment id and reset node pools', async () => {
  const source = environment({
    id: 'env-source',
    nodeRuntime: { 'lib-task': { enabled: true, max: 3, current: 1, depletionTiming: 'onStart', respawn: { policy: 'manual' } } }
  });
  const { store } = makeMemoryStore({ saved: [source], ids: ['env-copy'] });
  store.load();

  const copy = await store.duplicate('env-source', { name: 'Old Mine Copy' });
  assert.equal(copy.id, 'env-copy');
  assert.equal(copy.name, 'Old Mine Copy');
  assert.deepEqual(copy.nodeRuntime, {}, 'a duplicate starts with full pools');

  // The source's runtime pool is untouched.
  assert.equal(store.get('env-source').nodeRuntime['lib-task'].current, 1);
});

test('delete environment invokes the environment cleanup hook', async () => {
  const calls = [];
  const runCleanup = {
    removeRunsForSystem: async systemId => calls.push(['system', systemId]),
    removeRunsForEnvironment: async environmentId => calls.push(['environment', environmentId])
  };
  const { store } = makeMemoryStore({
    saved: [environment({ id: 'env-cleanup' })],
    runCleanup
  });
  store.load();

  await store.delete('env-cleanup');
  assert.deepEqual(calls, [['environment', 'env-cleanup']]);
});

test('delete environment defers cleanup until remaining records validate and persist', async () => {
  const calls = [];
  const { store, writes } = makeMemoryStore({
    saved: [
      environment({ id: 'env-delete-me' }),
      environment({ id: 'env-invalid-remaining', craftingSystemId: 'missing-system' })
    ],
    runCleanup: {
      removeRunsForEnvironment: async environmentId => calls.push(environmentId)
    }
  });
  store.load();

  await assert.rejects(
    () => store.delete('env-delete-me'),
    hasIssue(CODES.UNRESOLVED_CRAFTING_SYSTEM_ID, { craftingSystemId: 'missing-system' })
  );

  assert.deepEqual(calls, []);
  assert.equal(writes.length, 0);
  assert.ok(store.get('env-delete-me'));
});

test('cleanup by crafting system removes owned environments and invokes system cleanup', async () => {
  const calls = [];
  const { store } = makeMemoryStore({
    saved: [
      environment({ id: 'env-a', craftingSystemId: 'system-a' }),
      environment({ id: 'env-b', craftingSystemId: 'system-disabled' })
    ],
    runCleanup: {
      removeRunsForSystem: async systemId => calls.push(systemId)
    }
  });
  store.load();

  await store.cleanupByCraftingSystem('system-a');
  assert.deepEqual(store.list().map(env => env.id), ['env-b']);
  assert.deepEqual(calls, ['system-a']);
});

test('cleanup by crafting system defers run cleanup until remaining records validate and persist', async () => {
  const calls = [];
  const { store, writes } = makeMemoryStore({
    saved: [
      environment({ id: 'env-owned', craftingSystemId: 'system-a' }),
      environment({ id: 'env-invalid-remaining', craftingSystemId: 'missing-system' })
    ],
    runCleanup: {
      removeRunsForSystem: async systemId => calls.push(systemId)
    }
  });
  store.load();

  await assert.rejects(
    () => store.cleanupByCraftingSystem('system-a'),
    hasIssue(CODES.UNRESOLVED_CRAFTING_SYSTEM_ID, { craftingSystemId: 'missing-system' })
  );

  assert.deepEqual(calls, []);
  assert.equal(writes.length, 0);
  assert.deepEqual(store.list().map(env => env.id), ['env-owned', 'env-invalid-remaining']);
});

test('disabled gathering feature preserves records but explicit visible query excludes them', () => {
  const { store } = makeMemoryStore({
    saved: [
      environment({ id: 'env-enabled', craftingSystemId: 'system-a' }),
      environment({ id: 'env-disabled', craftingSystemId: 'system-disabled' })
    ]
  });
  store.load();

  assert.deepEqual(store.listBySystem('system-disabled').map(env => env.id), ['env-disabled']);
  assert.deepEqual(
    store.listBySystem('system-disabled', { includeDisabledFeature: false }).map(env => env.id),
    []
  );
});

test('stale sceneUuid is preserved without scene resolution', async () => {
  const { store, settings } = makeMemoryStore({
    saved: [environment({ id: 'env-scene', sceneUuid: 'Scene.no-longer-exists' })]
  });

  const loaded = store.load();
  assert.equal(loaded[0].sceneUuid, 'Scene.no-longer-exists');

  await store.save();
  assert.equal(settings.get(SETTING_KEYS.GATHERING_ENVIRONMENTS)[0].sceneUuid, 'Scene.no-longer-exists');
});

test('preserves a per-environment nodeRuntime map through update and resets it on duplicate', () => {
  const { store } = makeMemoryStore({
    saved: [environment({ id: 'env-nodes', name: 'Mines' })],
    ids: ['env-copy', 'task-copy-1']
  });
  store.load();

  // Default environments have an empty nodeRuntime.
  assert.deepEqual(store.get('env-nodes').nodeRuntime, {});

  // A runtime pool survives update with its current preserved (not reset to max).
  return store.update('env-nodes', {
    nodeRuntime: { 'lib-1': { enabled: true, max: 4, current: 1, depletionTiming: 'onStart', respawn: { policy: 'manual' } } }
  }).then(async (updated) => {
    assert.equal(updated.nodeRuntime['lib-1'].current, 1);
    assert.equal(updated.nodeRuntime['lib-1'].max, 4);

    const copy = await store.duplicate('env-nodes', { name: 'Mines Copy' });
    assert.deepEqual(copy.nodeRuntime, {}, 'a duplicate starts with full pools');
  });
});

test('normalizes the four location availability id lists; legacy region/biomes preserved', async () => {
  // The realms have to exist: realm references are validated at save boundaries, and a
  // normalized system always carried a realm array, so this only ever passed here because the
  // raw fixture systems omitted the key entirely.
  const { store } = makeMemoryStore({
    ids: ['env-loc', 'task-loc'],
    realms: [{ id: 'r1' }, { id: 'r2' }]
  });
  store.load();
  const created = await store.create(environment({
    id: undefined,
    name: 'Located',
    region: 'forest',
    biomes: ['Forest', 'forest'],
    includedRealmIds: ['r1', 'r1', ''],
    excludedRealmIds: ['r2'],
    includedBiomeIds: ['Temperate', 'temperate'],
    excludedBiomeIds: ['Arid']
  }));
  assert.deepEqual(created.includedRealmIds, ['r1']);
  assert.deepEqual(created.excludedRealmIds, ['r2']);
  assert.deepEqual(created.includedBiomeIds, ['temperate']);
  assert.deepEqual(created.excludedBiomeIds, ['arid']);
  // Legacy display metadata untouched.
  assert.equal(created.region, 'forest');
  assert.deepEqual(created.biomes, ['forest']);
});

test('create rejects an includedRealmId that names no realm in the world library', async () => {
  const { store } = makeMemoryStore({
    realms: [{ id: 'known' }],
    ids: ['env-bad', 'task-bad']
  });
  store.load();
  await assert.rejects(
    () => store.create(environment({ id: undefined, name: 'Bad', includedRealmIds: ['unknown'] })),
    hasIssue(CODES.UNKNOWN_INCLUDED_REALM, { realmId: 'unknown' })
  );
  // A known realm id passes.
  const ok = await store.create(environment({ id: undefined, name: 'Good', includedRealmIds: ['known'] }));
  assert.deepEqual(ok.includedRealmIds, ['known']);
});

test('load never throws on a stale includedRealmId (validation is save-time only)', () => {
  // T15. Reading is not repairing: the prune belongs to a save, so a world that is merely
  // opened is never rewritten behind the GM's back.
  const { store, writes } = makeMemoryStore({
    saved: [environment({ id: 'env-stale', includedRealmIds: ['gone'] })],
    realms: [{ id: 'known' }]
  });
  // load() normalizes without validating; no throw, stale id preserved.
  const loaded = store.load();
  assert.deepEqual(loaded.find(e => e.id === 'env-stale').includedRealmIds, ['gone']);
  assert.equal(writes.length, 0, 'load reads; it never persists a prune');
});

// ---------------------------------------------------------------------------
// Pruning a realm id whose realm has left the world library
//
// The reported defect: deleting a realm left every environment citing it with an id that
// names nothing, and because environments persist as ONE world list validated in full on
// every write, that made every environment in the world unsaveable — including the save that
// would have repaired it. A stale id the persisted record ALREADY carried is therefore pruned
// rather than rejected; an id a write INTRODUCES is still rejected.
// ---------------------------------------------------------------------------

function staleWorld(overrides = {}) {
  return makeMemoryStore({
    saved: [
      environment({ id: 'env-mine', name: 'Old Mine', includedRealmIds: ['gone', 'known'] }),
      environment({ id: 'env-cave', name: 'Deep Cave', includedRealmIds: ['gone'] })
    ],
    realms: [{ id: 'known' }],
    ids: [],
    ...overrides
  });
}

test('a stale realm id is pruned from EVERY environment by the save that repairs one of them', async () => {
  // T6. The reporter's world: two environments gated on a realm the GM deleted, and an edit to
  // one of them that would not save. It saves, and the whole world is repaired in that write.
  const { store, warnings } = staleWorld();
  store.load();

  const updated = await store.update('env-cave', {
    ...environment({ id: 'env-cave', name: 'Deep Cave', includedRealmIds: ['gone'] }),
    enabledTaskIds: ['lib-task', 'lib-task-2']
  });

  assert.deepEqual(updated.enabledTaskIds, ['lib-task', 'lib-task-2'], 'the GM edit landed');
  assert.deepEqual(updated.includedRealmIds, []);
  assert.deepEqual(
    store.list().map(env => env.includedRealmIds),
    [['known'], []],
    'the untouched environment is repaired too, and its surviving realm is kept'
  );
  assert.equal(warnings.length, 1, 'one write, one report — not one line per environment');
  assert.match(warnings[0], /Old Mine/);
  assert.match(warnings[0], /Deep Cave/);
  assert.match(warnings[0], /gone/);
});

test('an update that INTRODUCES an unknown realm id is still rejected, and writes nothing', async () => {
  // T7. Pruning must not become a licence to author a reference to a place that does not exist.
  const { store, writes } = staleWorld();
  store.load();

  await assert.rejects(
    () => store.update('env-mine', { includedRealmIds: ['known', 'brand-new'] }),
    hasIssue(CODES.UNKNOWN_INCLUDED_REALM, { realmId: 'brand-new' })
  );
  assert.equal(writes.length, 0, 'a rejected save leaves the world exactly as it was');
  assert.deepEqual(store.get('env-mine').includedRealmIds, ['gone', 'known']);
});

test('a full-record patch re-sending the record’s OWN stale id does not count as introducing it', async () => {
  // T8. Every manager write sends the whole record back, so "the patch mentions the id" cannot
  // be what distinguishes a new reference from an inherited one — the persisted record is.
  const { store } = staleWorld();
  store.load();
  const whole = store.get('env-mine');

  const saved = await store.update('env-mine', { ...whole, name: 'Renamed Mine' });

  assert.equal(saved.name, 'Renamed Mine');
  assert.deepEqual(saved.includedRealmIds, ['known']);
});

test('create owns every id it names; duplicate inherits its source’s and owns its overrides', async () => {
  // T9. A record with no persisted counterpart has no inherited membership to forgive.
  const { store } = staleWorld({ ids: ['env-new', 'env-copy', 'env-copy-2', 'env-copy-3'] });
  store.load();

  await assert.rejects(
    () => store.create(environment({ id: undefined, name: 'Fresh', includedRealmIds: ['gone'] })),
    hasIssue(CODES.UNKNOWN_INCLUDED_REALM, { realmId: 'gone' })
  );

  // Before any persist has pruned the source: an override re-sending the source's own stale id
  // is indistinguishable from inheritance, so it is pruned rather than rejected.
  const resent = await store.duplicate('env-mine', { includedRealmIds: ['gone', 'known'] });
  assert.deepEqual(resent.includedRealmIds, ['known'], 'a re-sent inherited stale id is pruned');

  const copy = await store.duplicate('env-mine', { name: 'Copy of the Mine' });
  assert.deepEqual(copy.includedRealmIds, ['known'], 'the inherited stale id is pruned, not fatal');

  await assert.rejects(
    () => store.duplicate('env-mine', { includedRealmIds: ['known', 'elsewhere'] }),
    hasIssue(CODES.UNKNOWN_INCLUDED_REALM, { realmId: 'elsewhere' }),
    'an override naming an id the source never carried is a new reference, so it is rejected'
  );
});

test('a list-level save still rejects a record with no persisted counterpart that names an unknown realm', async () => {
  // The prune's blast radius, pinned. A whole-list save is how an IMPORT lands, so a baseline
  // rule that forgave every stale id would silently strip an imported environment's realm gate
  // instead of reporting that the world lacks the place it names.
  const { store, writes } = staleWorld();
  store.load();

  await assert.rejects(
    () =>
      store.save([
        ...store.list(),
        environment({ id: 'env-imported', name: 'Imported', includedRealmIds: ['gone'] })
      ]),
    hasIssue(CODES.UNKNOWN_INCLUDED_REALM, { realmId: 'gone' })
  );
  assert.equal(writes.length, 0, 'a record the world has never seen owns every id it names');
});

test('delete, reorder and cleanupByCraftingSystem all succeed on a world carrying stale ids', async () => {
  // T10. Every one of these rewrites the whole list, so before the prune every one of them
  // failed on a world with a deleted realm.
  const { store } = staleWorld();
  store.load();

  assert.equal(await store.delete('env-cave'), true);
  assert.deepEqual(store.list().map(env => env.id), ['env-mine']);

  const reordered = await store.reorder('system-a', ['env-mine']);
  assert.deepEqual(reordered.map(env => env.id), ['env-mine']);
  assert.deepEqual(store.get('env-mine').includedRealmIds, ['known']);

  assert.equal(await store.cleanupByCraftingSystem('system-a'), true);
  assert.deepEqual(store.list(), []);
});

test('an excludedRealmId is pruned on exactly the same terms as an included one', async () => {
  // T11. Both lists are realm membership; a realm that is gone cannot exclude anything either.
  const { store } = makeMemoryStore({
    saved: [environment({ id: 'env-x', name: 'Barrens', excludedRealmIds: ['gone', 'known'] })],
    realms: [{ id: 'known' }],
    ids: []
  });
  store.load();

  const saved = await store.update('env-x', { name: 'Barrens Renamed' });
  assert.deepEqual(saved.excludedRealmIds, ['known']);

  await assert.rejects(
    () => store.update('env-x', { excludedRealmIds: ['known', 'nowhere'] }),
    hasIssue(CODES.UNKNOWN_EXCLUDED_REALM, { realmId: 'nowhere' })
  );
});

test('an environment whose last realm id is pruned is simply no longer realm-gated', async () => {
  // T12. The prune must never delete or disable the environment: it stops being restricted to
  // a place, which is the only honest reading of a world whose GM removed that place.
  const { store } = makeMemoryStore({
    saved: [environment({ id: 'env-only', name: 'Only Gate', includedRealmIds: ['gone'] })],
    realms: [{ id: 'known' }],
    ids: []
  });
  store.load();

  const saved = await store.update('env-only', { name: 'Only Gate' });
  assert.equal(saved.enabled, true, 'still enabled');
  assert.equal(
    environmentHasLocationRules(store.get('env-only')),
    false,
    'ungated, not deleted and not disabled'
  );
});

test('a world whose realm library cannot be read prunes nothing and rejects nothing', async () => {
  // T13. The prune is keyed to the SAME resolved library the validation uses. With no library
  // there is no evidence that an id is stale, and destroying references on no evidence is worse
  // than carrying them.
  const { store } = makeMemoryStore({
    saved: [environment({ id: 'env-mine', name: 'Old Mine', includedRealmIds: ['gone'] })],
    travelStore: null,
    ids: []
  });
  store.load();

  const saved = await store.update('env-mine', { name: 'Still Mine' });
  assert.deepEqual(saved.includedRealmIds, ['gone'], 'unresolvable is not the same as stale');
  await assert.doesNotReject(
    () => store.update('env-mine', { includedRealmIds: ['gone', 'brand-new'] }),
    'with no library there is no evidence to reject on either'
  );
});

test('an EMPTY realm library is a readable one, so it still prunes', async () => {
  // T14. The GM deleted their last realm. An empty array is an answer; `undefined` is not.
  const { store, warnings } = makeMemoryStore({
    saved: [environment({ id: 'env-mine', name: 'Old Mine', includedRealmIds: ['gone'] })],
    realms: [],
    ids: []
  });
  store.load();

  const saved = await store.update('env-mine', { name: 'Still Mine' });
  assert.deepEqual(saved.includedRealmIds, []);
  assert.equal(warnings.length, 1);
});

test('deleting a realm mid-session leaves the very next environment save able to repair it', async () => {
  // The end-to-end shape of the bug, driven through the fixture's live realm library.
  const { store, realms } = makeMemoryStore({
    saved: [environment({ id: 'env-mine', name: 'Old Mine', includedRealmIds: ['doomed'] })],
    realms: [{ id: 'doomed' }],
    ids: []
  });
  store.load();
  realms.length = 0;

  const saved = await store.update('env-mine', { enabledTaskIds: ['lib-task', 'lib-task-2'] });
  assert.deepEqual(saved.includedRealmIds, []);
  assert.deepEqual(saved.enabledTaskIds, ['lib-task', 'lib-task-2']);
});

test('a runtime nodeRuntime write through the real node service prunes the whole world and reports once', async () => {
  // A save boundary is every write that persists the environment list, not only an authoring
  // save: node depletion, restock and respawn go through `environmentStore.update` too. Driven
  // through the REAL node service and the REAL store, because a double for either is exactly
  // the seam that would hide a runtime writer bypassing the repair.
  const { store, warnings } = staleWorld();
  store.load();
  const nodeService = new GatheringNodeService({
    environmentStore: store,
    getConfig: () => ({
      systems: {
        'system-a': {
          tasks: [{ id: 'lib-task', nodes: { enabled: true, max: 3, current: 3, respawn: { policy: 'manual' } } }]
        }
      }
    })
  });

  const updated = await nodeService.restockNode({ environmentId: 'env-mine', taskId: 'lib-task', current: 1, max: 3 });

  assert.equal(updated.nodeRuntime['lib-task'].current, 1, 'the runtime write itself landed');
  assert.deepEqual(updated.includedRealmIds, ['known'], 'the stale id is gone, the surviving realm kept');
  assert.equal(updated.enabled, true, 'a repair is not a disable');
  assert.deepEqual(
    store.get('env-cave').includedRealmIds,
    [],
    'the environment nobody touched is repaired by the same write'
  );
  assert.equal(warnings.length, 1, 'one write, one report');
  assert.match(warnings[0], /gone/);
});

test('a conditions write through the real rich-state service prunes on the same terms', async () => {
  // The other runtime writer. It reaches the store directly rather than through the node
  // service, so it is its own path to the save boundary.
  const { store, warnings } = staleWorld();
  store.load();
  const richState = new GatheringRichStateService({ environmentStore: store });

  const updated = await richState.updateConditions({
    environmentId: 'env-mine',
    conditions: { weather: 'rain' }
  });

  assert.equal(updated.conditions.weather, 'rain', 'the conditions write itself landed');
  assert.deepEqual(updated.includedRealmIds, ['known']);
  assert.equal(updated.enabled, true);
  assert.deepEqual(store.get('env-cave').includedRealmIds, []);
  assert.equal(warnings.length, 1, 'one write, one report');
});

// Legacy-acceptance fallback on read (imports bypass the 1.0.0 startup migration)

test('_normalizeEnvironment accepts legacy hazard-schema keys and values on read', () => {
  const { store } = makeMemoryStore();
  const normalized = store._normalizeEnvironment({
    id: 'env-legacy',
    craftingSystemId: 'system-a',
    enabledHazardIds: ['h1'],
    disabledHazardIds: ['h2'],
    forcedHazardIds: ['h3'],
    hazardOrder: ['h1', 'h3'],
    hazardSelectionMode: 'highestRankedDrop',
    hazardPolicy: 'failureWithHazard',
    hazardDropRateAdjustments: { h1: 20 },
    hazardDropRateAdjustmentsEnabled: { h1: false }
  });
  assert.deepEqual(normalized.enabledEventIds, ['h1']);
  assert.deepEqual(normalized.disabledEventIds, ['h2']);
  assert.deepEqual(normalized.forcedEventIds, ['h3']);
  assert.deepEqual(normalized.eventOrder, ['h1', 'h3']);
  assert.equal(normalized.eventSelectionMode, 'highestRankedDrop');
  assert.equal(normalized.eventPolicy, 'failureWithEvent', 'legacy policy value coerced');
  assert.deepEqual(normalized.eventDropRateAdjustments, { h1: 20 });
  assert.deepEqual(normalized.eventDropRateAdjustmentsEnabled, { h1: false });
});

test('_normalizeEnvironment defaults an unknown event policy to successWithEvent', () => {
  const { store } = makeMemoryStore();
  const normalized = store._normalizeEnvironment({ craftingSystemId: 'system-a', hazardPolicy: 'nonsense' });
  assert.equal(normalized.eventPolicy, 'successWithEvent');
});

test('_normalizeEnvironment accepts legacy region-schema id lists on read (pre-1.1.0 import)', () => {
  const { store } = makeMemoryStore();
  const normalized = store._normalizeEnvironment({
    id: 'env-legacy-realm',
    craftingSystemId: 'system-a',
    includedRegionIds: ['r1', 'r2'],
    excludedRegionIds: ['r3']
  });
  assert.deepEqual(normalized.includedRealmIds, ['r1', 'r2'], 'legacy includedRegionIds read as includedRealmIds');
  assert.deepEqual(normalized.excludedRealmIds, ['r3'], 'legacy excludedRegionIds read as excludedRealmIds');
});

test('_normalizeEnvironment prefers the new realm id lists when both are present', () => {
  const { store } = makeMemoryStore();
  const normalized = store._normalizeEnvironment({
    craftingSystemId: 'system-a',
    includedRealmIds: ['new'],
    includedRegionIds: ['legacy']
  });
  assert.deepEqual(normalized.includedRealmIds, ['new'], 'new key wins over legacy when both present');
});
