/**
 * `gatheringOutcomeView`, the in-app outcome of one gathering attempt, read from the Journal's
 * projection of its run. Every run here is a real one: the real engine attempts it
 * (`economyWorld`) and the real Journal builder lists it (`realOutcomeShapes`); a test that needs a
 * field the world cannot make sets it on such a row and says so. The localizer answers each key
 * with its data, so every assertion reads a key. Each guard that hides facts has a test of its own,
 * and each test names the break it catches.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gatheringOutcomeView } from '../src/ui/svelte/apps/gathering/gatheringOutcomeFacts.js';

import { realOutcomeShapes } from './helpers/gatheringOutcomeShapes.js';

const OUTCOME = 'FABRICATE.App.Gathering.Outcome.';
const localize = (key, data) => (data ? `${key}${JSON.stringify(data)}` : key);
const readyAt = (at) => `at:${at}`;
const view = (run, phase = 'found') => gatheringOutcomeView({ phase, run }, { localize, readyAt });
const finished = async (options) => (await realOutcomeShapes(options)).listing.history[0];

const PASSED = await finished({ passes: true });
const FAILED = await finished({ passes: false });
const EVENT_FAILED = await finished({ passes: true, eventPolicy: 'failureWithEvent' });
const ROUTED = await finished({ passes: true, mode: 'routed' });
const ROUTED_EVENT = await finished({
  passes: true,
  mode: 'routed',
  eventPolicy: 'failureWithEvent',
});
const STEPS = await finished({ passes: true, mode: 'progressive' });
const D100 = await finished({ passes: null, rolls: [97] });
const TIMED = (await realOutcomeShapes({ passes: true, timed: true })).before.activeRuns[0];
const BLIND = await finished({ passes: true, selectionMode: 'blind' });

// The economy world records no item and no tool, so a row that needs one gets it here, in the
// mapped form the Journal gives every created result and tool (`_mapResult`).
const mapped = (name, fields = {}) => ({
  actorUuid: 'Actor.gatherer',
  componentId: `comp-${name}`,
  itemUuid: null,
  quantity: 1,
  name,
  img: null,
  ...fields,
});
const tool = (name, broken) => ({ ...mapped(name), broken });

/** Whether the view names anything beyond its verdict and its glyph. */
const namesFacts = (shown) =>
  Boolean(
    shown.spent ||
    shown.events ||
    shown.broken ||
    shown.message ||
    shown.rolled ||
    shown.label ||
    shown.roll != null ||
    (shown.awarded ?? []).length > 0 ||
    (shown.usedUp ?? []).length > 0 ||
    Object.keys(shown.stepStates ?? {}).length > 0
  );

describe('the verdict', () => {
  it('reads a success that brought something back as Gathered, a pill per award', () => {
    // Break: draw nothing for a found run, and the head and the pills go.
    const shown = view({ ...PASSED, createdResults: [mapped('Ore'), mapped('Ore')] });
    assert.equal(shown.title, `${OUTCOME}Gathered`);
    assert.deepEqual(
      shown.awarded.map((item) => item.name),
      ['Ore', 'Ore']
    );
    assert.equal(new Set(shown.awarded.map((item) => item.id)).size, 2, 'each pill keyed apart');
  });

  it('reads a success that brought nothing back as such', () => {
    // Break: read every success as Gathered. The row's awards are emptied here.
    assert.equal(view({ ...PASSED, createdResults: [] }).title, 'FABRICATE.Chat.GatherNothing');
  });

  it('reads a success still owed a pick as Gathered, with or without awards so far', () => {
    // Break: read an empty success as nothing whatever it owes. `awardChoicePending` is set here,
    // as the Journal sets it on a run whose reward group waits for the player.
    const owed = { ...PASSED, createdResults: [], awardChoicePending: true };
    assert.equal(view(owed).title, `${OUTCOME}Gathered`);
    assert.equal(
      view({ ...owed, awardChoicePending: false }).title,
      'FABRICATE.Chat.GatherNothing'
    );
  });

  it('lists only what the record awarded for a failure', () => {
    // Break: read the task's planned yield, and the failure lists what it never made.
    const shown = view(FAILED);
    assert.equal(shown.title, `${OUTCOME}Failed`);
    assert.deepEqual(shown.awarded, []);
  });

  it('never reads Gathered for a run flagged for recovery', () => {
    // Break: test the status before the recovery flag. The flag is the Journal's own evidence.
    const flagged = { ...PASSED, recoveryEvidence: { status: 'recoveryRequired', required: true } };
    assert.equal(view(flagged).title, `${OUTCOME}Recovery`);
  });

  it('reads a run Fabricate closed as closed', () => {
    assert.equal(view({ ...FAILED, status: 'cancelled' }).title, `${OUTCOME}Closed`);
  });

  it('says why a failure failed, the cause alone', () => {
    // Break: read the Journal's sentence, and the card says its effects are shown below.
    assert.equal(view(FAILED).message, `${OUTCOME}Cause.Check{"outcome":"","event":""}`);
    assert.equal(
      view(EVENT_FAILED).message,
      `${OUTCOME}Cause.Event{"outcome":"","event":"Rockfall"}`
    );
  });
});

describe('why a d100 attempt failed', () => {
  // The Journal's own cause codes (`gatheringRunFacts`), set on a real failed row.
  const because = (cause) =>
    view({ ...FAILED, gatheringFacts: { ...FAILED.gatheringFacts, cause } }).message;
  const CHAT = 'FABRICATE.Chat.GatherReason.';

  it('says a natural 1 failed it', () => {
    // Break: leave the code out, and the card says it failed with no reason.
    assert.match(
      because({ code: 'd100Natural1', face: 1 }),
      /^FABRICATE\.Chat\.GatherReason\.D100Natural1/
    );
    // Break: need the face for every code, and a record without one says nothing.
    assert.match(because({ code: 'd100Natural1' }), /D100Natural1/);
  });

  it('says the face was below the limit, with both numbers', () => {
    // Break: pass no numbers, and the sentence holds empty slots.
    assert.equal(
      because({ code: 'd100Below', face: 12, below: 20 }),
      `${CHAT}D100Below{"face":12,"below":20}`
    );
  });

  it('says which face a trigger failed it on, and keeps the plain sentence with no face', () => {
    // Break: read it as the Journal's cause alone, which leaves a trigger's face unsaid.
    assert.equal(
      because({ code: 'trigger', face: 13 }),
      `${CHAT}D100Trigger{"face":13,"below":""}`
    );
    assert.match(because({ code: 'trigger' }), /Outcome\.Cause\.Trigger/);
  });
});

describe("a blind attempt's place", () => {
  it('names the place of a blind attempt at every phase, and never for an ordinary one', () => {
    // Break: leave the place out, and the card reads as the selected task's.
    const at = (state) =>
      gatheringOutcomeView({ place: 'Shadow Thicket', ...state }, { localize, readyAt }).place;
    assert.equal(at({ phase: 'busy', blind: true }), 'Shadow Thicket');
    assert.equal(at({ phase: 'lost', blind: true }), 'Shadow Thicket');
    assert.equal(at({ phase: 'found', run: BLIND, blind: true }), 'Shadow Thicket');
    assert.equal(at({ phase: 'found', run: PASSED, blind: false }), undefined);
  });
});

describe('a timed run', () => {
  it('heads Ready to finish once its time has come, unless it is paused', () => {
    // Break: keep the Ready at head, and it names a moment that has passed.
    const at = TIMED.timeGate.availableAt;
    const head = (now, fields = {}) =>
      gatheringOutcomeView(
        { phase: 'found', run: { ...TIMED, ...fields }, now },
        { localize, readyAt }
      );
    assert.match(head(at - 1).title, /ReadyAt/);
    assert.equal(head(at).title, 'FABRICATE.App.Journal.Countdown.ReadyToFinish');
    assert.equal(head(at).verdict, 'waiting', 'it is still unfinished');
    assert.match(head(at, { derivedStatus: 'paused' }).title, /ReadyAt/);
    // A run with no ready time is never ready by reading the missing time as zero.
    assert.doesNotMatch(head(at, { timeGate: null }).title, /ReadyToFinish/);
  });

  it('heads with when it is ready, and is not hidden', () => {
    // Break: treat a running run as finished, and it reads Nothing; or keep the row, and the time
    // is said twice.
    const shown = view(TIMED);
    assert.equal(shown.verdict, 'waiting');
    assert.equal(shown.title, `${OUTCOME}ReadyAt{"time":"at:${TIMED.timeGate.availableAt}"}`);
    assert.equal(shown.hidden, false);
  });

  it('heads In progress where the world clock cannot say when', () => {
    const shown = gatheringOutcomeView({ phase: 'found', run: TIMED }, { localize });
    assert.equal(shown.title, `${OUTCOME}Waiting`);
  });
});

describe('the roll', () => {
  it("states a d100 attempt's one shared roll", () => {
    // Break: read the roll from a Simple check's text, and the d100 roll is lost.
    assert.equal(view(D100).roll, 97);
  });

  it('states no single roll where each drop rolled its own', () => {
    const yielded = { ...D100.gatheringYield, rollModel: 'perRow' };
    assert.equal(view({ ...D100, gatheringYield: yielded }).roll, null);
  });

  it('marks the Routed tier the record says the roll reached, an event failure included', () => {
    // Break: mark the first success tier, or nothing on a failure, and the reached tier is wrong.
    assert.equal(view(ROUTED).reachedId, ROUTED.gatheringFacts.outcomeId);
    assert.equal(view(ROUTED_EVENT).reachedId, ROUTED_EVENT.gatheringFacts.outcomeId);
  });

  it("marks a Simple check's pass or fail by its recorded result", () => {
    assert.equal(view(PASSED).reachedId, 'pass');
    assert.equal(view(FAILED).reachedId, 'fail');
  });

  it('marks the pass tier for a passed check an event then failed, never the fail tier', () => {
    // Break: read the tier from the run's status, and "Your roll" lands on the fail tier.
    assert.equal(EVENT_FAILED.status, 'failed');
    assert.equal(view(EVENT_FAILED).reachedId, 'pass');
  });

  it('marks nothing where the record does not say how the check went', () => {
    const facts = { ...EVENT_FAILED.gatheringFacts, checkPassed: null };
    assert.equal(view({ ...EVENT_FAILED, gatheringFacts: facts }).reachedId, null);
  });

  it('marks every result for an unrolled Simple success', () => {
    // Break: mark nothing without a roll, and the unrolled ladder shows no reached tier.
    const unrolled = { ...PASSED.gatheringYield, rolled: false };
    assert.equal(view({ ...PASSED, gatheringYield: unrolled }).reachedId, 'every');
  });
});

describe('the facts', () => {
  it('states what was spent and the events that fired', () => {
    // Break: drop either line, and its fact is not stated.
    const shown = view(EVENT_FAILED);
    assert.equal(
      shown.spent,
      'FABRICATE.App.Journal.History.SpentStamina{"n":3} · FABRICATE.App.Journal.History.SpentNode'
    );
    assert.equal(shown.events, 'Rockfall');
  });

  it('names only a tool that broke', () => {
    // Break: name every tool the record lists, and an unbroken one is said to have broken.
    const tools = [tool('Pick', true), tool('Whole', false)];
    const shown = view({ ...FAILED, gatheringFacts: { ...FAILED.gatheringFacts, tools } });
    assert.equal(shown.broken, 'Pick');
  });

  it("gives each award step the Journal's state word", () => {
    // Break: key the states by name, and the inspector's steps find none.
    const states = view(STEPS).stepStates;
    assert.deepEqual(
      Object.keys(states),
      STEPS.gatheringFacts.steps.map((step) => step.id)
    );
  });
});

describe('each guard that hides facts', () => {
  it('a withheld record keeps its verdict only', () => {
    // Break: drop the `redacted` test, and the withheld run's facts are drawn. The Journal sets
    // `redacted` on a record it withholds; it is set on a real row here.
    const shown = view({ ...PASSED, redacted: true });
    assert.equal(shown.hidden, true);
    assert.equal(shown.title, `${OUTCOME}Succeeded`);
    assert.equal(namesFacts(shown), false);
  });

  it('a run that started blind, whose facts the Journal withholds, names none', () => {
    // Break: hide only a `redacted` run, and the blind run's awards and roll are drawn.
    assert.equal(BLIND.gatheringFacts, null, 'the Journal withholds them');
    const shown = view(BLIND);
    assert.equal(shown.hidden, true);
    assert.equal(shown.title, `${OUTCOME}Succeeded`);
    assert.equal(namesFacts(shown), false);
  });

  it('a failed run with its facts withheld keeps its verdict and names no cause', () => {
    // Break: read the cause before the guard, and the hidden failure says why.
    const shown = view({ ...FAILED, gatheringFacts: null });
    assert.equal(shown.title, `${OUTCOME}Failed`);
    assert.equal(namesFacts(shown), false);
  });

  it('a wait that ran out says the result is not here yet, and names nothing else', () => {
    // Break: draw the lost card with no words, and it is an empty box beside a button.
    const shown = view(null, 'lost');
    assert.equal(shown.title, `${OUTCOME}Lost`);
    assert.equal(shown.message, `${OUTCOME}LostLine`);
    assert.equal(shown.icon, 'fas fa-circle-info');
  });

  it('a busy attempt names nothing yet', () => {
    const shown = view(null, 'busy');
    assert.equal(shown.title, `${OUTCOME}Busy`);
    assert.equal(namesFacts(shown), false);
  });
});
