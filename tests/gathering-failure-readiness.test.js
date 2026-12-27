/**
 * A d100 task's failure readiness rows past the first cut: ties an events-only system never reads,
 * a Failure set no failure reads, a tie whose event is gone, and the shift limits the save path
 * and the editor keep.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  FAILURE_TIES_TARGET,
  failureEventTarget,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringFailureReadiness.js';
import {
  patchTie,
  shiftText,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringFailureTab.js';
import {
  gatheringTaskReadiness,
  gatheringTaskValidation,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { normalizeFailureEvents } from '../src/utils/gatheringFailureEvents.js';

const NO_RULE = { d100: { failureRule: 'none' } };
const NATURAL1 = { d100: { failureRule: 'natural1' } };
const EVENTS_FAIL = { eventPolicy: 'failureWithEvent' };
const text = (key, fallback) => fallback ?? key;
const context = (overrides) => ({
  task: {
    name: 'Sift',
    dropRows: [],
    failureEvents: [{ id: 't1', eventId: 'ev-pack', mode: 'forced' }],
  },
  mode: 'd100',
  validation: { valid: true, errors: [] },
  ...overrides,
});
const failureRows = (rows) =>
  rows.filter((row) => row.id.startsWith('failure')).map((row) => [row.id, row.group, row.status]);

describe('ties an events-only system never reads', () => {
  it('warn under Failure, landing on their removal', () => {
    const ctx = context({ gatheringCheck: NO_RULE, rewardRules: EVENTS_FAIL });
    assert.deepEqual(failureRows(gatheringTaskReadiness(ctx).rows), [
      ['failureTiesUnread', 'failure', 'warn'],
    ]);
    const row = gatheringTaskValidation(ctx, text)
      .groups.find((group) => group.id === 'failure')
      .rows.find((entry) => entry.id === 'failureTiesUnread');
    assert.deepEqual([row.target, row.focusTarget], ['failure', FAILURE_TIES_TARGET]);
  });

  it('do not warn where a rule fails the attempt', () => {
    const ctx = context({ gatheringCheck: NATURAL1, rewardRules: EVENTS_FAIL });
    assert.deepEqual(failureRows(gatheringTaskReadiness(ctx).rows), []);
  });
});

describe('a Failure set on a system that cannot fail', () => {
  it('keeps no passing row about it, only the warning that it is never read', () => {
    const task = {
      name: 'Sift',
      dropRows: [],
      resultGroups: [{ id: 'f', role: 'failure', results: [{ componentId: 'c', quantity: 1 }] }],
    };
    const ctx = context({ task, gatheringCheck: NO_RULE });
    assert.deepEqual(failureRows(gatheringTaskReadiness(ctx).rows), [
      ['failureUnread', 'results', 'warn'],
    ]);
  });
});

describe('a tie whose event is gone', () => {
  it('warns under Failure, landing on its event select', () => {
    const ctx = context({ gatheringCheck: NATURAL1, events: [{ id: 'ev-cave' }] });
    const { rows } = gatheringTaskReadiness(ctx);
    assert.deepEqual(failureRows(rows), [['failureEventMissing-t1', 'failure', 'warn']]);
    const row = gatheringTaskValidation(ctx, text)
      .groups.find((group) => group.id === 'failure')
      .rows.find((entry) => entry.id === 'failureEventMissing-t1');
    assert.deepEqual([row.target, row.focusTarget], ['failure', failureEventTarget('t1')]);
  });

  it('is not judged without the system’s events, nor while the event exists', () => {
    assert.deepEqual(
      failureRows(gatheringTaskReadiness(context({ gatheringCheck: NATURAL1 })).rows),
      []
    );
    const known = context({ gatheringCheck: NATURAL1, events: [{ id: 'ev-pack' }] });
    assert.deepEqual(failureRows(gatheringTaskReadiness(known).rows), []);
  });
});

describe('a chance tie’s limits', () => {
  it('are clamped to ±100 where stored and where edited', () => {
    const stored = normalizeFailureEvents([
      { id: 'a', eventId: 'ev-a', mode: 'chance', value: 250 },
      { id: 'b', eventId: 'ev-b', mode: 'chance', value: -300.4 },
      { id: 'c', eventId: 'ev-c', mode: 'chance', value: -0 },
    ]);
    assert.deepEqual(
      stored.map((tie) => tie.value),
      [100, -100, 0]
    );
    const tie = { id: 'a', eventId: 'ev-a', mode: 'chance', value: 0 };
    assert.equal(patchTie([tie], 'a', { value: 150 })[0].value, 100);
    assert.equal(patchTie([tie], 'a', { value: -101 })[0].value, -100);
  });

  it('are spoken with their sign and the Modifier mode’s unit', () => {
    const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.FailureEvents';
    const keyed = (key) => [key, '{value}'].join(' ');
    assert.equal(shiftText(keyed, 25, 'additive'), `${KEY}.ShiftAdditive +25`);
    assert.equal(shiftText(keyed, -40, 'multiplicative'), `${KEY}.ShiftMultiplicative \u{2212}40`);
    assert.equal(shiftText(keyed, 0, 'additive'), `${KEY}.ShiftAdditive 0`);
  });
});
