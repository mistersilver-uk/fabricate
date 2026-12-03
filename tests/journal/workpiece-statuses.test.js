/**
 * What a player reads of Workpiece Statuses and every-session effects (issue 3089, D-7): the
 * statuses row's chips, the THEN chips summed per visible counter, " · then" in the sessions
 * table, and the status sentences a result notice ends with, over the lab's `statuses` runs.
 */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { labelReader } from '../../src/ui/presenters/iterative/iterativeLabels.js';
import { resultNotice } from '../../src/ui/presenters/iterative/iterativeNotice.js';
import {
  everySessionChips,
  sessionRows,
} from '../../src/ui/presenters/iterative/iterativeSessions.js';
import {
  statusChangeSentences,
  workpieceStatusChips,
} from '../../src/ui/presenters/iterative/workpieceStatuses.js';
import {
  installWorkpieceEnv,
  workpieceLocalize as localize,
  workpieceModel,
} from '../helpers/iterativeJournalListing.js';

before(installWorkpieceEnv);

const STATUSES = [
  { id: 'roaring', label: 'Roaring', description: 'The forge roars.', maxStacks: 1 },
  { id: 'veneration', label: 'Veneration', description: 'The smith works with care', maxStacks: 2 },
  { id: 'sealed', label: 'Sealed', maxStacks: 1 },
];
const EVERY_SESSION = [
  { id: 'cool', description: 'The piece cools.' },
  // No closing stop, so a THEN title and a name add one.
  { id: 'draw', description: 'The fire draws heat' },
  { id: 'strain' },
];
const COUNTERS = [
  { id: 'heat', label: 'Heat' },
  { id: 'integrity', label: 'Integrity' },
  { id: 'secret', label: 'Secret' },
];
const labels = labelReader(
  { counters: COUNTERS, actions: [], statuses: STATUSES, everySession: EVERY_SESSION },
  new Set(['secret'])
);
const context = {
  labels,
  localize,
  actionRolls: () => false,
  outcomes: new Map(),
  privately: false,
};
const row = (everySessionId, counterId, delta) => ({
  everySessionId,
  counterId,
  delta,
  rolled: null,
});
const entry = (extra = {}) => ({
  attempt: 1,
  sessionNumber: 1,
  actionId: 'stoke',
  check: null,
  paid: [],
  changed: [],
  everySession: [],
  statusChanges: [],
  ...extra,
});
const rowOf = (extra) => sessionRows({ log: [entry(extra)] }, context)[0];

describe('the statuses row', () => {
  test('is not drawn when the terms define no status', () => {
    const state = { statuses: [{ statusId: 'roaring', remaining: 2, stacks: 1 }] };
    assert.equal(workpieceStatusChips(state, [], localize), null);
    assert.equal(workpieceStatusChips(state, undefined, localize), null);
  });

  test('reads "None active" as an empty list when none is active', () => {
    assert.deepEqual(workpieceStatusChips({ statuses: [] }, STATUSES, localize), []);
  });

  test('lists each active status in library order, with stacks and the sessions it has left', () => {
    const state = {
      statuses: [
        { statusId: 'sealed', remaining: null, stacks: 1 },
        { statusId: 'veneration', remaining: 1, stacks: 2 },
        { statusId: 'roaring', remaining: 2, stacks: 1 },
      ],
    };
    const chips = workpieceStatusChips(state, STATUSES, localize);
    assert.deepEqual(
      chips.map((chip) => [chip.statusId, chip.text]),
      [
        ['roaring', 'Roaring · 2 sessions left'],
        ['veneration', 'Veneration ×2 · 1 session left'],
        ['sealed', 'Sealed'],
      ]
    );
    assert.equal(chips[0].title, 'The forge roars.');
    assert.equal(chips[0].ariaLabel, 'Roaring · 2 sessions left. The forge roars.', 'no ".."');
    assert.equal(
      chips[1].ariaLabel,
      'Veneration ×2 · 1 session left. The smith works with care.',
      'a description without its stop gains one'
    );
    assert.equal(chips[2].ariaLabel, '', 'no description, so the visible text names it');
  });

  test('names no status the state holds but the terms lack', () => {
    const state = { statuses: [{ statusId: 'ghost', remaining: 1, stacks: 1 }] };
    assert.deepEqual(workpieceStatusChips(state, STATUSES, localize), []);
  });
});

describe('THEN, summed per counter', () => {
  test('draws one chip per counter, summing its rows, with the descriptions that moved it', () => {
    const chips = everySessionChips(
      [row('cool', 'heat', -1), row('strain', 'integrity', -2), row('draw', 'heat', -2)],
      context
    );
    assert.deepEqual(
      chips.map((chip) => [chip.counterId, chip.label, chip.title, chip.ariaLabel]),
      [
        [
          'heat',
          'Heat −3',
          'The piece cools. The fire draws heat.',
          'Heat −3. The piece cools. The fire draws heat.',
        ],
        ['integrity', 'Integrity −2', '', ''],
      ]
    );
  });

  test('leaves out a counter hidden from the viewer, a row of 0 and a total of 0', () => {
    const chips = everySessionChips(
      [
        row('cool', 'secret', -4),
        row('cool', 'integrity', 0),
        row('cool', 'heat', -2),
        row('draw', 'heat', 2),
      ],
      context
    );
    assert.deepEqual(chips, []);
  });
});

describe('a session row', () => {
  test('appends " · then …" to Changed, after "Nothing" when nothing else changed', () => {
    const changed = rowOf({
      changed: [{ counterId: 'heat', delta: 25 }],
      everySession: [row('cool', 'heat', -1)],
    });
    assert.equal(changed.changedText, 'Heat +25 · then Heat −1');
    const nothing = rowOf({ everySession: [row('cool', 'heat', -1)] });
    assert.equal(nothing.changedText, 'Nothing · then Heat −1');
  });

  test('says no " · then" when every every-session row is hidden or 0', () => {
    const hidden = rowOf({ everySession: [row('cool', 'secret', -1), row('cool', 'heat', 0)] });
    assert.equal(hidden.changedText, 'Nothing');
    assert.deepEqual(hidden.everySessionChips, []);
  });

  test('says nothing of a status the library no longer holds, keeping the other sentences', () => {
    const after = rowOf({
      statusChanges: [
        { statusId: 'deleted', change: 'applied', remaining: 2, stacks: 1 },
        { statusId: 'roaring', change: 'ended', remaining: 1, stacks: 1 },
      ],
    });
    assert.deepEqual(after.statusSentences, ['Roaring has worn off.']);
  });

  test('says both what one entry applied and what it removed, in the order of its changes', () => {
    const both = rowOf({
      statusChanges: [
        { statusId: 'sealed', change: 'removed', remaining: null, stacks: 1 },
        { statusId: 'roaring', change: 'applied', remaining: 1, stacks: 1 },
      ],
    });
    assert.deepEqual(both.statusSentences, [
      'Sealed was removed.',
      'Roaring is active for the next session.',
    ]);
  });

  test('says what each status change did, in order', () => {
    const changes = [
      { statusId: 'roaring', change: 'applied', remaining: 2, stacks: 1 },
      { statusId: 'veneration', change: 'applied', remaining: 1, stacks: 2 },
      { statusId: 'sealed', change: 'applied', remaining: null, stacks: 1 },
      { statusId: 'roaring', change: 'removed', remaining: 2, stacks: 1 },
      { statusId: 'veneration', change: 'ended', remaining: 1, stacks: 2 },
      { statusId: 'ghost', change: 'ended', remaining: 1, stacks: 1 },
    ];
    assert.deepEqual(statusChangeSentences(changes, labels, localize), [
      'Roaring is active for the next 2 sessions.',
      'Veneration is active for the next session.',
      'Sealed is active until it’s removed.',
      'Roaring was removed.',
      'Veneration has worn off.',
    ]);
  });
});

describe('the result notice', () => {
  const fallback = { action: 'Stoke', session: 1 };

  test('ends with the statuses the entry changed, and carries their hook', () => {
    const ledger = rowOf({
      statusChanges: [{ statusId: 'roaring', change: 'applied', remaining: 2, stacks: 1 }],
    });
    const shown = resultNotice({ reason: 'no-check', row: ledger, fallback, localize });
    assert.match(shown.detail, / Roaring is active for the next 2 sessions\.$/);
    assert.doesNotMatch(shown.detail, /Veneration|Sealed/, 'names no status it did not change');
    assert.deepEqual(shown.hooks, { 'data-iterative-status-sentences': '' });
  });

  test('carries no hook when the entry changed no status', () => {
    const shown = resultNotice({ reason: 'no-check', row: rowOf({}), fallback, localize });
    assert.equal(shown.hooks, undefined);
    assert.equal(shown.detail, localize('FABRICATE.App.Journal.Iterative.Notice.ResultSaved'));
  });
});

describe('the lab’s status runs', () => {
  const live = (state, iterative = 'statuses') => workpieceModel(state, { iterative }).iterative;

  test('draw the authored labels and descriptions as authored', () => {
    const chips = live('iterative-statuses').statuses;
    assert.deepEqual(
      chips.map((chip) => chip.text),
      ['Roaring · 2 sessions left', 'Veneration ×2 · 3 sessions left', 'Sealed']
    );
    assert.equal(chips[0].title, 'The forge roars, and the iron takes heat fast.');
  });

  test('draw none active, and no row in a system without statuses', () => {
    assert.deepEqual(live('iterative-statuses-none').statuses, []);
    assert.equal(live('iterative-cards', 'workpiece').statuses, null);
  });

  test('read a resolved stoke’s every-session totals and its status sentence', () => {
    const [stoked] = live('iterative-statuses-then').sessions;
    assert.equal(stoked.changedText, 'Heat +25, Integrity −1 · then Heat −3, Integrity −2');
    assert.deepEqual(stoked.statusSentences, ['Roaring is active for the next 2 sessions.']);
  });
});
