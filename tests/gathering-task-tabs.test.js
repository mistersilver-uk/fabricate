/** The gathering task editor's one tab list, and the readiness that groups and routes under it. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  gatheringTaskIssueTab,
  gatheringTaskValidation,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { TASK_TABS } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskTabs.js';

const text = (key, fallback) => fallback ?? key;
const TASK_TAB_IDS = TASK_TABS.map((tab) => tab.id);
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
    const lang = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
    for (const tab of TASK_TABS) {
      const value = tab.labelKey.split('.').reduce((node, part) => node?.[part], lang);
      assert.equal(typeof value, 'string', `${tab.labelKey} is in lang/en.json`);
    }
  });

  it('carry every readiness group and every row the View routes to', () => {
    const groups = new Set();
    // Which group each kind of row sits in, so a row moved to another tab is seen.
    const rowGroups = new Map();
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
          if (row.status !== 'pass') rowGroups.set(row.id.replace(/-\d+$/, ''), group.id);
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
    assert.deepEqual(Object.fromEntries(rowGroups), {
      name: 'overview',
      checkTier: 'overview',
      result: 'results',
      routedTiers: 'results',
      switchedOff: 'overview',
    });
    // Every tab but Validation carries rows, and Validation is never a group or a View target.
    assert.deepEqual(
      [...groups].toSorted((x, y) => x.localeCompare(y)),
      TASK_TAB_IDS.filter((id) => id !== 'validation').toSorted((x, y) => x.localeCompare(y))
    );
    assert.equal(gatheringTaskIssueTab('validation'), null, 'Validation routes nowhere');
    for (const id of [...groups, ...targets]) {
      assert.ok(TASK_TAB_IDS.includes(id), `${id} is a tab`);
      assert.equal(gatheringTaskIssueTab(id)?.id, id, `${id} routes to its tab`);
    }
    assert.equal(gatheringTaskIssueTab('requirements'), null, 'no tab is named Requirements');
  });
});
