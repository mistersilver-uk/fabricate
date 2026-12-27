/**
 * A d100 task's Failure tab, string-free: whether the system can fail an attempt, what the tab
 * counts, where the tab sits, the edits its events-on-failure rows write, and the Validation rows
 * it takes from Results or adds there when nothing can fail an attempt.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  addTie,
  d100FailureRoutes,
  failureTabCount,
  patchTie,
  removeTie,
  tieOptions,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringFailureTab.js';
import {
  gatheringTaskReadiness,
  gatheringTaskValidation,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { taskTabsFor } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskTabs.js';

import { createKeyedI18n } from './helpers/localizedCopy.js';

const text = (key) => createKeyedI18n({ fillSlots: true }).localize(key);
const NATURAL1 = { d100: { failureRule: 'natural1' } };
const TRIGGERED = {
  d100: { checkBreakage: { triggers: [{ outcome: 'failure' }, { outcome: 'shift' }] } },
};
const EVENTS = [
  { id: 'ev-pack', name: 'Pack' },
  { id: 'ev-cave', name: 'Cave-In' },
];

describe('how a d100 system fails an attempt', () => {
  it('names the rule, its bar, the failing triggers and the event rule', () => {
    assert.equal(d100FailureRoutes({ d100: { failureRule: 'none' } }, {}), null);
    assert.deepEqual(d100FailureRoutes(NATURAL1, {}), {
      rule: 'natural1',
      below: 2,
      triggers: 0,
      events: false,
      ties: true,
    });
    assert.deepEqual(
      d100FailureRoutes({ d100: { failureRule: 'threshold', failureBelow: 6 } }, {}),
      { rule: 'threshold', below: 6, triggers: 0, events: false, ties: true }
    );
    assert.deepEqual(d100FailureRoutes(TRIGGERED, {}), {
      rule: 'none',
      below: 0,
      triggers: 1,
      events: false,
      ties: true,
    });
    assert.deepEqual(d100FailureRoutes(null, { eventPolicy: 'failureWithEvent' }), {
      rule: 'none',
      below: 0,
      triggers: 0,
      events: true,
      ties: false,
    });
  });

  it('counts the Failure set’s results and the events tied to failing', () => {
    const task = {
      resultGroups: [
        { id: 'win', results: [{}, {}] },
        { id: 'lose', role: 'failure', results: [{}] },
      ],
      failureEvents: [{ eventId: 'ev-pack', mode: 'forced' }, { eventId: '' }],
    };
    assert.equal(failureTabCount(task), 2);
    assert.equal(failureTabCount({}), 0);
  });

  it('draws the Failure tab after Drops only when it has a count', () => {
    const ids = (tabs) => tabs.map((tab) => [tab.id, tab.count]);
    assert.deepEqual(ids(taskTabsFor('d100', 3, 2)), [
      ['overview', undefined],
      ['results', 3],
      ['failure', 2],
      ['validation', undefined],
    ]);
    assert.deepEqual(
      ids(taskTabsFor('d100', 3)).map(([id]) => id),
      ['overview', 'results', 'validation']
    );
    assert.deepEqual(
      ids(taskTabsFor('simple', 0, 2)).map(([id]) => id),
      ['overview', 'results', 'validation']
    );
  });
});

describe('the events tied to failing', () => {
  const forced = { id: 't1', eventId: 'ev-pack', mode: 'forced' };

  it('offers each event to one tie only', () => {
    assert.deepEqual(
      tieOptions(EVENTS, [forced]).map((event) => event.id),
      ['ev-cave']
    );
    assert.deepEqual(
      tieOptions(EVENTS, [forced], 'ev-pack').map((event) => event.id),
      ['ev-pack', 'ev-cave']
    );
  });

  it('adds a forced tie on the first untied event, and nothing once every event is tied', () => {
    const one = addTie([forced], EVENTS);
    assert.deepEqual(
      one.map((tie) => [tie.eventId, tie.mode]),
      [
        ['ev-pack', 'forced'],
        ['ev-cave', 'forced'],
      ]
    );
    assert.ok(typeof one[1].id === 'string' && one[1].id !== '');
    assert.equal(addTie(one, EVENTS), one);
  });

  it('keeps a whole value on a chance tie and none on a forced one', () => {
    const chance = patchTie([forced], 't1', { mode: 'chance', value: -12.7 });
    assert.deepEqual(chance, [{ id: 't1', eventId: 'ev-pack', mode: 'chance', value: -12 }]);
    assert.deepEqual(patchTie(chance, 't1', { mode: 'forced' }), [forced]);
    assert.deepEqual(removeTie(chance, 't1'), []);
  });
});

describe('the Failure tab’s Validation rows', () => {
  const failureSet = {
    id: 'lose',
    name: 'Failure',
    role: 'failure',
    results: [{ componentId: 'cmp-ash', quantity: 1 }],
  };
  const context = (overrides) => ({
    task: { name: 'Sift', dropRows: [], resultGroups: [failureSet] },
    mode: 'd100',
    validation: { valid: true, errors: [] },
    ...overrides,
  });
  const failureRows = (rows) =>
    rows.filter((row) => row.id.startsWith('failure')).map((row) => [row.id, row.group]);

  it('moves the Failure set’s rows to Failure while the system can fail an attempt', () => {
    const { rows } = gatheringTaskReadiness(context({ gatheringCheck: NATURAL1 }));
    assert.deepEqual(failureRows(rows), [['failureSet', 'failure']]);
  });

  it('warns under Results when nothing can fail an attempt but the task holds failure results', () => {
    const { rows, counts } = gatheringTaskReadiness(context({ gatheringCheck: null }));
    assert.deepEqual(failureRows(rows), [['failureUnread', 'results']]);
    assert.equal(counts.warnings, 1);
    const tied = context({
      task: { name: 'Sift', dropRows: [], failureEvents: [{ eventId: 'ev', mode: 'forced' }] },
    });
    assert.deepEqual(failureRows(gatheringTaskReadiness(tied).rows), [
      ['failureUnread', 'results'],
    ]);
    const bare = context({ task: { name: 'Sift', dropRows: [] } });
    assert.deepEqual(failureRows(gatheringTaskReadiness(bare).rows), []);
  });

  it('counts a Failure set’s blocking error under Failure, apart from Results', () => {
    const error = 'Task "t" result group "Failure" result 1 needs a positive quantity';
    const validation = gatheringTaskValidation(
      context({ gatheringCheck: NATURAL1, validation: { valid: false, errors: [error] } }),
      text
    );
    const failure = validation.groups.find((group) => group.id === 'failure');
    assert.ok(failure.rows.some((row) => row.status === 'block' && row.target === 'failure'));
    assert.ok(validation.failureBlockingNotice !== '');
    assert.equal(validation.blockingNotice, '');
  });
});
