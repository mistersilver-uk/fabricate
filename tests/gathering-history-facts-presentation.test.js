/**
 * `presentGatheringFacts` and `gatheringCauseText`, the Journal's words for a finished gathering
 * run's facts. The localizer answers each key with its data, so every assertion reads a key.
 * Each test names the break that must fail it.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  gatheringCauseText,
  presentGatheringFacts,
  STEP_STATES,
} from '../src/ui/svelte/apps/journal/gatheringHistoryFacts.js';

const HISTORY = 'FABRICATE.App.Journal.History';
const localize = (key, data) => (data ? `${key}${JSON.stringify(data)}` : key);
const facts = (fields) =>
  presentGatheringFacts(
    { spent: null, usedUp: [], tools: [], events: [], steps: [], ...fields },
    localize
  );

describe('the steps', () => {
  it('reads four states as four different words, in the order recorded', () => {
    // Break: read every step as Reached, and the four words collapse to one.
    const states = ['reached', 'partial', 'skipped', 'notReached'];
    const steps = states.map((state, index) => ({ id: `s${index}`, name: `Step ${index}`, state }));
    assert.deepEqual(
      facts({ steps }).steps.map((step) => step.stateLabel),
      states.map((state) => STEP_STATES[state].key)
    );
  });

  it('reads an unknown state as Not reached', () => {
    const [step] = facts({ steps: [{ id: 's', name: 'Step', state: 'mystery' }] }).steps;
    assert.equal(step.stateLabel, STEP_STATES.notReached.key);
  });

  it('gives a step without an id its place as its key, and keeps a recorded id', () => {
    // Break: key every step by its place, and a recorded id is lost.
    const steps = facts({
      steps: [
        { id: null, name: 'A', state: 'reached' },
        { id: 'kept', name: 'B', state: 'reached' },
      ],
    }).steps;
    assert.deepEqual(
      steps.map((step) => step.id),
      ['step-0', 'kept']
    );
  });

  it("names a deleted component's step with the Journal's unknown-material name", () => {
    // Break: pass the null name through, and the step's row draws a blank.
    const [step] = facts({ steps: [{ id: 's', name: null, state: 'reached' }] }).steps;
    assert.equal(step.name, `${HISTORY}.UnknownMaterial`);
  });

  it('says no step was awarded when an event or a tool voided the award, in one sentence', () => {
    // Break: drop the note, and a voided award draws an empty steps heading.
    assert.equal(facts({ voidedBy: 'event' }).stepsNote, `${HISTORY}.NoStepAwarded`);
    assert.equal(facts({ voidedBy: 'tool' }).stepsNote, `${HISTORY}.NoStepAwarded`);
    assert.equal(facts({}).stepsNote, '');
  });
});

describe('events and tools', () => {
  it('names a nameless event as not recorded', () => {
    // Break: pass the blank name through, and the event's row draws nothing.
    const [event] = facts({ events: [{ id: 'e' }] }).events;
    assert.equal(event.name, `${HISTORY}.NotRecorded`);
  });

  it('marks a broken tool Broken and leaves an unbroken one bare', () => {
    // Break: drop the broken evidence, and the broken tool reads like the other.
    const tools = facts({
      tools: [
        { name: 'Pick', quantity: 1, broken: true },
        { name: 'Sickle', quantity: 1, broken: false },
      ],
    }).tools;
    assert.deepEqual(
      tools.map((tool) => tool.evidence),
      [`${HISTORY}.ToolBroken`, '']
    );
    // Break: wrap no card's name, and the broken tool's long name is cut short beside "Broken".
    assert.deepEqual(
      tools.map((tool) => tool.wrapName),
      [true, false]
    );
  });
});

describe('the cause sentence', () => {
  const original = globalThis.game;
  afterEach(() => {
    Reflect.set(globalThis, 'game', original);
  });

  it('leaves a trigger on a d100 face to the sentence failedBy already reads', () => {
    // Break: answer the trigger sentence whatever its face, and the d100 rule reads twice.
    assert.equal(gatheringCauseText({ code: 'trigger', face: 1 }, localize), '');
    assert.equal(
      gatheringCauseText({ code: 'trigger', face: null }, localize),
      `${HISTORY}.FailedTrigger{"outcome":"","event":""}`
    );
  });

  it("joins two events with the world language's list, not a comma", () => {
    // Break: join with ', ', and the list ignores the language's "and".
    Reflect.set(globalThis, 'game', {
      i18n: { getListFormatter: () => ({ format: (values) => `LIST(${values.join('|')})` }) },
    });
    const text = gatheringCauseText({ code: 'event', events: ['Rockfall', 'Flood'] }, localize);
    assert.equal(text, `${HISTORY}.FailedEvent{"outcome":"","event":"LIST(Rockfall|Flood)"}`);
  });
});
