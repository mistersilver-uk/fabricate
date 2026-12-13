/**
 * The delete cascades in `manager/deleteCascades.js`: each writer's GM gate and refusals,
 * the notification each sends through `globalThis.ui`, and the manager members it reaches
 * through `io`. A later call, or one replaced mid-call, must see replaced members, so every bag
 * entry reads its member at call time and the bag is never cached.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.foundry = { utils: { randomID: () => 'cascade-rid' } };
globalThis.game = { user: { isGM: false }, system: { id: 'dnd5e' }, actors: [], fabricate: null };

const { CraftingSystemManager } = await import('../../src/systems/CraftingSystemManager.js');
const { CASCADE_NOTICE_CODES } = await import('../../src/systems/manager/cascadeNotices.js');
const { gmRefusalMessages } = await import('../helpers/gmGateRefusals.js');
const { createComponentScopeStore } = await import('../../src/systems/worldScopeStores.js');

/** Install a fresh `globalThis.ui` whose notifications are recorded as `level: text`. */
function recordNotifications() {
  const notes = [];
  globalThis.ui = {
    notifications: {
      info: (text) => void notes.push(`info: ${text}`),
      warn: (text) => void notes.push(`warn: ${text}`),
    },
  };
  return notes;
}

/** A recorded toast as its level, the numbers it states, and which of `names` it carries. */
function toastFacts(note, names = []) {
  const [level, text] = note.split(/: (.*)/s);
  return { level, numbers: text.match(/\d+/g) ?? [], names: names.filter((n) => text.includes(n)) };
}

function recipeFake(calls, recipes) {
  return {
    getRecipes: (filter = {}) =>
      recipes.filter((r) => !filter.craftingSystemId || r.craftingSystemId === filter.craftingSystemId),
    getRecipe: (id) => recipes.find((r) => r.id === id) ?? null,
    deleteRecipe: async (id) => void calls.push(`deleteRecipe:${id}`),
    deleteRecipes: async (ids) => {
      calls.push(`deleteRecipes:${ids.join(',')}`);
      return { deleted: ids.length, recipeIds: ids };
    },
    updateRecipe: async (id) => void calls.push(`updateRecipe:${id}`),
    save: async () => void calls.push('recipes.save'),
    notifyRecipesChanged: () => void calls.push('notifyRecipesChanged'),
    cleanupOrphanedRecipeFlags: async () => void calls.push('cleanupOrphanedRecipeFlags'),
    disableSignatureConflicts: async () => [{ name: 'Alpha' }, { name: 'Beta' }],
  };
}

const CASCADE_RECIPES = [
  { id: 'r1', name: 'Alpha', craftingSystemId: 'sysB', results: [{ componentId: 'c1' }] },
];

/** `system` overrides the fixture's own fields, and `recipes` replaces its one recipe. */
function cascadeManager(
  calls = [],
  { resolutionMode = 'standard', recipes = CASCADE_RECIPES, system = {} } = {}
) {
  const manager = new CraftingSystemManager(recipeFake(calls, recipes));
  manager.save = async () => void calls.push('save');
  manager._notifySystemsChanged = () => void calls.push('_notifySystemsChanged');
  manager._cleanupSalvageRunsForComponent = async (id) => void calls.push(`salvage:${id}`);
  manager.systems.set(
    'sysB',
    manager._normalizeSystem({
      id: 'sysB',
      name: 'Sys B',
      resolutionMode,
      essenceDefinitions: [{ id: 'fire', name: 'Fire' }],
      items: [
        { id: 'c1', name: 'Ore', category: 'general', tags: [] },
        { id: 'c2', name: 'Ash', category: 'general', tags: [] },
      ],
      recipeItemDefinitions: [{ id: 'book-1', name: 'Book', recipeIds: ['r1'] }],
      ...system,
    })
  );
  return manager;
}

/**
 * `Ore` carries `fire` and `earth`, and the one recipe needs only `fire`, so either essence delete
 * rewrites and disables it. The override seam records the definitions it saw, then replaces two
 * members the rest of the call must still reach.
 */
function essenceDeleteManager(calls) {
  const needsFire = {
    ingredientGroups: [{ options: [{ match: { type: 'essence', essenceId: 'fire' }, quantity: 1 }] }],
  };
  const kiln = {
    id: 'r2',
    craftingSystemId: 'sysB',
    toJSON: () => ({ id: 'r2', enabled: true, ingredientSets: [needsFire], resultGroups: [{}] }),
  };
  const manager = cascadeManager(calls, {
    recipes: [kiln],
    system: {
      essenceDefinitions: [
        { id: 'fire', name: 'Fire' },
        { id: 'earth', name: 'Earth' },
      ],
      items: [{ id: 'c1', name: 'Ore', category: 'general', tags: [], essences: { fire: 2, earth: 1 } }],
    },
  });
  const readComponents = manager.getComponentsForSystem.bind(manager);
  manager.getComponentsForSystem = (systemId) => {
    calls.push('getComponentsForSystem');
    return readComponents(systemId);
  };
  const strip = manager._stripEssenceFromSets.bind(manager);
  const overrideInheritedEssences = async (systemId, componentIds) => {
    const defined = manager.getSystem(systemId).essenceDefinitions.map((def) => def.id);
    calls.push(`override:${componentIds} while defined:${defined}`);
    manager._stripEssenceFromSets = (sets, essenceId) => {
      calls.push(`_stripEssenceFromSets:${essenceId}`);
      return strip(sets, essenceId);
    };
    stubMembers(manager, calls, ['_reconcileAlchemySignaturesAfterDeletion']);
    return componentIds;
  };
  return { manager, overrideInheritedEssences };
}

/** Replace each named member with a recorder that answers `result` without running it. */
function stubMembers(manager, calls, names, result = undefined) {
  for (const name of names) {
    manager[name] = async (...args) => {
      calls.push(name);
      return typeof result === 'function' ? result(...args) : result;
    };
  }
}

/** A plain `Error`, which carries no stable code yet, whose message names `id`. */
const refusal = (id) => (error) => error.constructor === Error && error.message.includes(id);

test('non-GM: each delete rejects at the GM gate naming its own action', async () => {
  globalThis.game.user.isGM = false;
  const calls = [];
  const manager = cascadeManager(calls);
  // `delete component` is a substring of `delete components`, so the gate's own argument is read.
  const actions = [];
  const gate = manager._assertGM.bind(manager);
  manager._assertGM = (action) => {
    actions.push(action);
    gate(action);
  };

  const messages = await gmRefusalMessages([
    () => manager.deleteSystem('sysB'),
    () => manager.deleteItem('sysB', 'c1'),
    () => manager.deleteComponents('sysB', ['c1']),
    () => manager.deleteEssence('sysB', 'fire'),
    () => manager.deleteEssences('sysB', ['fire']),
  ]);
  assert.ok(
    messages.every((message, index) => message.endsWith(actions[index])),
    'each refusal names the action its gate was given'
  );
  assert.ok(new Set(actions).size === 5 && actions[2].startsWith(actions[1]) && actions[4].startsWith(actions[3]), 'and no two writers hand the gate the same action');
  assert.deepEqual(calls, [], 'a refused delete writes nothing');
  assert.ok(manager.getSystem('sysB'), 'and the system survives');
});

test('GM: each unknown-system refusal names the system id', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const manager = cascadeManager(calls);

  await assert.rejects(manager.deleteSystem('nope'), refusal('nope'));
  await assert.rejects(manager.deleteItem('nope', 'c1'), refusal('nope'));
  await assert.rejects(manager.deleteComponents('nope', ['c1']), refusal('nope'));
  await assert.rejects(manager.deleteEssence('nope', 'fire'), refusal('nope'));
  await assert.rejects(manager.deleteEssences('nope', ['fire']), refusal('nope'));
  assert.deepEqual(calls, [], 'a refused delete writes nothing');
});

test('deleteSystem deletes, saves, cleans up, then notifies, reaching members replaced mid-call', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const manager = cascadeManager(calls);
  stubMembers(manager, calls, ['_cleanupSystemScopedState']);
  // Replaced after the bag is built, so only an entry that reads its member when called sees them.
  const deleteRecipe = manager.recipeManager.deleteRecipe;
  manager.recipeManager.deleteRecipe = async (id) => {
    stubMembers(manager, calls, ['_cleanupSystemScopedState'], () => calls.push('replaced'));
    manager.systems = new Map(manager.systems);
    return deleteRecipe(id);
  };
  const notes = recordNotifications();
  const { name } = manager.getSystem('sysB');

  await manager.deleteSystem('sysB');
  assert.deepEqual(calls, [
    'deleteRecipe:r1',
    'save',
    '_cleanupSystemScopedState',
    'replaced',
    '_notifySystemsChanged',
  ]);
  assert.equal(manager.systems.has('sysB'), false, 'the reassigned map lost the system');
  assert.deepEqual(
    notes.map((note) => toastFacts(note, [name])),
    [{ level: 'info', numbers: ['5'], names: [name] }],
    'one info toast naming the system and its five related entities'
  );
});

test('deleteSystem warns with the undeleted count when a recipe delete fails', async () => {
  globalThis.game.user.isGM = true;
  const manager = cascadeManager();
  manager._cleanupSystemScopedState = async () => {};
  manager.recipeManager.deleteRecipe = async () => {
    throw new Error('refused');
  };
  const notes = recordNotifications();
  const { name } = manager.getSystem('sysB');
  const logged = [];
  const consoleError = console.error;
  console.error = (...args) => void logged.push(args);
  try {
    await manager.deleteSystem('sysB');
  } finally {
    console.error = consoleError;
  }

  assert.equal(logged.length, 1);
  assert.equal(logged[0][1], 'r1', 'the console names the recipe left behind');
  assert.deepEqual(
    notes.map((note) => toastFacts(note, [name])),
    [{ level: 'warn', numbers: ['5', '1'], names: [name] }],
    'a warning, not the info toast, adding the one undeleted recipe'
  );
});

test('_cleanupSystemScopedState reaches the six service getters and the preference cleanup', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const manager = cascadeManager(calls);
  const getters = [
    '_getGatheringEnvironmentStore',
    '_getGatheringRunManager',
    '_getSalvageRunManager',
    '_getCraftingRunManager',
    '_getGatheringRichStateService',
    '_getRecipeVisibilityService',
  ];
  for (const name of getters) {
    manager[name] = () => {
      calls.push(name);
      return null;
    };
  }
  stubMembers(manager, calls, ['_cleanupCraftingPreferences']);

  await manager._cleanupSystemScopedState('sysB', { removedRecipeIds: ['r1'] });
  assert.deepEqual(calls, [...getters, '_cleanupCraftingPreferences']);
});

test('deleteItem reaches the component-set body and reconcile through the manager, and notifies', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const manager = cascadeManager(calls);
  stubMembers(manager, calls, ['_stripComponentsFromRecipes'], () => ({
    recipesUpdated: 1,
    recipesDisabled: 0,
  }));
  stubMembers(manager, calls, ['_reconcileAlchemySignaturesAfterDeletion']);
  const deleteComponentSet = manager._deleteComponentSet.bind(manager);
  manager._deleteComponentSet = (...args) => {
    calls.push('_deleteComponentSet');
    return deleteComponentSet(...args);
  };
  const notes = recordNotifications();
  const { name } = manager.getSystem('sysB').components.find((c) => c.id === 'c1');

  assert.equal(await manager.deleteItem('sysB', 'c1'), true);
  assert.deepEqual(calls, [
    '_deleteComponentSet',
    '_stripComponentsFromRecipes',
    'salvage:c1',
    'save',
    '_reconcileAlchemySignaturesAfterDeletion',
  ]);
  assert.deepEqual(notes.map((note) => toastFacts(note, [name])), [
    { level: 'info', numbers: ['1'], names: [name] },
  ]);
});

test('deleteComponents announces the set exactly and reaches a reconcile replaced mid-call', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const manager = cascadeManager(calls);
  const deleteComponentSet = manager._deleteComponentSet.bind(manager);
  manager._deleteComponentSet = (...args) => {
    stubMembers(manager, calls, ['_reconcileAlchemySignaturesAfterDeletion']);
    return deleteComponentSet(...args);
  };
  const notes = recordNotifications();

  assert.deepEqual(await manager.deleteComponents('sysB', ['c1', 'c2']), {
    deleted: 2,
    componentIds: ['c1', 'c2'],
    recipesUpdated: 1,
    recipesDisabled: 1,
    membershipsParted: 0,
  });
  assert.deepEqual(calls, [
    'updateRecipe:r1',
    'recipes.save',
    'notifyRecipesChanged',
    'salvage:c1',
    'salvage:c2',
    'save',
    '_notifySystemsChanged',
    '_reconcileAlchemySignaturesAfterDeletion',
  ]);
  assert.deepEqual(
    notes.map((note) => toastFacts(note)),
    [{ level: 'info', numbers: ['2', '1'], names: [] }],
    'two components removed, one recipe updated'
  );
});

test('an alchemy reconcile names the disabled recipes through the ui of each call', async () => {
  globalThis.game.user.isGM = true;
  const manager = cascadeManager([], { resolutionMode: 'alchemy' });
  for (let call = 0; call < 2; call += 1) {
    const notes = recordNotifications();
    const record = await manager._reconcileAlchemySignaturesAfterDeletion(manager.getSystem('sysB'));
    assert.deepEqual(
      notes.map((note) => toastFacts(note, record.names)),
      [{ level: 'info', numbers: ['2'], names: ['Alpha', 'Beta'] }],
      `call ${call + 1} notifies through the ui installed for it`
    );
    assert.deepEqual(record, {
      code: CASCADE_NOTICE_CODES.SIGNATURE_CONFLICTS_DISABLED,
      count: 2,
      names: ['Alpha', 'Beta'],
    });
  }
});

test('a reconcile that disables nothing reports no notice', async () => {
  globalThis.game.user.isGM = true;
  const notes = recordNotifications();
  const standard = cascadeManager();
  const alchemy = cascadeManager([], { resolutionMode: 'alchemy' });
  alchemy.recipeManager.disableSignatureConflicts = async () => [];

  for (const manager of [standard, alchemy]) {
    const record = await manager._reconcileAlchemySignaturesAfterDeletion(manager.getSystem('sysB'));
    assert.equal(record, null);
  }
  assert.deepEqual(notes, [], 'and tells the GM nothing');
});

test('_deleteRecipeSet prunes membership and persists through the manager at call time', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const manager = cascadeManager(calls);
  const normalize = manager._normalizeMembershipRecipeIds.bind(manager);
  manager._normalizeMembershipRecipeIds = (recipeIds) => {
    calls.push('_normalizeMembershipRecipeIds');
    return normalize(recipeIds);
  };

  const result = await manager.deleteRecipes('sysB', ['r1']);
  assert.equal(result.recipeItemsRewritten, 1);
  assert.deepEqual(manager.getSystem('sysB').recipeItemDefinitions[0].recipeIds, []);
  assert.deepEqual(calls, [
    'deleteRecipes:r1',
    '_normalizeMembershipRecipeIds',
    'save',
    'cleanupOrphanedRecipeFlags',
    '_notifySystemsChanged',
    'notifyRecipesChanged',
  ]);
});

test('deleteEssence overrides before it strips, then rewrites, saves once and reconciles once', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const { manager, overrideInheritedEssences } = essenceDeleteManager(calls);
  const notes = recordNotifications();
  const { name } = manager.getSystem('sysB').essenceDefinitions.find((def) => def.id === 'fire');

  assert.equal(await manager.deleteEssence('sysB', 'fire', { overrideInheritedEssences }), true);
  assert.deepEqual(calls, [
    'getComponentsForSystem',
    'override:c1 while defined:fire,earth',
    '_stripEssenceFromSets:fire',
    'updateRecipe:r2',
    'save',
    '_notifySystemsChanged',
    '_reconcileAlchemySignaturesAfterDeletion',
  ]);
  assert.deepEqual(manager.getSystem('sysB').components[0].essences, { earth: 1 });
  assert.deepEqual(notes.map((note) => toastFacts(note, [name])), [
    { level: 'info', numbers: ['1'], names: [name] },
  ]);
});

test('deleteEssences overrides the set in one cohort, then writes recipes and the system once', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const { manager, overrideInheritedEssences } = essenceDeleteManager(calls);
  const notes = recordNotifications();

  const result = await manager.deleteEssences('sysB', ['fire', 'earth'], {
    overrideInheritedEssences,
  });
  assert.deepEqual(result, {
    deleted: 2,
    essenceIds: ['fire', 'earth'],
    recipesUpdated: 1,
    recipesDisabled: 1,
  });
  assert.deepEqual(calls, [
    'getComponentsForSystem',
    'override:c1 while defined:fire,earth',
    '_stripEssenceFromSets:fire',
    '_stripEssenceFromSets:earth',
    'updateRecipe:r2',
    'recipes.save',
    'save',
    '_notifySystemsChanged',
    '_reconcileAlchemySignaturesAfterDeletion',
  ]);
  assert.deepEqual(manager.getSystem('sysB').components[0].essences, {});
  // The toast is hardcoded English (no key yet); the result above pins its counts.
  assert.deepEqual(
    notes.map((note) => note.split(': ', 1)[0]),
    ['info']
  );
});

/** A real component scope store over a settings double holding `records`, recording writes. */
function componentScope(calls, records, { refuse = false } = {}) {
  const state = {
    refusal: new Error('scope write refused'),
    setting: {
      entities: [],
      defaults: {},
      membership: Object.fromEntries(records.map((r) => [`${r.entityId}|${r.systemId}`, r])),
    },
  };
  state.store = createComponentScopeStore({
    getSetting: () => structuredClone(state.setting),
    setSetting: async (_key, value) => {
      calls.push('scope.save');
      if (refuse) throw state.refusal;
      state.setting = structuredClone(value);
    },
  });
  return state;
}

const member = (entityId, systemId) => ({ entityId, systemId, inherit: {} });

/** `cascadeManager` with the scope store and a persisted snapshot that follows the live map. */
function pruningManager(calls, scope, { snapshot } = {}) {
  const manager = cascadeManager(calls);
  manager._componentScopeStore = () => scope.store;
  manager._repository = {
    readReplicatedSnapshot: snapshot ?? (() => [structuredClone(manager.getSystem('sysB'))]),
  };
  stubMembers(manager, calls, ['_reconcileAlchemySignaturesAfterDeletion']);
  return manager;
}

const memberships = (scope) =>
  scope.store.listMemberships().map((r) => `${r.entityId}|${r.systemId}`);

test('deleteComponents prunes the removed ids memberships in this system after the write lands', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const scope = componentScope(calls, [
    member('c1', 'sysB'),
    member('c1', 'sysA'),
    member('c2', 'sysB'),
  ]);
  const manager = pruningManager(calls, scope);
  recordNotifications();

  const outcome = await manager.deleteComponents('sysB', ['c1']);

  assert.equal(outcome.membershipsParted, 1);
  assert.deepEqual(memberships(scope), ['c1|sysA', 'c2|sysB'], 'another system keeps (c1, sysA)');
  assert.ok(
    calls.indexOf('save') < calls.indexOf('scope.save'),
    `the membership write follows the crafting-system write: ${calls}`
  );
});

test('deleteComponents keeps a membership the persisted setting still holds a row for', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const scope = componentScope(calls, [member('c1', 'sysB')]);
  // A write left only in memory: the setting still carries `c1`.
  const persisted = [{ id: 'sysB', components: [{ id: 'c1' }] }];
  const manager = pruningManager(calls, scope, { snapshot: () => persisted });
  recordNotifications();

  const outcome = await manager.deleteComponents('sysB', ['c1']);

  assert.equal(outcome.membershipsParted, 0);
  assert.deepEqual(memberships(scope), ['c1|sysB']);
  assert.equal(calls.includes('scope.save'), false);
});

test('deleteComponents prunes nothing when the persisted setting cannot be read', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const scope = componentScope(calls, [member('c1', 'sysB')]);
  const manager = pruningManager(calls, scope, {
    snapshot: () => {
      throw new Error('unreadable');
    },
  });
  recordNotifications();

  assert.equal((await manager.deleteComponents('sysB', ['c1'])).membershipsParted, 0);
  assert.deepEqual(memberships(scope), ['c1|sysB']);
});

test('a membership written during the crafting-system write survives the prune', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const scope = componentScope(calls, [member('c1', 'sysB')]);
  const manager = pruningManager(calls, scope);
  manager.save = async () => {
    calls.push('save');
    const payload = scope.store.get();
    payload.membership['x|sysB'] = member('x', 'sysB');
    await scope.store.save(payload);
  };
  recordNotifications();

  await manager.deleteComponents('sysB', ['c1']);

  assert.deepEqual(memberships(scope), ['x|sysB'], 'the prune is planned after the await');
});

test('a refused membership write is logged, reloads the store and leaves the row delete landed', async () => {
  globalThis.game.user.isGM = true;
  const calls = [];
  const scope = componentScope(calls, [member('c1', 'sysB')], { refuse: true });
  const manager = pruningManager(calls, scope);
  recordNotifications();
  const logged = [];
  const consoleError = console.error;
  console.error = (...args) => {
    logged.push(args);
  };
  let outcome;
  try {
    outcome = await manager.deleteComponents('sysB', ['c1']);
  } finally {
    console.error = consoleError;
  }

  assert.equal(outcome.deleted, 1, 'the row delete landed');
  assert.equal(outcome.membershipsParted, 0);
  assert.equal(outcome.recipesUpdated, 1, 'and so did the recipe repair');
  assert.equal(logged.length, 1);
  assert.deepEqual(logged[0].slice(1), ['sysB', scope.refusal], 'logs the system and the refusal');
  assert.deepEqual(memberships(scope), ['c1|sysB'], 'the client corpus matches the setting');
  assert.deepEqual(Object.keys(scope.setting.membership), ['c1|sysB']);
  assert.equal(
    manager.getSystem('sysB').components.some((c) => c.id === 'c1'),
    false
  );
});
