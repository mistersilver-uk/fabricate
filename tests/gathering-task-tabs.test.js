/** The gathering task editor's one tab list, and the readiness that groups and routes under it. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  gatheringTaskIssueTab,
  gatheringTaskValidation,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import {
  TASK_TAB_IDS,
  TASK_TABS,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskTabs.js';

const text = (key, fallback) => fallback ?? key;
const check = { dc: 15, thresholdMode: 'meet', tiers: [{ id: 'hard', name: 'Hard', dc: 19 }] };

// One reading per failing row kind: a blank name, a deleted tier, a Save error and a switch-off.
const READINGS = [
  {
    task: { name: '' },
    mode: 'routed',
    validation: { valid: false, errors: ['x'], nameErrors: ['x'] },
  },
  { task: { name: 'Ore', checkTierId: 'gone' }, mode: 'routed', checkConfig: check },
  { task: { name: 'Ore' }, mode: 'straight', validation: { valid: false, errors: ['No result'] } },
  {
    task: { name: 'Cut', modeSwitchOff: { mode: 'routed', reason: 'otherMode' } },
    mode: 'simple',
    switchedOff: true,
  },
];

describe('the gathering task tabs', () => {
  it('are Overview, Results and Validation, in that order', () => {
    assert.deepEqual(TASK_TAB_IDS, ['overview', 'results', 'validation']);
    assert.deepEqual(
      TASK_TABS.map((tab) => tab.id),
      TASK_TAB_IDS
    );
    for (const tab of TASK_TABS) assert.ok(tab.labelKey && tab.label && tab.icon, tab.id);
  });

  it('carry every readiness group and every row the View routes to', () => {
    const groups = new Set();
    const targets = new Set();
    for (const context of READINGS) {
      const validation = gatheringTaskValidation(
        { validation: { valid: true, errors: [] }, ...context },
        text
      );
      for (const group of validation.groups) {
        groups.add(group.id);
        for (const row of group.rows) {
          assert.equal(row.group, group.id, `${row.id} sits in its own group`);
          if (row.target) targets.add(row.target);
        }
      }
    }
    assert.deepEqual(
      [...groups].toSorted((x, y) => x.localeCompare(y)),
      ['overview', 'results'],
      'groups seen'
    );
    assert.deepEqual(
      [...targets].toSorted((x, y) => x.localeCompare(y)),
      ['overview', 'results'],
      'View targets seen'
    );
    for (const id of [...groups, ...targets]) {
      assert.ok(TASK_TAB_IDS.includes(id), `${id} is a tab`);
      assert.equal(gatheringTaskIssueTab(id)?.id, id, `${id} routes to its tab`);
    }
    assert.equal(gatheringTaskIssueTab('requirements'), null, 'no tab is named Requirements');
  });
});
