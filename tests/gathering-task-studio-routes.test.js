/** The task studio's routes out of a task's editor reach their draft handlers. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTaskStudio } from '../src/ui/svelte/apps/manager/gathering-task/taskStudioSource.js';

function studioOver() {
  const calls = [];
  const drafts = {
    openGatheringCheck: (...args) => {
      calls.push(['openGatheringCheck', args]);
    },
    openGatheringSection: (...args) => {
      calls.push(['openGatheringSection', args]);
    },
  };
  const studio = createTaskStudio({
    gathering: {},
    drafts,
    selectedSystemId: () => 'sys',
    componentOptions: () => [],
  });
  return { studio, calls };
}

describe('the task studio’s routes', () => {
  it('opens the gathering check through its draft handler', () => {
    const { studio, calls } = studioOver();
    studio.openGatheringCheck();
    assert.deepEqual(calls, [['openGatheringCheck', []]]);
  });

  it('opens Gathering › Events through the section handler', () => {
    const { studio, calls } = studioOver();
    studio.openEvents();
    assert.deepEqual(calls, [['openGatheringSection', ['events']]]);
  });
});
