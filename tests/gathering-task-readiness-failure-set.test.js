/**
 * A d100 task's Validation row for a Failure set it holds, as one a Simple task kept: a passing
 * row that says whether the results-on-failure switch lets a failed attempt award it, and whose
 * View lands on the set.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  gatheringTaskReadiness,
  gatheringTaskValidation,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';

import { createKeyedI18n, localized } from './helpers/localizedCopy.js';

const keyed = createKeyedI18n({ fillSlots: true });
const text = (key) => keyed.localize(key);
const VALIDATION = 'FABRICATE.Admin.Manager.Environment.Tasks.Validation';
const FAILURE = { id: 'kept', name: 'Kept', role: 'failure', results: [] };
const task = (resultGroups) => ({
  name: 'Forage',
  dropRows: [{ id: 'a', componentId: 'c1', quantity: 1, dropRate: 10 }],
  resultGroups,
});
const context = (overrides) => ({
  task: task([FAILURE]),
  mode: 'd100',
  validation: { valid: true, errors: [] },
  ...overrides,
});
const failureRows = (rows) => rows.filter((row) => row.id.startsWith('failureSet'));

describe('a d100 task’s Failure set row', () => {
  it('passes, as awarded or unread by the switch, and counts as passing', () => {
    for (const [failureResults, id, key] of [
      [true, 'failureSet', 'FailureSetAwarded'],
      [false, 'failureSetOff', 'FailureSetUnread'],
    ]) {
      const { rows, counts } = gatheringTaskReadiness(context({ failureResults }));
      assert.deepEqual(
        failureRows(rows).map((row) => [row.id, row.group, row.status]),
        [[id, 'results', 'pass']]
      );
      assert.deepEqual(counts, { passing: 4, warnings: 0, blocking: 0 }, id);
      const results = gatheringTaskValidation(context({ failureResults }), text).groups.find(
        (group) => group.id === 'results'
      );
      const drawn = results.rows.find((row) => row.id === id);
      assert.equal(drawn.title, localized(`${VALIDATION}.${key}`), id);
      assert.equal(drawn.detail, '', `${id}: a pass draws no detail`);
      assert.deepEqual(
        [drawn.target, drawn.focusTarget],
        ['results', 'result-group-kept'],
        `${id}: its View lands on the set`
      );
    }
  });

  it('draws no row for a task with no Failure set, or outside d100', () => {
    const none = gatheringTaskReadiness(context({ task: task([{ id: 'haul', results: [] }]) }));
    assert.deepEqual(failureRows(none.rows), []);
    for (const mode of ['simple', 'routed', 'progressive']) {
      assert.deepEqual(failureRows(gatheringTaskReadiness(context({ mode })).rows), [], mode);
    }
  });
});
