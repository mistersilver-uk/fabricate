/**
 * `gatheringOutcomeView`, the in-app outcome of one gathering attempt, read from the Journal's
 * projection of its run. The localizer answers each key with its data, so every assertion reads a
 * key. Each guard that hides facts has a test of its own, and each test names the break it catches.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gatheringOutcomeView } from '../src/ui/svelte/apps/gathering/gatheringOutcomeFacts.js';
import { STEP_STATES } from '../src/ui/svelte/apps/journal/gatheringHistoryFacts.js';

const OUTCOME = 'FABRICATE.App.Gathering.Outcome.';
const localize = (key, data) => (data ? `${key}${JSON.stringify(data)}` : key);
const readyAt = (at) => `at:${at}`;
const view = (run, phase = 'found') => gatheringOutcomeView({ phase, run }, { localize, readyAt });

const FACTS = Object.freeze({
  spent: { stamina: 2, node: 1 },
  usedUp: [{ id: 'bait', name: 'Bait', img: '', quantity: 1 }],
  tools: [{ id: 'pick', name: 'Pick', broken: true }],
  events: [{ id: 'rockfall', name: 'Rockfall' }],
  steps: [
    { id: 's1', name: 'Iron', state: 'skipped' },
    { id: 's2', name: 'Silver', state: 'reached' },
  ],
  cause: { code: 'check' },
  check: null,
  outcomeId: null,
});
const ORE = Object.freeze({ id: 'ore', name: 'Iron Ore', img: 'ore.webp', quantity: 3 });

/** A projected gathering run: `status`, its facts and its awards, as the Journal lists one. */
const run = (fields = {}) => ({
  id: 'run-1',
  runType: 'gathering',
  status: 'succeeded',
  redacted: false,
  createdResults: [ORE],
  currencyCredits: [],
  gatheringYield: { mode: 'simple', rolled: true, check: null },
  gatheringFacts: { ...FACTS },
  ...fields,
});

/** Whether the view names anything beyond its verdict, its label and its glyph. */
const namesFacts = (shown) =>
  Boolean(
    shown.spent ||
    shown.events ||
    shown.broken ||
    shown.message ||
    shown.rolled ||
    shown.roll != null ||
    (shown.awarded ?? []).length > 0 ||
    (shown.usedUp ?? []).length > 0 ||
    Object.keys(shown.stepStates ?? {}).length > 0
  );

describe('the verdict', () => {
  it('reads a success with awards as Gathered and draws a pill per award', () => {
    // Break: draw nothing for a found run, and the head and the pills go.
    const shown = view(run());
    assert.equal(shown.title, `${OUTCOME}Gathered`);
    assert.deepEqual(
      shown.awarded.map((item) => [item.name, item.qty]),
      [['Iron Ore', 3]]
    );
  });

  it('reads a success that brought nothing back as such', () => {
    // Break: read every success as Gathered.
    assert.equal(view(run({ createdResults: [] })).title, 'FABRICATE.Chat.GatherNothing');
  });

  it('lists no planned result for a failure, only what the record awarded', () => {
    // Break: read the planned results, and the failure lists the ore it never made.
    const shown = view(run({ status: 'failed', createdResults: [], plannedResults: [ORE] }));
    assert.equal(shown.title, `${OUTCOME}Failed`);
    assert.equal(shown.awarded.length, 0);
  });

  it('never reads Gathered for a run flagged for recovery', () => {
    // Break: test the status before the recovery flag.
    const shown = view(run({ recoveryEvidence: { required: true } }));
    assert.equal(shown.title, `${OUTCOME}Recovery`);
  });

  it('reads a run Fabricate closed as closed', () => {
    assert.equal(view(run({ status: 'cancelled' })).title, `${OUTCOME}Closed`);
  });

  it('says why a failure failed', () => {
    // Break: drop the cause, and the failed head stands alone.
    const shown = view(run({ status: 'failed', createdResults: [] }));
    assert.ok(shown.message.startsWith('FABRICATE.App.Journal.History.FailedCheck'));
  });
});

describe('a timed run', () => {
  it('waits, and says when it is ready', () => {
    // Break: treat a running run as finished, and it reads Nothing with no Ready at.
    const shown = view(
      run({ status: 'waitingTime', gatheringFacts: null, timeGate: { availableAt: 500 } })
    );
    assert.equal(shown.verdict, 'waiting');
    assert.equal(shown.readyAt, 'at:500');
    assert.equal(shown.hidden, false);
  });
});

describe('the roll', () => {
  it("states a d100 attempt's one shared roll", () => {
    // Break: read the roll from a Simple check's text, and the d100 roll is lost.
    const shown = view(run({ gatheringYield: { mode: 'd100', rollModel: 'shared', roll: 97 } }));
    assert.equal(shown.roll, 97);
  });

  it('states no single roll where each drop rolled its own', () => {
    const yielded = { mode: 'd100', rollModel: 'perRow', roll: 97 };
    assert.equal(view(run({ gatheringYield: yielded })).roll, null);
  });

  it('marks the Routed tier the roll reached by its outcome id', () => {
    // Break: mark the first success tier, and the reached tier is wrong.
    const shown = view(
      run({
        gatheringYield: { mode: 'routed', rolled: true },
        gatheringFacts: { ...FACTS, outcomeId: 'tier-meagre' },
      })
    );
    assert.equal(shown.reachedId, 'tier-meagre');
  });

  it("marks a Simple check's pass or fail", () => {
    assert.equal(view(run()).reachedId, 'pass');
    assert.equal(view(run({ status: 'failed' })).reachedId, 'fail');
  });
});

describe('the facts', () => {
  it('states Spent, what was used up, the events and the tools that broke', () => {
    // Break: drop any line, and its fact is not stated.
    const shown = view(run({ status: 'failed', createdResults: [] }));
    assert.equal(
      shown.spent,
      'FABRICATE.App.Journal.History.SpentStamina{"n":2} · FABRICATE.App.Journal.History.SpentNode'
    );
    assert.deepEqual(
      shown.usedUp.map((item) => item.name),
      ['Bait']
    );
    assert.equal(shown.events, 'Rockfall');
    assert.equal(shown.broken, 'Pick');
  });

  it("gives each award step the Journal's state word", () => {
    // Break: key the states by name, and the inspector's steps find none.
    assert.deepEqual(view(run()).stepStates, {
      s1: { state: 'skipped', label: STEP_STATES.skipped.key },
      s2: { state: 'reached', label: STEP_STATES.reached.key },
    });
  });
});

describe('each guard that hides facts', () => {
  it('a withheld record keeps its verdict and the generic label only', () => {
    // Break: drop the `redacted` test, and the withheld run's facts are drawn.
    const shown = view(run({ redacted: true }));
    assert.equal(shown.hidden, true);
    assert.equal(shown.title, `${OUTCOME}Succeeded`);
    assert.equal(shown.label, 'FABRICATE.Gathering.BlindTaskLabel');
    assert.equal(namesFacts(shown), false);
  });

  it('a finished run the Journal gave no facts (an opaque or blind attempt) names none', () => {
    // Break: hide only a `redacted` run, and the opaque run's awards and roll are drawn.
    const shown = view(run({ gatheringFacts: null, gatheringYield: { mode: 'd100', roll: 4 } }));
    assert.equal(shown.hidden, true);
    assert.equal(shown.title, `${OUTCOME}Succeeded`);
    assert.equal(namesFacts(shown), false);
  });

  it('a failed opaque run keeps its verdict and names no cause', () => {
    // Break: read the cause before the guard, and the opaque failure says why.
    const shown = view(run({ status: 'failed', gatheringFacts: null }));
    assert.equal(shown.title, `${OUTCOME}Failed`);
    assert.equal(shown.message, undefined);
  });

  it('a wait that ran out names nothing but offers the Journal', () => {
    // Break: give the lost phase a head, and it claims a verdict it never read.
    const shown = view(null, 'lost');
    assert.equal(shown.title, '');
    assert.equal(namesFacts(shown), false);
  });

  it('a busy attempt names nothing yet', () => {
    const shown = view(null, 'busy');
    assert.equal(shown.title, `${OUTCOME}Busy`);
    assert.equal(namesFacts(shown), false);
  });
});
