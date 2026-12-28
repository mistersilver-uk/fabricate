import test from 'node:test';
import assert from 'node:assert/strict';
import { get } from 'svelte/store';
import { makeWorldScopeStoreFake } from './helpers/worldScopeStoreFixture.js';

globalThis.foundry = {
  utils: {
    randomID: () => `id-${Math.random().toString(36).slice(2)}`
  }
};

globalThis.game = {
  user: { isGM: true },
  settings: {
    register: () => {},
    get: () => undefined,
    set: async () => undefined
  }
};

const {
  FABRICATE_SETTINGS_NAMESPACE,
  SETTING_KEYS,
  registerFabricateSettings
} = await import('../src/config/settings.js');
const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
const { createAdminStore } = await import('../src/ui/svelte/stores/adminStore.js');
const { createServices, makeRecipe, makeSystem } = await import('./helpers/adminStoreServices.js');
const { gatheringTaskReadiness } = await import(
  '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js'
);

const { GATHERING_SYSTEM_MODE_VERSION } = await import('../src/systems/gatheringResolutionMode.js');

/** A store over `system` as `sys1` in an upgraded world, and a validation of a task whose system
 * stores the task's own mode, a no-roll one as Simple, as the election would. */
async function modeStore(system) {
  const settings = {
    lastManagedCraftingSystem: 'sys1',
    migrationVersion: GATHERING_SYSTEM_MODE_VERSION,
    gatheringConfig: { systems: { sys1: {} } }
  };
  const store = createAdminStore(createServices(system, [], [], { settings }));
  await store.selectSystem('sys1');
  const validate = task => {
    const mode = task.resolutionMode === 'straight' ? 'simple' : task.resolutionMode;
    settings.gatheringConfig.systems.sys1.resolutionMode = mode;
    return store.validateGatheringLibraryTask(task);
  };
  return { store, validate };
}

function makeManager() {
  return new CraftingSystemManager({ getRecipes: () => [] });
}

test('registerFabricateSettings registers gathering settings with canonical scopes and defaults', () => {
  const registrations = [];
  globalThis.game.settings.register = (namespace, key, definition) => {
    registrations.push({ namespace, key, definition });
  };

  registerFabricateSettings();

  const gatheringEnvironments = registrations.find(entry => entry.key === SETTING_KEYS.GATHERING_ENVIRONMENTS);
  assert.ok(gatheringEnvironments, 'gatheringEnvironments should be registered');
  assert.equal(gatheringEnvironments.namespace, FABRICATE_SETTINGS_NAMESPACE);
  assert.equal(gatheringEnvironments.definition.scope, 'world');
  assert.equal(gatheringEnvironments.definition.type, Array);
  assert.deepEqual(gatheringEnvironments.definition.default, []);

  const lastGatheringActor = registrations.find(entry => entry.key === SETTING_KEYS.LAST_GATHERING_ACTOR);
  assert.ok(lastGatheringActor, 'lastGatheringActor should be registered');
  assert.equal(lastGatheringActor.namespace, FABRICATE_SETTINGS_NAMESPACE);
  assert.equal(lastGatheringActor.definition.scope, 'client');
  assert.equal(lastGatheringActor.definition.type, String);
  assert.equal(lastGatheringActor.definition.default, '');
});

test('features.gathering defaults to false when omitted', () => {
  const manager = makeManager();
  const normalized = manager._normalizeFeatures({});

  assert.equal(normalized.gathering, false);
});

test('features.gathering is enabled only for the literal boolean true', () => {
  const manager = makeManager();

  assert.equal(manager._normalizeFeatures({ features: { gathering: true } }).gathering, true);
  assert.equal(manager._normalizeFeatures({ features: { gathering: 1 } }).gathering, false);
  assert.equal(manager._normalizeFeatures({ features: { gathering: 'true' } }).gathering, false);
});

test('features.gathering safely normalizes absent or legacy feature objects', () => {
  const manager = makeManager();

  assert.equal(manager._normalizeFeatures({ features: null, enableTags: true }).gathering, false);
  assert.equal(manager._normalizeSystem({ name: 'Legacy System', enableCategories: true }).features.gathering, false);
});

test('recipe categories and item tags normalize on despite legacy disabled flags', () => {
  const manager = makeManager();
  const normalized = manager._normalizeSystem({
    name: 'Legacy Disabled System',
    enableCategories: false,
    enableTags: false,
    features: {
      recipeCategories: false,
      categories: false,
      itemTags: false
    }
  });

  assert.equal(normalized.features.recipeCategories, true);
  assert.equal(normalized.features.categories, true);
  assert.equal(normalized.features.itemTags, true);
  assert.equal(normalized.enableCategories, true);
  assert.equal(normalized.enableTags, true);
});

test('updateSystem ignores recipe category and item tag disable attempts', async () => {
  const manager = makeManager();
  const system = await manager.createSystem({
    id: 'sys-tags',
    name: 'Tags',
    features: {
      recipeCategories: false,
      itemTags: false
    }
  });

  assert.equal(system.features.recipeCategories, true);
  assert.equal(system.features.itemTags, true);

  const updated = await manager.updateSystem('sys-tags', {
    enableCategories: false,
    enableTags: false,
    features: {
      recipeCategories: false,
      categories: false,
      itemTags: false
    }
  });

  assert.equal(updated.features.recipeCategories, true);
  assert.equal(updated.features.categories, true);
  assert.equal(updated.features.itemTags, true);
  assert.equal(updated.enableCategories, true);
  assert.equal(updated.enableTags, true);
});

test('admin gathering task load and save preserve task mode and canonical result groups', async () => {
  let gatheringConfig = {
    systems: {
      sys1: {
        economy: { resolutionMode: 'd100' },
        tasks: [
          {
            id: 'task-routed',
            name: 'Route Herbs',
            resolutionMode: 'routed',
            dropRows: [],
            resultGroups: [
              {
                id: 'group-rich',
                name: 'Rich',
                results: [
                  {
                    id: 'result-herb',
                    systemItemId: 'herb',
                    quantity: 3,
                    propertyMacroUuid: 'Macro.properties'
                  }
                ]
              }
            ]
          }
        ]
      }
    }
  };
  const services = createServices(makeSystem({ features: { gathering: true } }), [], [], {
    getSetting: key => (key === 'gatheringConfig' ? gatheringConfig : ''),
    setSetting: async (key, value) => {
      if (key === 'gatheringConfig') gatheringConfig = structuredClone(value);
    }
  });
  const store = createAdminStore(services);

  await store.selectSystem('sys1');
  let task = get(store.viewState).gatheringConfig.systems.sys1.tasks[0];
  assert.equal(task.resolutionMode, 'routed');
  assert.deepEqual(task.resultGroups[0].results[0], {
    id: 'result-herb',
    componentId: 'herb',
    systemItemId: 'herb',
    itemUuid: null,
    quantity: 3,
    propertyMacroUuid: 'Macro.properties'
  });

  assert.equal(
    await store.updateGatheringLibraryTask('sys1', 'task-routed', { name: 'Saved' }),
    true
  );
  task = gatheringConfig.systems.sys1.tasks[0];
  assert.equal(task.resolutionMode, 'routed');
  assert.equal(task.resultGroups[0].results[0].componentId, 'herb');
  assert.equal(task.resultGroups[0].results[0].propertyMacroUuid, 'Macro.properties');
});

test('admin gathering task save refuses a Simple choice holding an all-of alternative by the one rule', async () => {
  const { gatheringResultShapeErrors, gatheringSetShape } = await import('../src/systems/gatheringResultGroups.js');
  const ore = { id: 'ore', componentId: 'ore', quantity: 1 };
  let gatheringConfig = {
    systems: {
      sys1: {
        resolutionMode: 'simple',
        tasks: [{ id: 't', name: 'Mine', resolutionMode: 'straight', dropRows: [], resultGroups: [] }]
      }
    }
  };
  const errors = [];
  const services = createServices(makeSystem({ features: { gathering: true } }), [], [], {
    getSetting: key => (key === 'gatheringConfig' ? gatheringConfig : GATHERING_SYSTEM_MODE_VERSION),
    setSetting: async (key, value) => {
      if (key === 'gatheringConfig') gatheringConfig = structuredClone(value);
    },
    notify: { info: () => {}, warn: () => {}, error: message => {
        errors.push(String(message));
      } }
  });
  const store = createAdminStore(services);
  await store.selectSystem('sys1');
  const choice = {
    id: 'cg',
    chooser: 'playerChooses',
    alternatives: [ore, { id: 'both', allOf: [ore, { ...ore, id: 'gem', componentId: 'gem' }] }]
  };
  const [rule] = gatheringResultShapeErrors(choice, gatheringSetShape('simple'));

  const saved = await store.updateGatheringLibraryTask('sys1', 't', {
    resultGroups: [{ id: 'g', name: 'Haul', results: [choice] }]
  });

  assert.equal(saved, false);
  assert.equal(gatheringConfig.systems.sys1.tasks[0].resultGroups.length, 0, 'nothing is written');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].includes(rule), true, 'the refusal is the shape rule the engine reads');
});

test('admin gathering task validation reads only the selected result source', async () => {
  const system = makeSystem({
    features: { gathering: true },
    gatheringCraftingCheck: {
      failureResultPolicy: 'never',
      routed: {
        type: 'relative',
        relativeOutcomes: [
          { id: 'rich', name: 'Rich Vein', success: true, dc: 5 },
          { id: 'miss', name: 'Miss', success: false, dc: 0 }
        ],
        fixedOutcomes: []
      }
    }
  });
  const { validate } = await modeStore(system);

  const invalidInactiveDrops = [{ id: 'inactive', enabled: false, quantity: 1 }];
  const richResult = { id: 'ore', componentId: 'ore', quantity: 2 };
  const straight = {
    id: 'straight',
    name: 'Mine ore',
    resolutionMode: 'straight',
    dropRows: invalidInactiveDrops,
    resultGroups: [{ id: 'results', name: 'Ore', results: [richResult] }]
  };
  assert.deepEqual(validate(straight), {
    valid: true,
    errors: [],
    nameErrors: [],
    durationErrors: [],
    resultErrors: []
  });

  const invalidD100Results = {
    ...straight,
    resolutionMode: 'd100',
    dropRows: [{ id: 'drop', itemUuid: 'Item.ore', quantity: 1, dropRate: 100 }],
    resultGroups: [{ id: 'ignored', name: '', results: [{ quantity: 0 }] }]
  };
  assert.deepEqual(validate(invalidD100Results), {
    valid: true,
    errors: [],
    nameErrors: [],
    durationErrors: [],
    resultErrors: []
  });

  const routed = {
    ...straight,
    resolutionMode: 'routed',
    resultGroups: [{ id: 'rich', name: '  rich vein  ', checkOutcomeIds: ['rich'], results: [richResult] }]
  };
  assert.equal(
    validate(routed).valid,
    true,
    'a failure tier may have no result group'
  );
  const duplicate = validate({
    ...routed,
    resultGroups: [...routed.resultGroups, { ...routed.resultGroups[0], id: 'rich-copy' }]
  });
  assert.equal(duplicate.valid, false);
  assert.ok(duplicate.resultErrors.some(error => error.includes('Rich Vein')));

  for (const quantity of [-1, '2', Number.POSITIVE_INFINITY]) {
    const invalidQuantity = validate({
      ...routed,
      resultGroups: [
        {
          ...routed.resultGroups[0],
          results: [{ ...richResult, quantity }]
        }
      ]
    });
    assert.equal(invalidQuantity.valid, false, `quantity ${String(quantity)} is invalid`);
  }
  assert.equal(
    validate({
      ...straight,
      resultGroups: [{ id: 'empty', name: 'Empty', results: [] }]
    }).valid,
    false,
    'Direct requires its one result group to contain a result'
  );
  assert.equal(
    validate({
      ...straight,
      resultGroups: [straight.resultGroups[0], { ...straight.resultGroups[0], id: 'second' }]
    }).valid,
    false,
    'Direct rejects multiple result groups'
  );

  system.gatheringCraftingCheck.failureResultPolicy = 'perRecord';
  const withFailure = {
    ...routed,
    resultGroups: [
      ...routed.resultGroups,
      { id: 'miss', name: 'Miss', checkOutcomeIds: ['miss'], results: [{ id: 'dust', componentId: 'dust', quantity: 1 }] }
    ]
  };
  assert.equal(validate(withFailure).valid, true);
  const duplicateFailure = validate({
    ...withFailure,
    resultGroups: [
      ...withFailure.resultGroups,
      { id: 'miss-copy', name: 'Miss', checkOutcomeIds: ['miss'], results: [{ id: 'dust-2', componentId: 'dust', quantity: 1 }] }
    ]
  });
  assert.equal(duplicateFailure.valid, false);
  assert.equal(duplicateFailure.resultErrors.length, 1);
  assert.ok(duplicateFailure.resultErrors[0].includes('"Miss"'));
});

test('the store files a blank name apart from the result errors, and the editor routes on that field', async () => {
  const system = makeSystem({
    features: { gathering: true },
    gatheringCraftingCheck: {
      failureResultPolicy: 'never',
      routed: {
        type: 'relative',
        relativeOutcomes: [{ id: 'rich', name: 'Rich Vein', success: true, dc: 5 }],
        fixedOutcomes: []
      }
    }
  });
  const { validate } = await modeStore(system);
  const cases = {
    d100: { id: 'd', name: ' ', resolutionMode: 'd100', dropRows: [{ id: 'drop', quantity: 1, dropRate: 100 }] },
    routed: { id: 'r', name: '', resolutionMode: 'routed', dropRows: [], resultGroups: [] }
  };
  for (const [mode, task] of Object.entries(cases)) {
    const validation = validate(task);
    assert.equal(validation.nameErrors.length, 1, `${mode}: the name error has its own field`);
    const [NAME] = validation.nameErrors;
    const others = validation.errors.filter(error => error !== NAME);
    assert.ok(others.length > 0, `${mode}: precondition, the task has result errors too`);
    assert.deepEqual(validation.errors, [NAME, ...others], `${mode}: errors stays the union`);
    assert.equal(validation.valid, false);

    const { rows, counts } = gatheringTaskReadiness({ task, mode, validation });
    const blocking = rows.filter(row => row.status === 'block');
    assert.deepEqual(
      blocking.filter(row => row.group === 'overview').map(row => [row.id, row.message]),
      [['name', NAME]],
      `${mode}: one Overview row`
    );
    assert.deepEqual(
      blocking.filter(row => row.group === 'results').map(row => row.message),
      others,
      `${mode}: one Results row per result error`
    );
    assert.equal(counts.blocking, validation.errors.length);
  }
  const routedError = validate(cases.routed).errors[1];
  assert.ok(routedError.includes('"Rich Vein"'), 'the unrouted check tier is named');
});

test('the editor blocks exactly when the store refuses Save', async () => {
  const store = createAdminStore(createServices(makeSystem({ features: { gathering: true } })));
  await store.selectSystem('sys1');
  const ore = { id: 'ore', componentId: 'ore', quantity: 1 };
  const straight = { id: 's', name: 'Ore', resolutionMode: 'straight', dropRows: [] };
  const tasks = [
    { ...straight, resultGroups: [{ id: 'g', name: 'Ore', results: [ore] }] },
    { ...straight, resultGroups: [] },
    { ...straight, name: '', resultGroups: [{ id: 'g', name: 'Ore', results: [ore] }] },
    { id: 'd', name: 'Forage', resolutionMode: 'd100', dropRows: [] },
    { id: 'p', name: '', resolutionMode: 'progressive' }
  ];
  for (const task of tasks) {
    const validation = store.validateGatheringLibraryTask(task);
    const { counts } = gatheringTaskReadiness({ task, mode: task.resolutionMode, validation });
    assert.equal(counts.blocking > 0, !validation.valid, JSON.stringify(validation.errors));
  }
});

test('admin gathering task validation rejects invalid active results before persistence', async () => {
  let gatheringConfig = {
    systems: {
      sys1: {
        resolutionMode: 'simple',
        tasks: [
          {
            id: 'task-straight',
            name: 'Mine ore',
            resolutionMode: 'straight',
            dropRows: [],
            resultGroups: [
              {
                id: 'results',
                name: 'Ore',
                results: [{ id: 'ore', componentId: 'ore', quantity: 0 }]
              }
            ]
          }
        ]
      }
    }
  };
  let writeCount = 0;
  const services = createServices(makeSystem({ features: { gathering: true } }), [], [], {
    getSetting: key => (key === 'gatheringConfig' ? gatheringConfig : GATHERING_SYSTEM_MODE_VERSION),
    setSetting: async (key, value) => {
      if (key !== 'gatheringConfig') return;
      writeCount += 1;
      gatheringConfig = structuredClone(value);
    }
  });
  const store = createAdminStore(services);
  await store.selectSystem('sys1');
  const normalized = get(store.viewState).gatheringConfig.systems.sys1.tasks[0];

  const validation = store.validateGatheringLibraryTask(normalized);
  assert.equal(validation.valid, false);
  assert.equal(validation.resultErrors.length, 1, 'the zero quantity is the one result error');
  const positive = structuredClone(normalized);
  positive.resultGroups[0].results[0].quantity = 1;
  assert.equal(store.validateGatheringLibraryTask(positive).valid, true, 'a positive quantity is valid');
  assert.equal(
    await store.updateGatheringLibraryTask('sys1', 'task-straight', { name: 'Still invalid' }),
    false
  );
  assert.equal(writeCount, 0, 'an invalid active result never reaches persistence');
});

test('an imported rolled gathering amount is validated against the same rollability floor', async () => {
  const { seededRollClass } = await import('./helpers/seededRoll.js');
  const { Roll } = seededRollClass({ maxima: { '1d4+1': 5, '1d4 - 10': -6 }, unparsable: ['1d4]'] });
  const previous = globalThis.Roll;
  globalThis.Roll = Roll;
  try {
    const { validate } = await modeStore(makeSystem({ features: { gathering: true } }));
    const task = quantityFormula => ({
      id: 'rolled',
      name: 'Mine ore',
      resolutionMode: 'straight',
      dropRows: [],
      resultGroups: [
        { id: 'results', name: 'Ore', results: [{ id: 'ore', componentId: 'ore', quantity: 1, quantityFormula }] }
      ]
    });

    assert.equal(validate(task('1d4+1')).valid, true, 'a rollable amount');
    const never = validate(task('1d4 - 10'));
    assert.equal(never.valid, false, 'an amount that can never award anything');
    assert.equal(never.resultErrors.length, 1, 'the formula is the one result error');
    assert.equal(validate(task('1d4]')).valid, false, 'an unrollable one');
  } finally {
    if (previous === undefined) delete globalThis.Roll;
    else globalThis.Roll = previous;
  }
});

test('admin production reporting reads only the result source of the system mode', async () => {
  const tasks = [
    {
      id: 'task-straight',
      name: 'Straight Herbs',
      resolutionMode: 'straight',
      dropRows: [{ id: 'inactive', componentId: 'inactive-drop', quantity: 1 }],
      resultGroups: [
        { id: 'group-active', name: 'Herbs', results: [{ id: 'active', componentId: 'active-result', quantity: 1 }] }
      ]
    },
    {
      id: 'task-legacy',
      name: 'Legacy Drops',
      dropRows: [{ id: 'legacy', componentId: 'legacy-drop', quantity: 1 }],
      resultGroups: [
        { id: 'inactive-group', name: 'Inactive', results: [{ id: 'ignored', componentId: 'inactive-result', quantity: 1 }] }
      ]
    }
  ];
  // Every task reads its system's mode: Simple reads result sets, d100 drop rows.
  for (const [mode, fromGroups, fromDrops] of [
    ['simple', true, false],
    ['d100', false, true]
  ]) {
    const gatheringConfig = { systems: { sys1: { resolutionMode: mode, tasks } } };
    const scope = makeWorldScopeStoreFake(
      ['active-result', 'inactive-drop', 'legacy-drop', 'inactive-result'].map(id => ({ id, name: id }))
    );
    const services = createServices(makeSystem({ features: { gathering: true } }), [], [], {
      getSetting: key => (key === 'gatheringConfig' ? gatheringConfig : GATHERING_SYSTEM_MODE_VERSION),
      getComponentScopeStore: () => scope.store
    });
    const store = createAdminStore(services);

    await store.selectSystem('sys1');
    const entries = get(store.viewState).worldScope.component.entries;
    const producers = id => (entries.find(entry => entry.id === id)?.producedBy ?? []).map(entry => entry.id);
    const when = (yes, id) => (yes ? [id] : []);

    assert.deepEqual(producers('active-result'), when(fromGroups, 'task-straight'), mode);
    assert.deepEqual(producers('inactive-result'), when(fromGroups, 'task-legacy'), mode);
    assert.deepEqual(producers('inactive-drop'), when(fromDrops, 'task-straight'), mode);
    assert.deepEqual(producers('legacy-drop'), when(fromDrops, 'task-legacy'), mode);
  }
});

test('admin production reporting counts a component a recipe offers only as an alternative', async () => {
  const choice = {
    id: 'cg',
    alternatives: [
      { id: 'a', componentId: 'ingot', quantity: 1 },
      { id: 'b', componentId: 'gem', quantity: 1 }
    ]
  };
  const recipe = makeRecipe({ id: 'r-either', resultGroups: [{ id: 'g', results: [choice] }] });
  const scope = makeWorldScopeStoreFake(['ingot', 'gem'].map(id => ({ id, name: id })));
  const services = createServices(makeSystem(), [recipe], [], {
    getComponentScopeStore: () => scope.store
  });
  const store = createAdminStore(services);

  await store.selectSystem('sys1');
  const entries = get(store.viewState).worldScope.component.entries;
  const gem = entries.find(entry => entry.id === 'gem');
  assert.deepEqual(gem?.producedBy?.map(entry => entry.id), ['r-either']);
  assert.equal(gem?.recipeCount, 1, 'an alternative alone is a reference the delete guard sees');
});

test('admin production reporting counts a component a gathering task offers only as an alternative', async () => {
  const choice = {
    id: 'cg',
    chooser: 'playerChooses',
    alternatives: [
      { id: 'a', componentId: 'ingot', quantity: 1 },
      { id: 'b', componentId: 'gem', quantity: 1 }
    ]
  };
  const tasks = [
    {
      id: 'task-either',
      name: 'Either',
      resolutionMode: 'straight',
      dropRows: [{ id: 'drop', componentId: 'drop-only', quantity: 1 }],
      resultGroups: [{ id: 'g', name: 'Haul', results: [choice] }]
    }
  ];
  // A Simple set reads the choice's alternatives; a d100 system still reads its drop rows alone.
  for (const [mode, gem, drop] of [
    ['simple', ['task-either'], []],
    ['d100', [], ['task-either']]
  ]) {
    const gatheringConfig = { systems: { sys1: { resolutionMode: mode, tasks } } };
    const scope = makeWorldScopeStoreFake(['ingot', 'gem', 'drop-only'].map(id => ({ id, name: id })));
    const services = createServices(makeSystem({ features: { gathering: true } }), [], [], {
      getSetting: key => (key === 'gatheringConfig' ? gatheringConfig : GATHERING_SYSTEM_MODE_VERSION),
      getComponentScopeStore: () => scope.store
    });
    const store = createAdminStore(services);

    await store.selectSystem('sys1');
    const entries = get(store.viewState).worldScope.component.entries;
    const producers = id => (entries.find(entry => entry.id === id)?.producedBy ?? []).map(entry => entry.id);
    assert.deepEqual(producers('gem'), gem, mode);
    assert.deepEqual(producers('drop-only'), drop, mode);
  }
});
