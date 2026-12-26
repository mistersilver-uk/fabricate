/**
 * What the gathering task editor reads about a task's Tool references: the Validation rows for a
 * stale reference and a Tool asked for twice, and the task studio's library, flattened as the
 * recipe editor's is so the picker rows resolve Tool names alike.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gatheringTaskReadiness } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { createTaskStudio } from '../src/ui/svelte/apps/manager/gathering-task/taskStudioSource.js';
import {
  TASK_TOOLS_CLEAR_TARGET,
  repeatedToolReferences,
  staleToolReferences,
} from '../src/ui/svelte/apps/manager/gathering-task/taskToolReferences.js';

import {
  TOOL_DISPLAY_PRECEDENCE_CASES,
  TOOL_PRECEDENCE_MANAGED_ITEMS,
  flattenToolForRecipeLibrary,
} from './helpers/toolDisplayPrecedenceCases.js';

const LIBRARY = [{ id: 'pick' }, { id: 'shovel' }, { id: 'saw', enabled: false }];
const task = (toolIds, groups = []) => ({ id: 't', toolIds, toolAlternatives: groups });
const toolRows = (draft, toolLibrary) =>
  gatheringTaskReadiness({ task: draft, toolLibrary })
    .rows.filter((row) => row.id.startsWith('tool'))
    .map(({ id, status, focusTarget }) => [id, status, focusTarget]);

describe('the Tool references the editor flags', () => {
  it('aims each stale reference at its requirement, or at the clear control over no library', () => {
    const draft = task(['gone'], [{ id: 'g1', toolIds: ['pick', 'lost'] }]);
    assert.deepEqual(staleToolReferences(draft, LIBRARY), [
      { toolId: 'lost', target: 'ingredient-group-g1' },
      { toolId: 'gone', target: 'ingredient-group-single:gone' },
    ]);
    assert.deepEqual(
      staleToolReferences(draft, []).map(({ target }) => target),
      [TASK_TOOLS_CLEAR_TARGET, TASK_TOOLS_CLEAR_TARGET, TASK_TOOLS_CLEAR_TARGET]
    );
  });

  it('names a Tool two requirements hold once, at the first group that holds it', () => {
    const draft = task(
      ['pick'],
      [
        { id: 'g1', toolIds: ['shovel', 'pick'] },
        { id: 'g2', toolIds: ['shovel'] },
      ]
    );
    assert.deepEqual(repeatedToolReferences(draft), [
      { toolId: 'shovel', target: 'ingredient-group-g1' },
      { toolId: 'pick', target: 'ingredient-group-g1' },
    ]);
    assert.deepEqual(
      repeatedToolReferences(task(['pick'], [{ id: 'g', toolIds: ['shovel'] }])),
      []
    );
  });

  it('warns on Overview for each, else passes once, and reads nothing without a library', () => {
    const draft = task(['pick'], [{ id: 'g1', toolIds: ['pick', 'gone'] }]);
    assert.deepEqual(toolRows(draft, LIBRARY), [
      ['toolStale-1', 'warn', 'ingredient-group-g1'],
      ['toolRepeated-pick', 'warn', 'ingredient-group-g1'],
    ]);
    assert.deepEqual(toolRows(task(['pick']), LIBRARY), [['tools', 'pass', undefined]]);
    assert.deepEqual(toolRows(task([]), LIBRARY), [], 'a task naming no Tool has no row');
    assert.deepEqual(toolRows(draft, null), [], 'no library, no judgement');
  });

  it('warns about each switched-off reference, so no task the engine refuses passes', () => {
    assert.deepEqual(toolRows(task(['saw']), LIBRARY), [
      ['toolOff-1', 'warn', 'ingredient-group-single:saw'],
    ]);
    const allOff = task([], [{ id: 'g1', toolIds: ['saw', 'gone'] }]);
    assert.deepEqual(toolRows(allOff, LIBRARY), [
      ['toolStale-1', 'warn', 'ingredient-group-g1'],
      ['toolOff-1', 'warn', 'ingredient-group-g1'],
    ]);
  });
});

describe('the task studio’s Tool library', () => {
  it('flattens each Tool with its component as the recipe editor’s library does', () => {
    const tools = TOOL_DISPLAY_PRECEDENCE_CASES.map((testCase) => testCase.tool);
    const studio = createTaskStudio({
      gathering: { gatheringSystem: { tools } },
      drafts: {},
      selectedSystemId: () => 'sys',
      componentOptions: () => TOOL_PRECEDENCE_MANAGED_ITEMS,
    });
    assert.deepEqual(
      studio.toolsLibrary,
      tools.map((tool) => flattenToolForRecipeLibrary(tool))
    );
  });
});
