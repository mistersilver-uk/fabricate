import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { CRAFTING_DATA_CHANGED_HOOK as PRODUCER_HOOK } from '../../src/systems/craftingDataChange.js';
import { INVALIDATION_DOMAIN_NAMES } from '../../src/systems/invalidationDomains.js';
import {
  RUN_CONTAINER_FLAG_PATHS,
  runContainerDiffPaths,
} from '../../src/systems/runFlagInvalidation.js';
import {
  subscribeInventoryChange,
  subscribeCraftingDataChange,
  subscribeActorRunFlagChange,
  subscribeSelectedActorRunFlagChanges,
  subscribePlayerRosterChange,
  subscribeSelectableActorsChange,
  subscribeGatheringStaminaChange,
  CRAFTING_DATA_CHANGED_HOOK,
  RUN_FLAG_DIFF_PATHS,
  RUN_OR_SUPPLY_FLAG_DIFF_PATHS,
  readCraftingDataFallbackCount,
  resetCraftingDataFallbackCount,
} from '../../src/ui/svelte/util/foundryHooks.js';
import { FakeForcedDeletion, FakeForcedReplacement } from '../helpers/forcedDeletion.js';
import { installFoundryBridgeEnv } from '../helpers/foundryBridgeEnv.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('subscribeInventoryChange', () => {
  let env;
  let hooks;
  beforeEach(() => {
    env = installFoundryBridgeEnv();
    hooks = env.hooks;
  });
  afterEach(() => env.restore());

  it('registers create/update/delete item hooks and unsubscribes cleanly', () => {
    const unsubscribe = subscribeInventoryChange(() => {});
    assert.equal(hooks.count('createItem'), 1);
    assert.equal(hooks.count('updateItem'), 1);
    assert.equal(hooks.count('deleteItem'), 1);
    unsubscribe();
    assert.equal(hooks.count('createItem'), 0);
    assert.equal(hooks.count('updateItem'), 0);
    assert.equal(hooks.count('deleteItem'), 0);
  });

  it('fires the handler for a relevant actor on create, update, and delete', async () => {
    let calls = 0;
    subscribeInventoryChange(() => (calls += 1), {
      isRelevantActor: (id) => id === 'actor-1',
      debounceMs: 5,
    });

    hooks.fire('createItem', { actor: { id: 'actor-1' } });
    await wait(15);
    hooks.fire('updateItem', { actor: { id: 'actor-1' } });
    await wait(15);
    hooks.fire('deleteItem', { parent: { id: 'actor-1' } });
    await wait(15);

    assert.equal(calls, 3);
  });

  it('ignores irrelevant actors and world (no-parent) items', async () => {
    let calls = 0;
    subscribeInventoryChange(() => (calls += 1), {
      isRelevantActor: (id) => id === 'actor-1',
      debounceMs: 5,
    });

    hooks.fire('updateItem', { actor: { id: 'actor-2' } }); // wrong actor
    hooks.fire('createItem', {}); // world/sidebar item, no actor parent
    hooks.fire('deleteItem', { parent: null });
    await wait(15);

    assert.equal(calls, 0);
  });

  it('coalesces a burst of relevant changes into a single handler call', async () => {
    let calls = 0;
    subscribeInventoryChange(() => (calls += 1), {
      isRelevantActor: () => true,
      debounceMs: 20,
    });

    // A craft: delete N ingredients + create the product, all within the window.
    for (let i = 0; i < 5; i += 1) hooks.fire('deleteItem', { actor: { id: 'a' } });
    hooks.fire('createItem', { actor: { id: 'a' } });
    await wait(40);

    assert.equal(calls, 1);
  });

  it('reads the relevance predicate at fire time (tracks live selection)', async () => {
    let selected = 'actor-1';
    let calls = 0;
    subscribeInventoryChange(() => (calls += 1), {
      isRelevantActor: (id) => id === selected,
      debounceMs: 5,
    });

    hooks.fire('updateItem', { actor: { id: 'actor-2' } });
    await wait(15);
    assert.equal(calls, 0, 'actor-2 not relevant yet');

    selected = 'actor-2';
    hooks.fire('updateItem', { actor: { id: 'actor-2' } });
    await wait(15);
    assert.equal(calls, 1, 'actor-2 became relevant');
  });

  it('cancels a pending debounced call on unsubscribe', async () => {
    let calls = 0;
    const unsubscribe = subscribeInventoryChange(() => (calls += 1), {
      isRelevantActor: () => true,
      debounceMs: 20,
    });

    hooks.fire('createItem', { actor: { id: 'a' } });
    unsubscribe();
    await wait(40);

    assert.equal(calls, 0);
  });

  it('no-ops when Hooks is absent', () => {
    delete globalThis.Hooks;
    assert.doesNotThrow(() => {
      const unsubscribe = subscribeInventoryChange(() => {});
      unsubscribe();
    });
  });
});

describe('subscribePlayerRosterChange', () => {
  let env;
  let hooks;
  beforeEach(() => {
    env = installFoundryBridgeEnv();
    hooks = env.hooks;
  });
  afterEach(() => env.restore());

  it('fires on a world actor`s name, art or ownership, and a user`s name, and unsubscribes', () => {
    let calls = 0;
    const unsubscribe = subscribePlayerRosterChange(() => {
      calls += 1;
    });
    for (const diff of [{ name: 'Brenna' }, { img: 'b.webp' }, { ownership: { u1: 3 } }]) {
      hooks.fire('updateActor', { id: 'a1' }, diff);
    }
    hooks.fire('updateUser', { id: 'u1' }, { name: 'Ana' });
    assert.equal(calls, 4);
    unsubscribe();
    assert.equal(hooks.count('updateActor') + hooks.count('updateUser'), 0);
  });

  it('ignores an HP tick, a flag write, a user`s colour, and a pack or token actor', () => {
    let calls = 0;
    subscribePlayerRosterChange(() => {
      calls += 1;
    });
    hooks.fire('updateActor', { id: 'a1' }, { system: { attributes: { hp: { value: 3 } } } });
    hooks.fire('updateActor', { id: 'a1' }, { flags: { fabricate: {} } });
    hooks.fire('updateActor', { id: 'a1', pack: 'world.heroes' }, { name: 'Brenna' });
    hooks.fire('updateActor', { id: 'a1', isToken: true }, { name: 'Brenna' });
    hooks.fire('updateUser', { id: 'u1' }, { color: '#fff' });
    assert.equal(calls, 0);
  });

  it('no-ops when Hooks is absent', () => {
    delete globalThis.Hooks;
    assert.doesNotThrow(() => subscribePlayerRosterChange(() => {})());
  });
});

describe('subscribeSelectableActorsChange', () => {
  let env;
  let hooks;
  beforeEach(() => {
    env = installFoundryBridgeEnv();
    hooks = env.hooks;
  });
  afterEach(() => env.restore());

  it('fires on a world actor created, deleted or re-owned and on a user change, and unsubscribes', () => {
    let calls = 0;
    const unsubscribe = subscribeSelectableActorsChange(() => {
      calls += 1;
    });
    hooks.fire('createActor', { id: 'a2' });
    hooks.fire('deleteActor', { id: 'a1' });
    hooks.fire('updateActor', { id: 'a1' }, { ownership: { u1: 0 } });
    hooks.fire('updateUser', { id: 'u1' }, { role: 4 });
    assert.equal(calls, 4);
    unsubscribe();
    const names = ['createActor', 'deleteActor', 'updateActor', 'updateUser'];
    assert.equal(
      names.reduce((total, name) => total + hooks.count(name), 0),
      0
    );
  });

  it('ignores an update that leaves ownership alone, and a pack or token actor', () => {
    let calls = 0;
    subscribeSelectableActorsChange(() => {
      calls += 1;
    });
    hooks.fire('updateActor', { id: 'a1' }, { name: 'Brenna' });
    hooks.fire('createActor', { id: 'a1', pack: 'world.heroes' });
    hooks.fire('deleteActor', { id: 'a1', isToken: true });
    assert.equal(calls, 0);
  });
});

describe('subscribeGatheringStaminaChange', () => {
  let env;
  let hooks;
  beforeEach(() => {
    env = installFoundryBridgeEnv();
    hooks = env.hooks;
  });
  afterEach(() => env.restore());

  const staminaWrite = { flags: { fabricate: { gatheringState: { stamina: { sys: {} } } } } };

  it('fires on a stamina pool write and a world actor created or deleted, and unsubscribes', () => {
    let calls = 0;
    const unsubscribe = subscribeGatheringStaminaChange(() => {
      calls += 1;
    });
    hooks.fire('updateActor', { id: 'a1' }, staminaWrite);
    hooks.fire('createActor', { id: 'a2' });
    hooks.fire('deleteActor', { id: 'a1' });
    assert.equal(calls, 3);
    unsubscribe();
    const names = ['createActor', 'deleteActor', 'updateActor'];
    assert.equal(
      names.reduce((total, name) => total + hooks.count(name), 0),
      0
    );
  });

  it('ignores an update that leaves stamina alone, and a pack or token actor', () => {
    let calls = 0;
    subscribeGatheringStaminaChange(() => {
      calls += 1;
    });
    hooks.fire('updateActor', { id: 'a1' }, { system: { hp: 3 } });
    hooks.fire('updateActor', { id: 'a1' }, { flags: { fabricate: { gatheringState: {} } } });
    hooks.fire('updateActor', { id: 'a1', isToken: true }, staminaWrite);
    hooks.fire('createActor', { id: 'a1', pack: 'world.heroes' });
    assert.equal(calls, 0);
  });
});

describe('subscribeCraftingDataChange', () => {
  let env;
  let hooks;
  beforeEach(() => {
    env = installFoundryBridgeEnv();
    hooks = env.hooks;
    resetCraftingDataFallbackCount();
  });
  afterEach(() => env.restore());

  /** One well-formed scoped payload naming exactly the given domains. */
  const change = (...domains) => ({ source: 'recipes', scopes: [{ systemId: 'sys-a', domains }] });

  it('binds ONLY the unpublished scoped hook, not the two published ones', () => {
    // Zero-argument bindings on `fabricate.craftingSystemsChanged` / `fabricate.recipesChanged`
    // discard the payload, so no narrowing is possible however good a delta is emitted.
    const unsubscribe = subscribeCraftingDataChange(() => {});
    assert.equal(hooks.count(CRAFTING_DATA_CHANGED_HOOK), 1);
    assert.equal(hooks.count('fabricate.craftingSystemsChanged'), 0);
    assert.equal(hooks.count('fabricate.recipesChanged'), 0);
    unsubscribe();
    assert.equal(hooks.count(CRAFTING_DATA_CHANGED_HOOK), 0);
  });

  it('mirrors the producer-side DOMAIN NAMES exactly', () => {
    // The routing predicate holds the seven names as a literal for the same reason it holds the
    // hook name as one — no new import may enter this module.
    const seen = [];
    subscribeCraftingDataChange((payload) => seen.push(payload.scopes[0].domains[0]));
    for (const domain of INVALIDATION_DOMAIN_NAMES) {
      hooks.fire(CRAFTING_DATA_CHANGED_HOOK, change(domain));
    }
    assert.deepEqual(seen, [...INVALIDATION_DOMAIN_NAMES]);
    assert.equal(
      readCraftingDataFallbackCount(),
      0,
      'every shipped domain name must be one this module recognises; a name it does not know ' +
        'falls to the broad fallback and would move this counter'
    );
  });

  it('routes broadly when EVERY domain a change names is unrecognised', () => {
    // The one input class that would otherwise route NARROW when it must route broad: an unknown
    // name yields a non-empty set intersecting no subscriber's wanted set, so nothing refreshes and
    // the counter does not move — a stale read model wearing the appearance of correct narrowing.
    let calls = 0;
    subscribeCraftingDataChange(() => (calls += 1), { domains: ['labelling'] });

    hooks.fire(CRAFTING_DATA_CHANGED_HOOK, change('a-domain-from-a-newer-build'));

    assert.equal(calls, 1, 'an unrecognised classification is not a licence to skip the store');
    assert.equal(readCraftingDataFallbackCount(), 1, 'and it is counted as the fallback it is');
  });

  it('narrows on the RECOGNISED names when a change mixes known and unknown', () => {
    const seen = [];
    subscribeCraftingDataChange(() => seen.push('labelling-subscriber'), {
      domains: ['labelling'],
    });
    subscribeCraftingDataChange(() => seen.push('narrative-subscriber'), {
      domains: ['narrative'],
    });

    hooks.fire(CRAFTING_DATA_CHANGED_HOOK, change('labelling', 'a-domain-from-a-newer-build'));

    assert.deepEqual(seen, ['labelling-subscriber'], 'the known half still narrows');
    assert.equal(readCraftingDataFallbackCount(), 0);
  });

  it('mirrors the producer-side hook name exactly', () => {
    // The consumer holds the name as a LITERAL rather than importing it, because the mounted
    // harnesses declare this module and one new static import would make every one of them fail
    // until it declared the new transitive module. This is what stops the two drifting.
    assert.equal(CRAFTING_DATA_CHANGED_HOOK, PRODUCER_HOOK);
  });

  it('fires for every change when no domain set is given', () => {
    let calls = 0;
    subscribeCraftingDataChange(() => (calls += 1));

    hooks.fire(CRAFTING_DATA_CHANGED_HOOK, change('narrative'));
    hooks.fire(CRAFTING_DATA_CHANGED_HOOK, change('held-inventory'));

    assert.equal(calls, 2, 'an unscoped subscriber keeps the default behaviour');
    assert.equal(readCraftingDataFallbackCount(), 0, 'and it is not the broad FALLBACK');
  });

  it('delivers only the changes that name a domain the subscriber consumes', () => {
    const seen = [];
    subscribeCraftingDataChange((payload) => seen.push(payload.scopes[0].domains), {
      domains: ['labelling', 'component-definitions'],
    });

    hooks.fire(CRAFTING_DATA_CHANGED_HOOK, change('narrative'));
    hooks.fire(CRAFTING_DATA_CHANGED_HOOK, change('labelling'));
    hooks.fire(CRAFTING_DATA_CHANGED_HOOK, change('held-inventory', 'component-definitions'));

    assert.deepEqual(seen, [['labelling'], ['held-inventory', 'component-definitions']]);
    assert.equal(readCraftingDataFallbackCount(), 0);
  });

  it('hands the subscriber the payload rather than dropping it', () => {
    let received = null;
    subscribeCraftingDataChange((payload) => (received = payload), { domains: ['labelling'] });

    hooks.fire(CRAFTING_DATA_CHANGED_HOOK, change('labelling'));

    assert.equal(received?.source, 'recipes');
    assert.deepEqual(received?.scopes?.[0]?.systemId, 'sys-a');
  });

  it('routes broadly and COUNTS it when the change names no domain', () => {
    let calls = 0;
    subscribeCraftingDataChange(() => (calls += 1), { domains: ['labelling'] });

    hooks.fire(CRAFTING_DATA_CHANGED_HOOK, { source: 'recipes', scopes: [] });
    hooks.fire(CRAFTING_DATA_CHANGED_HOOK, undefined);
    hooks.fire(CRAFTING_DATA_CHANGED_HOOK, { source: 'recipes', scopes: 'not an array' });

    assert.equal(calls, 3, 'an unattributable change reaches every subscriber');
    assert.equal(
      readCraftingDataFallbackCount(),
      3,
      'and the counter is what lets a per-domain fixture assert its narrowing was ROUTING ' +
        'rather than a change it happened to miss'
    );
  });

  it('no-ops when Hooks is absent', () => {
    delete globalThis.Hooks;
    assert.doesNotThrow(() => subscribeCraftingDataChange(() => {})());
  });
});

describe('subscribeActorRunFlagChange', () => {
  let env;
  let hooks;
  beforeEach(() => {
    env = installFoundryBridgeEnv();
    hooks = env.hooks;
    // hasProperty resolves a POSIX-dotted path against a nested change diff.
    globalThis.foundry.utils.hasProperty = (object, path) =>
      String(path)
        .split('.')
        .every((seg) => {
          if (object == null || typeof object !== 'object' || !(seg in object)) return false;
          object = object[seg];
          return true;
        });
  });
  afterEach(() => env.restore());

  const craftingRunChange = {
    flags: { fabricate: { fabricate: { craftingRuns: { active: {} } } } },
  };

  it('registers and unsubscribes the updateActor hook', () => {
    const unsubscribe = subscribeActorRunFlagChange(() => {});
    assert.equal(hooks.count('updateActor'), 1);
    unsubscribe();
    assert.equal(hooks.count('updateActor'), 0);
  });

  it('fires for a relevant actor when the diff touches a run-container flag', () => {
    let calls = 0;
    subscribeActorRunFlagChange(() => (calls += 1), { isRelevantActor: (id) => id === 'actor-1' });
    hooks.fire('updateActor', { id: 'actor-1' }, craftingRunChange);
    assert.equal(calls, 1);
  });

  it('ignores irrelevant actors and non-run-flag diffs (e.g. an HP tick)', () => {
    let calls = 0;
    subscribeActorRunFlagChange(() => (calls += 1), { isRelevantActor: (id) => id === 'actor-1' });

    hooks.fire('updateActor', { id: 'actor-2' }, craftingRunChange); // wrong actor
    hooks.fire('updateActor', { id: 'actor-1' }, { system: { attributes: { hp: { value: 3 } } } });
    // The single-scope (wrong-depth) crafting path must not match.
    hooks.fire('updateActor', { id: 'actor-1' }, { flags: { fabricate: { craftingRuns: {} } } });

    assert.equal(calls, 0);
  });

  it('matches the single-scope gathering flag path', () => {
    let calls = 0;
    subscribeActorRunFlagChange(() => (calls += 1));
    hooks.fire(
      'updateActor',
      { id: 'a' },
      { flags: { fabricate: { gatheringRuns: { history: [] } } } }
    );
    assert.equal(calls, 1);
  });

  it('no-ops when Hooks is absent', () => {
    delete globalThis.Hooks;
    assert.doesNotThrow(() => subscribeActorRunFlagChange(() => {})());
  });

  // Update-operator spellings, and the mirror that must not drift. A V13 update
  // operator is part of the last path segment, so the 1.34.0 remap's forced replacement reaches
  // this diff as `flags.fabricate.fabricate.==craftingRuns`; V14 carries an operator value at the
  // plain path instead.

  /** The expanded diff Foundry hands `updateActor` for one flattened update key. */
  const diffFor = (updateKey, value) => {
    const segments = updateKey.split('.');
    const diff = {};
    let node = diff;
    for (const segment of segments.slice(0, -1)) {
      node[segment] = {};
      node = node[segment];
    }
    node[segments.at(-1)] = value;
    return diff;
  };

  const firesFor = (updateKey, value = { active: {}, history: [] }) => {
    let calls = 0;
    const unsubscribe = subscribeActorRunFlagChange(() => (calls += 1));
    hooks.fire('updateActor', { id: 'a' }, diffFor(updateKey, value));
    unsubscribe();
    return calls === 1;
  };

  it('THE DRIFT GUARD: its mirrored path list equals runFlagInvalidation own derivation', () => {
    // `foundryHooks.js` cannot import the matcher: it is declared by hand in the mounted
    // component manifests, and a manifest missing an entry hangs the suite (`# cancelled`) rather
    // than failing it.
    const derived = RUN_CONTAINER_FLAG_PATHS.flatMap(({ flagPath }) =>
      runContainerDiffPaths(flagPath)
    );
    assert.ok(
      derived.length >= 9,
      `the premise: the shared module derives paths (${derived.length})`
    );
    assert.deepEqual(
      [...RUN_FLAG_DIFF_PATHS].sort(),
      [...derived].sort(),
      'foundryHooks RUN_FLAG_DIFF_PATHS has drifted from runFlagInvalidation; mirror it'
    );
  });

  it('diffs the run containers, the Session Supply, discovered results and recipe lists, the run list unchanged', () => {
    const byText = (left, right) => left.localeCompare(right);
    const supply = 'flags.fabricate.fabricate.sessionSupply';
    assert.deepEqual(
      [...RUN_OR_SUPPLY_FLAG_DIFF_PATHS].sort(byText),
      [
        ...RUN_FLAG_DIFF_PATHS,
        supply,
        'flags.fabricate.fabricate.-=sessionSupply',
        'flags.fabricate.fabricate.==sessionSupply',
        'flags.fabricate.fabricate.discoveredResults',
        'flags.fabricate.fabricate.-=discoveredResults',
        'flags.fabricate.fabricate.==discoveredResults',
        'flags.fabricate.fabricate.recipeLists',
        'flags.fabricate.fabricate.-=recipeLists',
        'flags.fabricate.fabricate.==recipeLists',
        'ownership',
        '-=ownership',
        '==ownership',
      ].sort(byText)
    );
    assert.ok(!RUN_FLAG_DIFF_PATHS.includes(supply), 'the drift-guarded run list stays run-only');
  });

  it("fires for another client's discovery write: a new leaf, a recipe deletion and a V14 operator", () => {
    const leaf = { discoveredAt: 1 };
    assert.ok(firesFor('flags.fabricate.fabricate.discoveredResults.r1.c1', leaf), 'a record');
    assert.ok(firesFor('flags.fabricate.fabricate.discoveredResults.-=r1', null), 'V13 delete');
    assert.ok(
      firesFor('flags.fabricate.fabricate.discoveredResults.r1', new FakeForcedDeletion()),
      'V14 delete'
    );
    assert.ok(!firesFor('flags.fabricate.discoveredResults.r1.c1', leaf), 'not at the wrong depth');
  });

  it("fires for another client's favourites write: one array, a V13 delete and a V14 operator", () => {
    const list = ['r1', 'r2'];
    assert.ok(firesFor('flags.fabricate.fabricate.recipeLists.favourites', list), 'an array');
    assert.ok(firesFor('flags.fabricate.fabricate.recipeLists.collections', []), 'collections');
    assert.ok(firesFor('flags.fabricate.fabricate.-=recipeLists', null), 'V13 delete');
    assert.ok(
      firesFor('flags.fabricate.fabricate.recipeLists', new FakeForcedDeletion()),
      'V14 delete'
    );
    assert.ok(!firesFor('flags.fabricate.recipeLists.favourites', list), 'not at the wrong depth');
  });

  it('fires when an actor ownership changes, at the top level of the diff', () => {
    assert.ok(firesFor('ownership.user1', 3), 'a grant');
    assert.ok(firesFor('-=ownership', null), 'a reset');
  });

  it('fires for a supply-only write: a grant, a V13 key deletion and a V14 operator', () => {
    const entry = { available: 2, accruedThrough: null };
    assert.ok(firesFor('flags.fabricate.fabricate.sessionSupply.forge', entry), 'a grant');
    assert.ok(firesFor('flags.fabricate.fabricate.sessionSupply.-=forge', null), 'V13 delete');
    assert.ok(
      firesFor('flags.fabricate.fabricate.sessionSupply.forge', new FakeForcedDeletion()),
      'V14 delete'
    );
    assert.ok(!firesFor('flags.fabricate.sessionSupply.forge', entry), 'not at the wrong depth');
  });

  for (const operator of ['==', '-=']) {
    it(`fires for a \`${operator}\`-keyed write at BOTH flag depths`, () => {
      // Both depths, because the asymmetry is the trap the shared module's header names:
      // crafting and salvage are doubly nested, gathering is single-scope.
      assert.ok(firesFor(`flags.fabricate.fabricate.${operator}craftingRuns`), 'crafting');
      assert.ok(firesFor(`flags.fabricate.fabricate.${operator}salvageRuns`), 'salvage');
      assert.ok(firesFor(`flags.fabricate.${operator}gatheringRuns`), 'gathering');
    });
  }

  for (const [label, operator] of [
    ['ForcedReplacement', () => FakeForcedReplacement.create({ active: {}, history: [] })],
    ['ForcedDeletion', () => new FakeForcedDeletion()],
  ]) {
    it(`fires for a V14 ${label} value at the plain path, at both flag depths`, () => {
      assert.ok(firesFor('flags.fabricate.fabricate.craftingRuns', operator()), 'crafting');
      assert.ok(firesFor('flags.fabricate.fabricate.salvageRuns', operator()), 'salvage');
      assert.ok(firesFor('flags.fabricate.gatheringRuns', operator()), 'gathering');
      assert.ok(!firesFor('flags.fabricate.craftingRuns', operator()), 'not at the wrong depth');
    });
  }

  it('is NOT widened: an operator on an unrelated flag still does not fire', () => {
    // The risk in teaching a matcher a new spelling is that it starts matching everything.
    for (const updateKey of [
      'flags.fabricate.fabricate.==learnedRecipes',
      'flags.fabricate.fabricate.-=alchemyDeadEnds',
      'flags.other-module.==craftingRuns',
      'flags.fabricate.==craftingRuns',
    ]) {
      assert.ok(!firesFor(updateKey), `${updateKey} touches no run container`);
    }
  });

  it('refreshes NOTHING when Foundry own hasProperty is unavailable, deliberately', () => {
    // A pinned choice: the shared matcher falls back to its own POSIX-dotted probe when handed a
    // non-function, so delegating without the `typeof` guard would switch this bridge from "refresh
    // nothing without the engine's probe" to "refresh on a guessed diff shape".
    delete globalThis.foundry;
    assert.ok(!firesFor('flags.fabricate.fabricate.craftingRuns'), 'not even the plain spelling');
    assert.ok(!firesFor('flags.fabricate.fabricate.==craftingRuns'));
  });
});

describe('subscribeSelectedActorRunFlagChanges', () => {
  let env;
  let hooks;
  beforeEach(() => {
    env = installFoundryBridgeEnv();
    hooks = env.hooks;
    globalThis.foundry.utils.hasProperty = (object, path) =>
      String(path)
        .split('.')
        .reduce((node, key) => node?.[key], object) !== undefined;
  });
  afterEach(() => env.restore());

  const runFlag = { flags: { fabricate: { fabricate: { craftingRuns: { active: {} } } } } };

  it('fires each handler only for its own selected actor, read when the hook fires', () => {
    const fired = [];
    let selectedA = 'actor-A';
    let selectedB = 'actor-B';
    const cleanup = subscribeSelectedActorRunFlagChanges([
      [
        () => {
          fired.push('A');
        },
        () => selectedA,
      ],
      [
        () => {
          fired.push('B');
        },
        () => selectedB,
      ],
    ]);
    assert.equal(hooks.count('updateActor'), 2);

    hooks.fire('updateActor', { id: 'actor-A' }, runFlag);
    assert.deepEqual(fired, ['A']);
    fired.length = 0;
    hooks.fire('updateActor', { id: 'actor-B' }, runFlag);
    assert.deepEqual(fired, ['B']);

    fired.length = 0;
    selectedA = 'actor-B';
    selectedB = 'actor-C';
    hooks.fire('updateActor', { id: 'actor-B' }, runFlag);
    assert.deepEqual(fired, ['A'], 'the selection is re-read at fire time');

    fired.length = 0;
    selectedA = '';
    selectedB = null;
    hooks.fire('updateActor', { id: '' }, runFlag);
    hooks.fire('updateActor', { id: 'null' }, runFlag);
    assert.deepEqual(fired, [], 'an empty selection fires nothing');

    cleanup();
    assert.equal(hooks.count('updateActor'), 0, 'one cleanup removes both listeners');
  });
});
