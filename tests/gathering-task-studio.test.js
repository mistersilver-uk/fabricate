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
  };
  let systemId = 'sys';
  const studio = createTaskStudio({ gathering, drafts, selectedSystemId: () => systemId });
  return { studio, gathering, drafts, calls, setSystem: (id) => (systemId = id) };
}

describe('createTaskStudio', () => {
  it('reads each getter from the matching route-model field', () => {
    const { studio, gathering } = fixture();
    assert.equal(studio.mode, 'd100');
    assert.equal(studio.staminaOn, true);
    assert.equal(studio.environments, gathering.environmentList);
    assert.equal(studio.conditionSettings, gathering.selectedGatheringSystemConfig.conditions);
    assert.equal(studio.systemId, 'sys');
  });

  it('follows a change to each field after it is created', () => {
    const { studio, gathering, setSystem } = fixture();
    const environments = [{ id: 'e2' }];
    const conditions = { timeOfDay: { enabled: true } };
    Object.assign(gathering, {
      gatheringTaskResolutionMode: 'routed',
      selectedGatheringTaskStaminaEnabled: false,
      environmentList: environments,
      selectedGatheringSystemConfig: { conditions },
    });
    setSystem('other');
    assert.equal(studio.mode, 'routed');
    assert.equal(studio.staminaOn, false);
    assert.equal(studio.environments, environments);
    assert.equal(studio.conditionSettings, conditions);
    assert.equal(studio.systemId, 'other');
  });

  it('reads a missing mode and conditions as null, and stamina as off unless exactly true', () => {
    const { studio, gathering } = fixture();
    Object.assign(gathering, {
      gatheringTaskResolutionMode: undefined,
      selectedGatheringTaskStaminaEnabled: 'yes',
      selectedGatheringSystemConfig: null,
    });
    assert.equal(studio.mode, null);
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

  it('offers exactly the members its surfaces read', () => {
    const { studio } = fixture();
    assert.deepEqual(
      Object.keys(studio).toSorted((a, b) => a.localeCompare(b)),
      [
        'conditionSettings',
        'create',
        'duplicate',
        'edit',
        'environments',
        'mode',
        'remove',
        'select',
        'staminaOn',
        'systemId',
        'toggle',
      ]
    );
  });
});
