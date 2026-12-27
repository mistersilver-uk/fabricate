/** `createTaskStudio` reads the route model live and hands each action to its draft handler. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTaskStudio } from '../src/ui/svelte/apps/manager/gathering-task/taskStudioSource.js';

const ACTIONS = Object.freeze({
  select: ['selectGatheringTask', ['t1']],
  create: ['createGatheringTask', []],
  edit: ['editGatheringTask', ['t1']],
  duplicate: ['duplicateGatheringTask', ['sys', 't1']],
  remove: ['deleteGatheringTask', ['sys', 't1']],
  toggle: ['toggleGatheringTaskEnabled', ['sys', 't1', false]],
});

function fixture() {
  const calls = [];
  const drafts = Object.fromEntries(
    Object.values(ACTIONS).map(([name]) => [
      name,
      (...args) => {
        calls.push([name, args]);
      },
    ])
  );
  const gathering = {
    gatheringTaskResolutionMode: 'd100',
    selectedGatheringTaskStaminaEnabled: true,
    environmentList: [{ id: 'e1' }],
    selectedGatheringSystemConfig: { conditions: { weather: { enabled: true } } },
    gatheringTaskSwitchOff: { ready: false },
    gatheringTaskRoutedOutcomeTiers: [{ id: 'great', name: 'Great' }],
    gatheringTaskTab: 'results',
    gatheringSystem: { id: 'sys', tools: [{ id: 'bow' }] },
    selectedGatheringRules: { rewardSelectionMode: 'allDrops' },
    selectedGatheringTaskNodeEconomy: { enabled: true, defaults: null },
  };
  let systemId = 'sys';
  let components = [{ id: 'c1' }];
  const studio = createTaskStudio({
    gathering,
    drafts,
    selectedSystemId: () => systemId,
    componentOptions: () => components,
  });
  const setSystem = (id) => (systemId = id);
  const setComponents = (next) => (components = next);
  return { studio, gathering, drafts, calls, setSystem, setComponents };
}

describe('createTaskStudio', () => {
  it('reads each getter from the matching route-model field', () => {
    const { studio, gathering } = fixture();
    assert.equal(studio.mode, 'd100');
    assert.equal(studio.staminaOn, true);
    assert.equal(studio.environments, gathering.environmentList);
    assert.equal(studio.conditionSettings, gathering.selectedGatheringSystemConfig.conditions);
    assert.equal(studio.systemId, 'sys');
    assert.equal(studio.systemConfig, gathering.selectedGatheringSystemConfig);
    assert.equal(studio.switchOff, gathering.gatheringTaskSwitchOff);
    assert.deepEqual(studio.components, [{ id: 'c1' }]);
    assert.equal(studio.routedTiers, gathering.gatheringTaskRoutedOutcomeTiers);
    assert.equal(studio.editorTab, 'results');
    assert.equal(studio.system, gathering.gatheringSystem);
    assert.equal(studio.rules, gathering.selectedGatheringRules);
    assert.equal(studio.nodeEconomy, gathering.selectedGatheringTaskNodeEconomy);
    assert.equal(studio.tools, gathering.gatheringSystem.tools);
  });

  it("adds each tool's component name and image, blank when the component is unknown", () => {
    const { studio, gathering, setComponents } = fixture();
    gathering.gatheringSystem.tools = [
      { id: 'bow', componentId: 'c1' },
      { id: 'axe', componentId: 'gone' },
    ];
    setComponents([{ id: 'c1', name: 'Yew bow', img: 'bow.webp' }]);
    assert.deepEqual(studio.toolsLibrary, [
      { id: 'bow', componentId: 'c1', componentName: 'Yew bow', componentImg: 'bow.webp' },
      { id: 'axe', componentId: 'gone', componentName: '', componentImg: '' },
    ]);
  });

  it('opens on Overview, and offers no tools, before the route model has them', () => {
    const { studio, gathering } = fixture();
    delete gathering.gatheringTaskTab;
    gathering.gatheringSystem = { id: 'sys' };
    assert.equal(studio.editorTab, 'overview');
    assert.deepEqual(studio.tools, []);
  });

  it('follows a change to each field after it is created', () => {
    const { studio, gathering, setSystem, setComponents } = fixture();
    const environments = [{ id: 'e2' }];
    const conditions = { timeOfDay: { enabled: true } };
    Object.assign(gathering, {
      gatheringTaskResolutionMode: 'routed',
      selectedGatheringTaskStaminaEnabled: false,
      environmentList: environments,
      selectedGatheringSystemConfig: { conditions },
      gatheringTaskSwitchOff: null,
    });
    setSystem('other');
    setComponents([{ id: 'c2' }]);
    assert.equal(studio.mode, 'routed');
    assert.equal(studio.staminaOn, false);
    assert.equal(studio.environments, environments);
    assert.equal(studio.conditionSettings, conditions);
    assert.equal(studio.systemId, 'other');
    assert.equal(studio.systemConfig.conditions, conditions);
    assert.equal(studio.switchOff, null);
    assert.deepEqual(studio.components, [{ id: 'c2' }]);
  });

  it('reads a missing mode and conditions as null, and stamina as off unless exactly true', () => {
    const { studio, gathering } = fixture();
    Object.assign(gathering, {
      gatheringTaskResolutionMode: undefined,
      selectedGatheringTaskStaminaEnabled: 'yes',
      selectedGatheringSystemConfig: null,
      gatheringTaskSwitchOff: undefined,
      gatheringTaskRoutedOutcomeTiers: undefined,
    });
    assert.equal(studio.mode, null);
    assert.deepEqual(studio.routedTiers, []);
    assert.deepEqual(studio.systemConfig, {});
    assert.equal(studio.switchOff, null);
    assert.equal(studio.staminaOn, false);
    assert.equal(studio.conditionSettings, null);
  });

  it('hands each action to its draft handler with its arguments in order', () => {
    const { studio, drafts, calls } = fixture();
    for (const [action, [handler, args]] of Object.entries(ACTIONS)) {
      assert.equal(studio[action], drafts[handler], `${action} is ${handler}`);
      studio[action](...args);
      assert.deepEqual(calls.at(-1), [handler, args]);
    }
    assert.equal(calls.length, Object.keys(ACTIONS).length);
  });

  it('reads the open task, and opens Gathering settings on the tab that sets the mode', () => {
    const { studio, gathering, drafts, calls } = fixture();
    assert.equal(studio.editing, null);
    gathering.editingGatheringTask = { id: 't1' };
    assert.equal(studio.editing, gathering.editingGatheringTask);
    drafts.openGatheringSection = (...args) => {
      calls.push(['openGatheringSection', args]);
    };
    studio.openModeSettings();
    assert.deepEqual(calls.at(-1), ['openGatheringSection', ['settings', 'readiness']]);
  });

  it('reads what a consumed row may name, its essences only while the feature is on', () => {
    const { studio, gathering, setComponents } = fixture();
    gathering.gatheringSystem = {
      id: 'sys',
      features: { essences: true },
      essenceDefinitions: [{ id: 'fire' }],
      itemTags: ['lure'],
      componentTagOptions: [
        { id: 'c1', tags: ['lure'] },
        { id: 'c2', tags: ['lure'] },
      ],
    };
    setComponents([{ id: 'c2' }]);
    assert.deepEqual(studio.consumedCatalogue, {
      componentOptions: [{ id: 'c2' }],
      essenceOptions: [{ id: 'fire' }],
      itemTags: ['lure'],
      tagComponentCounts: { lure: 2 },
    });
    gathering.gatheringSystem = { ...gathering.gatheringSystem, features: { essences: false } };
    assert.deepEqual(studio.consumedCatalogue.essenceOptions, []);
  });

  it('offers exactly the members its surfaces read', () => {
    const { studio } = fixture();
    assert.deepEqual(
      Object.keys(studio).toSorted((a, b) => a.localeCompare(b)),
      [
        'components',
        'conditionSettings',
        'consumedCatalogue',
        'create',
        'currencyEnabled',
        'currencyUnits',
        'duplicate',
        'edit',
        'editing',
        'editorTab',
        'environments',
        'mode',
        'nodeEconomy',
        'openEvents',
        'openGatheringCheck',
        'openModeSettings',
        'remove',
        'routedTiers',
        'rules',
        'select',
        'staminaOn',
        'switchOff',
        'system',
        'systemConfig',
        'systemId',
        'toggle',
        'tools',
        'toolsLibrary',
        'trySandbox',
      ]
    );
  });
});
