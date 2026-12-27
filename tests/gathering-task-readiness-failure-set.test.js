/**
 * The Validation row for a Failure set a d100 task, or a Simple task with its check on, holds: a
 * passing row, under the Failure tab for a d100 task, that says whether the results-on-failure
 * switch lets a failed attempt award it, and whose View lands on the set. A Simple task with its
 * check off, and the other modes, draw none.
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
const FAILURE = {
  id: 'kept',
  name: 'Kept',
  role: 'failure',
  results: [{ id: 'r', componentId: 'c1', quantity: 1 }],
};
const task = (resultGroups) => ({
  name: 'Forage',
  dropRows: [{ id: 'a', componentId: 'c1', quantity: 1, dropRate: 10 }],
  resultGroups,
});
const context = (overrides) => ({
  task: task([FAILURE]),
  mode: 'd100',
  validation: { valid: true, errors: [] },
  gatheringCheck: { d100: { failureRule: 'natural1' } },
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
        [[id, 'failure', 'pass']]
      );
      assert.deepEqual(counts, { passing: 4, warnings: 0, blocking: 0 }, id);
      const results = gatheringTaskValidation(context({ failureResults }), text).groups.find(
        (group) => group.id === 'failure'
      );
      const drawn = results.rows.find((row) => row.id === id);
      assert.equal(drawn.title, localized(`${VALIDATION}.${key}`), id);
      assert.equal(drawn.detail, '', `${id}: a pass draws no detail`);
      assert.deepEqual(
        [drawn.target, drawn.focusTarget],
        ['failure', 'result-group-kept'],
        `${id}: its View lands on the set`
      );
    }
  });

  it('draws no row for a task with no Failure set, or in Routed and Progressive', () => {
    const none = gatheringTaskReadiness(context({ task: task([{ id: 'haul', results: [] }]) }));
    assert.deepEqual(failureRows(none.rows), []);
    const empty = context({ task: task([{ ...FAILURE, results: [] }]) });
    assert.deepEqual(failureRows(gatheringTaskReadiness(empty).rows), [], 'one with no results');
    for (const mode of ['routed', 'progressive']) {
      assert.deepEqual(failureRows(gatheringTaskReadiness(context({ mode })).rows), [], mode);
    }
  });
});

describe('a Simple task’s Failure set row', () => {
  const simple = (gatheringCheck, failureResults) =>
    failureRows(
      gatheringTaskReadiness(context({ mode: 'simple', gatheringCheck, failureResults })).rows
    );

  it('passes as d100’s does while the check is on, awarded or unread by the switch', () => {
    for (const [failureResults, id] of [
      [true, 'failureSet'],
      [false, 'failureSetOff'],
    ]) {
      assert.deepEqual(
        simple({ enabled: true }, failureResults).map((row) => [row.id, row.status]),
        [[id, 'pass']],
        id
      );
    }
  });

  it('draws none while the check is off, or absent', () => {
    for (const failureResults of [true, false]) {
      assert.deepEqual(simple({ enabled: false }, failureResults), [], `off, ${failureResults}`);
      assert.deepEqual(simple(null, failureResults), [], `absent, ${failureResults}`);
    }
  });
});
