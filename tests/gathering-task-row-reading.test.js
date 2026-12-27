/**
 * What the gathering task row reads beyond its own fields: the callouts it draws, its check, and
 * its spoken name, which the manager's player preview says too.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  taskRowAccessibleName,
  taskRowCallouts,
  taskRowCheck,
  taskRowCheckValue,
} from '../src/ui/svelte/apps/gathering/gatheringTaskRowReading.js';

const DETAIL = 'FABRICATE.App.Gathering.Detail';
const localize = (key, data) => (data ? `${key}(${Object.values(data).join(',')})` : key);
const blocked = (...codes) => ({ blockedReasons: codes.map((code) => ({ code })) });
const CHECK = Object.freeze({ rolls: true });

describe('gathering task row reading', () => {
  it("leaves out the linked-scene gate, which is the environment's", () => {
    const tool = taskRowCallouts(blocked('TOOL_BLOCKED'), localize);
    assert.equal(tool.length, 1);
    assert.deepEqual(
      taskRowCallouts(blocked('SCENE_TOKEN_BLOCKED', 'TOOL_BLOCKED'), localize),
      tool
    );
  });

  it('draws one callout for two codes with the same label', () => {
    const same = () => 'Same words';
    assert.equal(taskRowCallouts(blocked('TOOL_BLOCKED'), same).length, 1);
    assert.equal(taskRowCallouts(blocked('TOOL_BLOCKED', 'NODE_DEPLETED'), same).length, 1);
    assert.equal(taskRowCallouts(blocked('TOOL_BLOCKED', 'NODE_DEPLETED'), localize).length, 2);
  });

  it('reads a check only on a task with no chance', () => {
    assert.equal(taskRowCheck({ check: CHECK }), CHECK);
    const chanced = { name: 'Dig', check: CHECK, successChance: 0.5, attemptable: true };
    assert.equal(taskRowCheck(chanced), null);
    assert.equal(taskRowCheckValue(chanced, localize), '');
    assert.equal(taskRowAccessibleName(chanced, localize), `Dig, ${DETAIL}.SuccessChance(50)`);
  });

  it('names what a Routed roll is graded against, and Progressive its thresholds', () => {
    const ROW = 'FABRICATE.App.Gathering.RowCheck';
    for (const [check, value] of [
      [{ ladder: 'outcomes', dc: 14 }, `${ROW}.Dc(14)`],
      [{ ladder: 'outcomes', dc: 0 }, `${ROW}.Dc(0)`],
      [{ ladder: 'outcomes', dc: null, successesNeeded: 3 }, `${ROW}.Successes(3)`],
      [{ ladder: 'outcomes', dc: null, successesNeeded: 1 }, `${ROW}.SuccessOne`],
      [{ ladder: 'outcomes', dc: null }, `${ROW}.RollBands`],
      [{ ladder: 'outcomes', dc: null, target: { name: 'Strength' } }, `${ROW}.RollBands`],
      [{ ladder: 'outcomes', dc: null, target: { unresolved: 'x' } }, `${ROW}.RollBands`],
      [{ ladder: 'steps', dc: null }, `${ROW}.Thresholds`],
    ]) {
      const graded = { name: 'Dig', check: { ...CHECK, ...check }, attemptable: true };
      assert.equal(taskRowCheck(graded), graded.check);
      assert.equal(taskRowCheckValue(graded, localize), value, JSON.stringify(check));
      assert.equal(
        taskRowAccessibleName(graded, localize),
        `Dig, ${DETAIL}.CheckSummary(${value})`,
        'the value is part of the row name'
      );
    }
  });

  it('says a chance of 0, and the lock unless the task is known to be attemptable', () => {
    assert.equal(
      taskRowAccessibleName({ name: 'Dig', successChance: 0 }, localize),
      `Dig, ${DETAIL}.SuccessChance(0), ${DETAIL}.Blocked`
    );
  });
});
