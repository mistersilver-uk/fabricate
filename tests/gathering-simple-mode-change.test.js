/**
 * A change into or out of Simple, now that Simple may roll its own check: the switch the save
 * writes, how each task grades after it, and the confirmation's input, read through the same
 * rules the start gate and the award path use.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { collectGatheringModeIssues } from '../src/systems/gatheringModeValidation.js';
import {
  gatheringCheckWrite,
  gatheringModeChangeInput,
  gatheringTaskValidatesIn,
} from '../src/systems/manager/gatheringModeChange.js';
import { taskResultSetErrors } from '../src/ui/svelte/stores/adminGatheringResultValidation.js';

import { withRoll } from './helpers/seededRoll.js';

const active = { enabled: true, simple: { rollFormula: '1d20', dc: 12 } };
const inactive = { enabled: true, simple: { rollFormula: '' } };
const SET = { id: 'g', name: 'Haul', results: [{ id: 'r', componentId: 'c', quantity: 1 }] };
const FAILURE = { id: 'f', name: 'Failure', role: 'failure', results: [] };
const system = (check) => ({
  id: 's1',
  name: 'Herbs',
  features: { gathering: true },
  components: [{ id: 'c', name: 'Clover', difficulty: 1 }],
  gatheringCraftingCheck: check,
});

describe('the switch a change to Simple writes', () => {
  it('keeps the switch for a Simple whose own check is active, else turns it off', () => {
    for (const fromMode of ['d100', 'routed', 'progressive']) {
      assert.equal(gatheringCheckWrite(fromMode, 'simple', active), null, fromMode);
      assert.equal(gatheringCheckWrite(fromMode, 'simple', inactive), false, fromMode);
      assert.equal(gatheringCheckWrite(fromMode, 'simple'), false, `${fromMode}, no check`);
    }
    assert.equal(
      gatheringCheckWrite('simple', 'routed', active),
      true,
      'leaving Simple turns it on'
    );
  });

  it('tells the confirmation when the switch is kept', () => {
    const input = (check, toMode = 'simple') =>
      gatheringModeChangeInput({ tasks: [], fromMode: 'routed', toMode, system: system(check) });
    assert.equal(input(active).checkKept, true);
    assert.equal(input(inactive).checkKept, false);
    assert.equal(input(active, 'progressive').checkKept, false);
  });
});

describe('a task graded into Simple', () => {
  const task = (resultGroups) => ({ id: 't', name: 'Forage', enabled: true, resultGroups });
  it('validates with a Failure set beside its one success set', () => {
    const graded = (check, groups) =>
      gatheringTaskValidatesIn({
        task: task(groups),
        fromMode: 'routed',
        toMode: 'simple',
        system: system(check),
      });
    assert.equal(graded(active, [SET, FAILURE]), true);
    assert.equal(graded(inactive, [SET, FAILURE]), true, 'the Failure set waits for a check');
    assert.equal(graded(active, [SET, FAILURE, { ...FAILURE, id: 'f2' }]), false);
    assert.equal(graded(active, [SET, { ...SET, id: 'g2' }]), false, 'one success set only');
  });

  it('grades an unrollable formula as a change the task needs', async () => {
    const unrollable = { enabled: true, simple: { rollFormula: '1d20 +' } };
    class Unreadable {
      total = null;

      constructor(formula) {
        if (formula.trim().endsWith('+')) throw new Error('unparsable');
      }

      evaluateSync() {
        this.total = 20;
        return this;
      }
    }
    await withRoll(Unreadable, () => {
      const change = gatheringModeChangeInput({
        tasks: [task([SET])],
        fromMode: 'routed',
        toMode: 'simple',
        system: system(unrollable),
      });
      assert.deepEqual(change.needsChanges, ['Forage']);
    });
  });
});

describe('the editor and the system validation under Simple', () => {
  it('counts only success sets toward Simple and blocks a second Failure set', () => {
    const errors = (groups) => taskResultSetErrors('simple', groups, null, 'Task').length;
    assert.equal(errors([SET, FAILURE]), 0);
    assert.equal(errors([SET, FAILURE, { ...FAILURE, id: 'f2' }]), 1);
    assert.equal(errors([FAILURE]), 1, 'a Failure set alone is no success set');
    assert.equal(taskResultSetErrors('straight', [SET, FAILURE], null, 'Task').length, 0);
  });

  it('warns, without blocking, when the Simple check is on with no formula', () => {
    const tasks = [{ id: 't', name: 'Forage', enabled: true }];
    const stored = { slice: { resolutionMode: 'simple', tasks }, tasks, world: null };
    const issues = (check) => collectGatheringModeIssues(system(check), stored);
    const [issue, ...rest] = issues(inactive);
    assert.deepEqual(rest, []);
    assert.equal(issue.code, 'simpleCheckNoFormula');
    assert.equal(issue.severity, 'warning');
    assert.equal(issue.entityKind, 'gatheringCheck');
    assert.deepEqual(issues(active), []);
    assert.deepEqual(issues({ ...inactive, enabled: false }), [], 'off is no warning');
  });
});
