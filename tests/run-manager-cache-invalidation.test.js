import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

import { registerModuleHooks } from '../src/bootstrap/hooks.js';
import { CraftingRunManager } from '../src/systems/CraftingRunManager.js';
import { SalvageRunManager } from '../src/systems/SalvageRunManager.js';
import {
  runContainerDiffPaths,
  runContainersChanged,
  worldRunsOrSupplyChanged,
} from '../src/systems/runFlagInvalidation.js';
import {
  FakeActor as SharedActor,
  setupRunManagerGlobals as setupGlobals,
} from './helpers/run-manager-fakes.js';

// Read side: the run managers cache an actor's runs in memory and never learn about a
// write another client (or the primary-GM world-time resume) makes to the actor's run flags.

function stepRecipe(id) {
  return {
    id,
    craftingSystemId: 'system-1',
    getExecutionSteps: () => [{ id: `${id}-s1`, name: 'One' }],
  };
}

// Simulate a remote (player) client's replicated write landing on the GM's client: Foundry replaces
// the actor's flag with a FRESH merged object on sync, so deep-clone the stored container into a
// NEW object and add the player's run WITHOUT going through the GM manager's in-memory cache.
function remoteWriteActiveCraftingRun(actor, run) {
  const prev = actor._flags?.fabricate?.['fabricate.craftingRuns'] ?? { active: {}, history: [] };
  actor._flags.fabricate = actor._flags.fabricate || {};
  actor._flags.fabricate['fabricate.craftingRuns'] = {
    active: { ...(prev.active || {}), [run.id]: run },
    history: [...(prev.history || [])],
  };
}

test('CraftingRunManager: invalidateCache lets a GM see a run another client replicated in', async () => {
  setupGlobals();
  const actor = new SharedActor();
  const gmManager = new CraftingRunManager();

  // The GM persists something to this actor (seeding + freezing its cache).
  await gmManager.createRun(actor, stepRecipe('recipe-1'), [actor], 'gm-1');
  assert.equal(gmManager.getActiveRuns(actor).length, 1, 'GM sees the run it just persisted');

  // A player starts a run on the same actor; it replicates into the synced document.
  remoteWriteActiveCraftingRun(actor, {
    id: 'R2',
    actorUuid: actor.uuid,
    userId: 'player-9',
    craftingSystemId: 'system-1',
    recipeId: 'recipe-2',
    status: 'inProgress',
    currentStepIndex: 0,
    steps: [{ stepId: 'r2-s1', stepName: 'One', status: 'inProgress' }],
  });

  // A fresh manager proves the synced flag genuinely holds BOTH runs.
  const freshIds = new CraftingRunManager()
    .getActiveRuns(actor)
    .map((r) => r.id)
    .sort();
  assert.deepEqual(freshIds, ['R2', 'rid-1'], 'the synced flag holds both runs');

  // Before invalidation the GM's frozen cache still hides the player's run (the bug).
  assert.deepEqual(
    gmManager.getActiveRuns(actor).map((r) => r.id),
    ['rid-1'],
    'stale cache hides the replicated run until invalidated'
  );

  // The updateActor hook invalidates the cache; the next read re-reads the document.
  gmManager.invalidateCache(actor.id);
  assert.deepEqual(
    gmManager
      .getActiveRuns(actor)
      .map((r) => r.id)
      .sort(),
    ['R2', 'rid-1'],
    'after invalidateCache the GM sees the replicated run too'
  );
});

test('SalvageRunManager: invalidateCache lets a GM see a run another client replicated in', async () => {
  setupGlobals();
  const actor = new SharedActor('Salvager');
  const gmManager = new SalvageRunManager();

  const seed = await gmManager.createRun(actor, {
    craftingSystemId: 'system-1',
    componentId: 'component-1',
    status: 'inProgress',
  });
  assert.equal(gmManager.getActiveRuns(actor).length, 1);

  // Remote replicated salvage run (doubly-nested salvageRuns flag path).
  const prev = actor._flags.fabricate['fabricate.salvageRuns'];
  actor._flags.fabricate['fabricate.salvageRuns'] = {
    active: {
      ...(prev.active || {}),
      S2: {
        id: 'S2',
        actorUuid: actor.uuid,
        userId: 'player-9',
        craftingSystemId: 'system-1',
        componentId: 'component-2',
        status: 'inProgress',
      },
    },
    history: [...(prev.history || [])],
  };

  assert.deepEqual(
    gmManager.getActiveRuns(actor).map((r) => r.id),
    [seed.id],
    'stale cache hides the replicated salvage run until invalidated'
  );

  gmManager.invalidateCache(actor.id);
  assert.deepEqual(
    gmManager
      .getActiveRuns(actor)
      .map((r) => r.id)
      .sort(),
    ['S2', seed.id].sort(),
    'after invalidateCache the GM sees the replicated salvage run'
  );
});

test('runContainersChanged: matches the doubly-nested crafting/salvage and single-scope gathering flag paths', () => {
  const has = (object, path) =>
    String(path)
      .split('.')
      .every((seg) => {
        if (object == null || typeof object !== 'object' || !(seg in object)) return false;
        object = object[seg];
        return true;
      });

  const crafting = { flags: { fabricate: { fabricate: { craftingRuns: { active: {} } } } } };
  assert.deepEqual(runContainersChanged(crafting, has), ['crafting']);

  const salvage = { flags: { fabricate: { fabricate: { salvageRuns: { history: [] } } } } };
  assert.deepEqual(runContainersChanged(salvage, has), ['salvage']);

  const gathering = { flags: { fabricate: { gatheringRuns: { active: {} } } } };
  assert.deepEqual(runContainersChanged(gathering, has), ['gathering']);

  // The single-scope crafting path must NOT match (would silently never fire).
  const wrongDepth = { flags: { fabricate: { craftingRuns: { active: {} } } } };
  assert.deepEqual(runContainersChanged(wrongDepth, has), []);

  // A noisy HP-tick diff touches no run flag.
  const hpTick = { system: { attributes: { hp: { value: 3 } } } };
  assert.deepEqual(runContainersChanged(hpTick, has), []);
});

// Update-operator spellings. An update operator is part of the last path segment, so a
// write using one arrives under a different key: the `1.34.0` remap force-replaces each run
// container (`==<container>`), and a V13 container-level deletion arrives as `-=<container>`.

/** The segment-walking probe `foundry.utils.hasProperty` implements at runtime. */
function hasSegmentPath(object, path) {
  let node = object;
  for (const segment of String(path).split('.')) {
    if (node == null || typeof node !== 'object' || !(segment in node)) return false;
    node = node[segment];
  }
  return true;
}

/** The expanded diff Foundry hands `updateActor` for one flattened update key. */
function expandedDiff(updateKey) {
  const segments = updateKey.split('.');
  const diff = {};
  let node = diff;
  for (const segment of segments.slice(0, -1)) {
    node[segment] = {};
    node = node[segment];
  }
  node[segments.at(-1)] = { active: {}, history: [] };
  return diff;
}

for (const [operator, why] of [
  ['==', 'the forced replacement the 1.34.0 essence remap writes'],
  ['-=', 'a container-level deletion any writer can still send on V13'],
]) {
  test(`runContainersChanged matches a \`${operator}\` diff at BOTH flag depths (${why})`, () => {
    // Both depths in one test, because the asymmetry is the trap: crafting and salvage are
    // doubly nested and gathering is single-scope, so a fix that hard-coded one parent path
    // would leave the other silently unmatched exactly as the bare spelling did.
    assert.deepEqual(
      runContainersChanged(
        expandedDiff(`flags.fabricate.fabricate.${operator}craftingRuns`),
        hasSegmentPath
      ),
      ['crafting']
    );
    assert.deepEqual(
      runContainersChanged(
        expandedDiff(`flags.fabricate.fabricate.${operator}salvageRuns`),
        hasSegmentPath
      ),
      ['salvage']
    );
    assert.deepEqual(
      runContainersChanged(
        expandedDiff(`flags.fabricate.${operator}gatheringRuns`),
        hasSegmentPath
      ),
      ['gathering'],
      'the SINGLE-scope depth, derived from the descriptor rather than written out'
    );
  });
}

test('the operator match is NOT a widening: an unrelated container still returns []', () => {
  // The risk in teaching a matcher a new spelling is that it starts matching everything.
  // Each container is probed under its own last segment only.
  const unrelated = [
    'flags.fabricate.fabricate.==learnedRecipes',
    'flags.fabricate.fabricate.-=alchemyDeadEnds',
    'flags.fabricate.==someOtherModuleFlag',
    'flags.other-module.==craftingRuns',
  ];
  for (const updateKey of unrelated) {
    assert.deepEqual(
      runContainersChanged(expandedDiff(updateKey), hasSegmentPath),
      [],
      `${updateKey} touches no Fabricate run container`
    );
  }
  // The wrong depth stays wrong under an operator too: a single-scope crafting write is
  // not a thing Fabricate does, and matching it would fire the hook on a flag nobody reads.
  assert.deepEqual(
    runContainersChanged(expandedDiff('flags.fabricate.==craftingRuns'), hasSegmentPath),
    []
  );
  // A noisy HP tick is still the common case and must stay free.
  assert.deepEqual(
    runContainersChanged({ system: { attributes: { hp: { value: 3 } } } }, hasSegmentPath),
    []
  );
});

test('the prefix goes on the LAST segment only, never an interior one', () => {
  // `flags.fabricate.==fabricate.craftingRuns` is a different write — it force-replaces the
  // whole `fabricate` scope object — and a matcher that prefixed interior segments would
  // claim it as a `craftingRuns` touch.
  assert.deepEqual(runContainerDiffPaths('flags.fabricate.fabricate.craftingRuns'), [
    'flags.fabricate.fabricate.craftingRuns',
    'flags.fabricate.fabricate.-=craftingRuns',
    'flags.fabricate.fabricate.==craftingRuns',
  ]);
  assert.deepEqual(runContainerDiffPaths('flags.fabricate.gatheringRuns'), [
    'flags.fabricate.gatheringRuns',
    'flags.fabricate.-=gatheringRuns',
    'flags.fabricate.==gatheringRuns',
  ]);
  assert.deepEqual(runContainerDiffPaths('bare'), ['bare', '-=bare', '==bare'], 'no leading dot');
  assert.deepEqual(runContainerDiffPaths(''), []);
});

test('the default probe matches the injected one, so both seams see the operator spellings', () => {
  // The probe is injectable — `foundry.utils.hasProperty` at runtime, `hasByPath` by
  // default — and a fix that worked under only one of them would pass every test in this
  // file while failing in Foundry, or the reverse.
  const diff = expandedDiff('flags.fabricate.fabricate.==craftingRuns');
  assert.deepEqual(runContainersChanged(diff), ['crafting'], 'the hasByPath default');
  assert.deepEqual(
    runContainersChanged(diff, hasSegmentPath),
    ['crafting'],
    'and the injected one'
  );
  assert.deepEqual(runContainersChanged(diff, 'not a function'), ['crafting'], 'and the fallback');
});

/** Hook registration and `foundry.utils.hasProperty` recorded for one test; `restore` undoes it. */
function installHookGlobals(hasProperty) {
  const registered = new Map();
  const previous = { Hooks: globalThis.Hooks, foundry: globalThis.foundry };
  const record = (event, handler) => registered.set(event, handler);
  globalThis.Hooks = { on: record, once: record };
  globalThis.foundry = { utils: { hasProperty } };
  return { registered, restore: () => Object.assign(globalThis, previous) };
}

test('the updateActor hook drops only the cache its diff touches, via core hasProperty', () => {
  // The filter is load-bearing: `updateActor` fires on every HP tick. An unfiltered hook
  // would be a performance defect, and a filter that never matches is this whole bug.
  const probed = [];
  const invalidated = [];
  const { registered, restore } = installHookGlobals(
    (object, path) => probed.push(path) && hasSegmentPath(object, path)
  );
  const manager = (kind) => ({ invalidateCache: (key) => invalidated.push([kind, key]) });
  const actor = { id: 'actor-1', uuid: 'Actor.actor-1' };
  const update = (changes) => registered.get('updateActor')(actor, changes, {}, 'user-1');
  const scanned = [];
  try {
    registerModuleHooks({
      fabricate: {
        craftingRunManager: manager('crafting'),
        salvageRunManager: manager('salvage'),
        gatheringRunManager: manager('gathering'),
      },
      processIterativeRests: ({ actors }) => {
        scanned.push(actors);
      },
    });
    update({ system: { attributes: { hp: { value: 3 } } } });
    assert.deepEqual(invalidated, [], 'an HP tick drops nothing');
    assert.ok(probed.length > 0, 'and was filtered through foundry.utils.hasProperty');
    update(expandedDiff('flags.fabricate.fabricate.==craftingRuns'));
    update(expandedDiff('flags.fabricate.fabricate.salvageRuns'));
    update(expandedDiff('flags.fabricate.gatheringRuns'));
    assert.deepEqual(invalidated, [
      ['crafting', 'actor-1'],
      ['salvage', 'actor-1'],
      ['gathering', 'Actor.actor-1'],
    ]);
    assert.deepEqual(scanned, [[actor]], 'only a crafting run write asks the rest scan');
  } finally {
    restore();
  }
});

test('the updateActor hook logs a rest scan that rejects instead of leaving it unhandled', async () => {
  const { registered, restore } = installHookGlobals(hasSegmentPath);
  const logged = [];
  const logError = mock.method(console, 'error', (...args) => {
    logged.push(args);
  });
  const failure = new Error('the scan failed');
  try {
    registerModuleHooks({
      fabricate: { craftingRunManager: { invalidateCache: () => {} } },
      processIterativeRests: () => Promise.reject(failure),
    });
    registered.get('updateActor')(
      { id: 'actor-1' },
      expandedDiff('flags.fabricate.fabricate.==craftingRuns'),
      {},
      'user-1'
    );
    await new Promise((settle) => setTimeout(settle, 0));
    assert.deepEqual(
      logged.map((args) => [args.length, args.at(-1)]),
      [[2, failure]],
      'one log line carrying the rejection'
    );
  } finally {
    logError.mock.restore();
    restore();
  }
});

// The manager re-reads its run memo and the Sessions roster on a Session Supply write.
const at = (path, value) => {
  const diff = {};
  let node = diff;
  const segments = path.split('.');
  for (const segment of segments.slice(0, -1)) node = node[segment] = {};
  node[segments.at(-1)] = value;
  return diff;
};
const SUPPLY = 'flags.fabricate.fabricate.sessionSupply';
const WORLD_ACTOR = Object.freeze({ id: 'actor-1' });

for (const [label, diff] of [
  ['a plain entry for one system', at(`${SUPPLY}.forge`, { available: 2, accruedThrough: 0 })],
  ['a V13 per-system deletion', at(`${SUPPLY}.-=forge`, null)],
  ['a V14 deletion operator at the plain path', at(`${SUPPLY}.forge`, { __operator: 'delete' })],
  ['a forced replacement of the whole flag', at('flags.fabricate.fabricate.==sessionSupply', {})],
  ['a craftingRuns write', at('flags.fabricate.fabricate.craftingRuns', { active: {} })],
]) {
  test(`worldRunsOrSupplyChanged answers true for ${label}`, () => {
    assert.equal(worldRunsOrSupplyChanged(WORLD_ACTOR, diff), true);
  });
}

for (const [label, actor, diff] of [
  ['a foreign module flag', WORLD_ACTOR, at('flags.other.sessionSupply.forge', { available: 1 })],
  ['an HP-only diff', WORLD_ACTOR, at('system.attributes.hp.value', 3)],
  ['a pack actor', { id: 'actor-1', pack: 'world.heroes' }, at(`${SUPPLY}.forge`, {})],
  ['a token actor', { id: 'actor-1', isToken: true }, at(`${SUPPLY}.forge`, {})],
  ['no diff', WORLD_ACTOR, null],
]) {
  test(`worldRunsOrSupplyChanged answers false for ${label}`, () => {
    assert.equal(worldRunsOrSupplyChanged(actor, diff), false);
  });
}
