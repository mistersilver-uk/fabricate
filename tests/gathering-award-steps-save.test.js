/**
 * What the Award steps tab claims of Save, held to the save path itself: a Progressive task with
 * no award step, or a step whose component has no DC of 1 or more, is refused, and one whose every
 * step has one is not.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { taskResultSetErrors } from '../src/ui/svelte/stores/adminGatheringResultValidation.js';

const system = { components: [{ id: 'hide', name: 'Hide', difficulty: 5 }, { id: 'dust' }] };
const errorsOf = (results) =>
  taskResultSetErrors('progressive', [{ id: 'steps', name: '', results }], system, 'Task');

describe('a Progressive task’s Save, as the Award steps tab states it', () => {
  it('refuses a task with no award step', () => {
    assert.equal(errorsOf([]).length, 1);
  });

  it('refuses a step whose component has no usable DC, and takes one that has', () => {
    assert.equal(errorsOf([{ id: 's1', componentId: 'dust' }]).length, 1);
    assert.deepEqual(errorsOf([{ id: 's1', componentId: 'hide' }]), []);
  });
});
