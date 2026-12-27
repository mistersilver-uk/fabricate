/**
 * A Progressive task's try-out roll, read for the rail: each step's state from the engine's own
 * award report, what each of a step's complications does on that roll as the shared planner plans
 * it with the trigger sentence the component's editor reads, an attempt an event failed, the
 * rules' complications switch, what the note and the live region say, and why nothing can be
 * rolled before a roll.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { complicationSummary } from '../src/ui/model/complicationSummary.js';
import {
  progressiveAwardNote,
  progressiveBlocked,
  progressiveComplicationsOff,
  progressiveSteps,
  progressiveTryReading,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringProgressiveTryModel.js';
import { tryMaths } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskTryModel.js';
import { planComplications } from '../src/utils/complicationPlan.js';

import { authoredComplication } from './helpers/complicationFixtures.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const text = (key, fallback, data) => (data ? `${key}|${JSON.stringify(data)}` : key);

const awarded = authoredComplication({
  id: 'on-award',
  name: 'Spoiled',
  when: { stageAwarded: true },
  activity: 'gathering',
});
const missed = authoredComplication({
  id: 'on-miss',
  name: 'Lost',
  when: { stageMissed: true },
  activity: 'gathering',
});
const dice = authoredComplication({
  id: 'by-dice',
  name: 'Wrong root',
  when: {},
  activity: 'gathering',
  rollCondition: { enabled: true, expr: '1d20', cmp: 'lt', value: '10' },
});
const triggered = authoredComplication({
  id: 'on-trigger',
  name: 'Snapped',
  when: { checkTrigger: 'trig-low' },
  activity: 'gathering',
});
const crafting = authoredComplication({
  id: 'crafting-only',
  when: { stageAwarded: true },
  activity: 'crafting',
});
const COMPONENTS = [
  { id: 'hide', name: 'Balehound Hide', difficulty: 5, complications: [awarded, missed, crafting] },
  { id: 'shard', name: 'Ashglass Shard', difficulty: 4, complications: [dice, triggered] },
  { id: 'root', name: 'Bitterroot', difficulty: 3, complications: [missed] },
];
const TASK = {
  resultGroups: [
    { id: 'f', role: 'failure', results: [{ id: 'nope', componentId: 'root' }] },
    {
      id: 'steps',
      results: [
        { id: 's1', componentId: 'hide' },
        { id: 's2', componentId: 'shard' },
        { id: 's3', componentId: 'root' },
      ],
    },
  ],
};
const system = (award = {}, triggers = []) => ({
  gatheringCraftingCheck: {
    progressive: { rollFormula: '1d20', ...award, checkBreakage: { triggers } },
  },
});
const answer = (meta, extra = {}) => ({
  outcome: { status: 'succeeded', checkResult: { value: 9, resolutionMeta: meta } },
  check: { value: 9, data: { total: 9 } },
  firedIds: [],
  ...extra,
});
const META = {
  awardedResultIds: ['s1', 's2'],
  remaining: 0,
  partialResultId: null,
  haltedResultId: 's3',
  skippedResultIds: [],
};
const read = (result, options = {}) =>
  progressiveTryReading({
    task: TASK,
    system: system(),
    components: COMPONENTS,
    result,
    text,
    ...options,
  });
const statesOf = (reading) => reading.steps.map((step) => step.state);
const complicationsOf = (reading) =>
  reading.steps.map((step) => step.complications.map((entry) => [entry.id, entry.state]));

describe("a Progressive task's steps before a roll", () => {
  it('lists the success set in authored order, with DC, threshold and gathering complications', () => {
    const steps = progressiveSteps({ task: TASK, system: system(), components: COMPONENTS });
    assert.deepEqual(
      steps.map((step) => [step.id, step.name, step.dc, step.threshold]),
      [
        ['s1', 'Balehound Hide', 5, 5],
        ['s2', 'Ashglass Shard', 4, 9],
        ['s3', 'Bitterroot', 3, 12],
      ]
    );
    assert.deepEqual(
      steps[0].complications.map((entry) => entry.id),
      ['on-award', 'on-miss'],
      'a crafting-only complication is left out'
    );
  });

  it("words each complication's trigger as the component's editor does, its check trigger named", () => {
    // The English fallbacks, filled, so a named trigger shows in the sentence.
    const english = (_key, fallback, data) =>
      String(fallback ?? '').replaceAll(/\{(\w+)\}/g, (whole, name) => data?.[name] ?? whole);
    const triggers = [{ id: 'trig-low', condition: { kind: 'natural', value: 1 } }];
    const shown = system({}, triggers);
    const steps = progressiveSteps({
      task: TASK,
      system: shown,
      components: COMPONENTS,
      text: english,
    });
    assert.equal(
      steps[0].complications[0].trigger,
      complicationSummary(awarded, { translate: english }),
      'a stage clause reads as the editor reads it'
    );
    const named = steps[1].complications.find((entry) => entry.id === 'on-trigger');
    const unnamed = complicationSummary(triggered, { translate: english });
    assert.notEqual(named.trigger, unnamed, `the trigger is named: ${named.trigger}`);
    assert.ok(named.trigger.startsWith('When '), named.trigger);
    const bare = progressiveSteps({ task: TASK, system: shown, components: COMPONENTS });
    assert.equal(bare[0].complications[0].trigger, '', 'with no translator, no sentence');
  });

  it('reads thresholds under the award card, as the award loop spends', () => {
    const steps = progressiveSteps({
      task: TASK,
      system: system({ awardMode: 'exceed' }),
      components: COMPONENTS,
    });
    assert.deepEqual(
      steps.map((step) => step.threshold),
      [6, 10, 13]
    );
  });

  it('says why nothing can be rolled: no step, or a step with no usable DC', () => {
    assert.equal(progressiveBlocked([], text), `${KEY}ProgressiveNoSteps`);
    const steps = progressiveSteps({
      task: TASK,
      system: system(),
      components: [{ ...COMPONENTS[0], difficulty: 0 }, ...COMPONENTS.slice(1)],
    });
    assert.deepEqual(
      [steps[0].threshold, steps[1].threshold],
      [null, 4],
      'the bad step has none, and the next is reached on its own'
    );
    assert.equal(
      progressiveBlocked(steps, text),
      `${KEY}ProgressiveNoDc|${JSON.stringify({ name: 'Balehound Hide' })}`
    );
    assert.equal(
      progressiveBlocked(
        progressiveSteps({ task: TASK, system: system(), components: COMPONENTS }),
        text
      ),
      ''
    );
  });

  it('says how the total is spent, per award card', () => {
    assert.equal(progressiveAwardNote(system(), text), `${KEY}ProgressiveAwardAll`);
    assert.equal(
      progressiveAwardNote(system({ awardStages: 'highest' }), text),
      `${KEY}ProgressiveAwardHighest`
    );
    assert.equal(
      progressiveAwardNote(system({ awardMode: 'partial', awardStages: 'highest' }), text),
      `${KEY}ProgressiveAwardPartial`,
      'a partial award grants every covered step, whatever the stages rule'
    );
  });
});

describe("a Progressive task's try-out roll", () => {
  it("reads each step's state and its complications from the engine's report", () => {
    const reading = read(answer(META));
    assert.deepEqual(statesOf(reading), ['granted', 'granted', 'notReached']);
    assert.deepEqual(reading.chip, { label: `${KEY}Granted`, tone: 'positive', state: 'granted' });
    assert.equal(reading.cut, 2);
    assert.equal(reading.total, 9);
    assert.deepEqual(complicationsOf(reading), [
      [
        ['on-award', 'fires'],
        ['on-miss', 'clear'],
      ],
      [
        ['by-dice', 'undecided'],
        ['on-trigger', 'clear'],
      ],
      [['on-miss', 'fires']],
    ]);
    assert.equal(reading.diceNote, `${KEY}ProgressiveDiceNote`);
    const note = `${KEY}ProgressiveGrantedCount|${JSON.stringify({ granted: 2, steps: 3 })}`;
    assert.equal(reading.note, note);
    assert.equal(
      reading.summary,
      [
        note,
        `${KEY}ProgressiveStoppedBefore|${JSON.stringify({ rank: 3, name: 'Bitterroot' })}`,
        `${KEY}ProgressiveComplicationCount|${JSON.stringify({ fires: 2, undecided: 1 })}`,
      ].join(' '),
      'the live region says the note, where the total stopped and what the complications do'
    );
  });

  it('fires a trigger complication only where the attempt matched its trigger', () => {
    const triggers = [{ id: 'trig-low', condition: {} }];
    const options = { system: system({}, triggers) };
    const off = read(answer(META), options);
    const on = read(answer(META, { firedIds: ['trig-low'] }), options);
    assert.equal(off.steps[1].complications[1].state, 'clear');
    assert.equal(on.steps[1].complications[1].state, 'fires');
  });

  it('reads a highest-only step as Skipped, and its complications as the planner plans them', () => {
    const meta = { ...META, awardedResultIds: ['s2'], metResultIds: ['s1'] };
    const reading = read(answer(meta));
    assert.deepEqual(statesOf(reading), ['skipped', 'granted', 'notReached']);
    // The engine's own planner decides what a met step fires, so the rail and an attempt agree.
    const plan = planComplications({
      activity: 'gathering',
      stages: [{ resultId: 's1', componentId: 'hide', complications: [awarded, missed] }],
      award: { awarded: ['s2'], metResults: ['s1'], haltedResult: 's3' },
    });
    const planned = new Set(plan.firings.map((entry) => entry.complicationId));
    assert.deepEqual(
      reading.steps[0].complications.map((entry) => entry.state),
      [awarded, missed].map((entry) => (planned.has(entry.id) ? 'fires' : 'clear'))
    );
    assert.ok(!planned.has('on-award'), 'no stage clause reads a met step');
  });

  it('reads Partial and a total that covers nothing', () => {
    const partial = read(answer({ ...META, partialResultId: 's2', haltedResultId: null }));
    assert.deepEqual(statesOf(partial), ['granted', 'partial', 'notReached']);
    assert.deepEqual([partial.granted, partial.partial], [1, 1], 'Partial is counted apart');
    assert.equal(
      partial.note,
      `${KEY}ProgressiveGrantedPartialCount|${JSON.stringify({ granted: 1, partial: 1, steps: 3 })}`
    );
    assert.equal(partial.chip.state, 'granted', 'a partial step is still an award');
    assert.ok(
      partial.summary.includes(`${KEY}ProgressiveRanOutOn|{"rank":2,`),
      `the total ran out on the partial step: ${partial.summary}`
    );
    const none = read(answer({ ...META, awardedResultIds: [], haltedResultId: 's1' }));
    assert.deepEqual(statesOf(none), ['notReached', 'notReached', 'notReached']);
    assert.equal(none.chip.state, 'nothing');
    assert.equal(none.cut, 0);
  });

  it('puts the cut under the last step when the total covers them all', () => {
    const all = read(
      answer({ ...META, awardedResultIds: ['s1', 's2', 's3'], haltedResultId: null })
    );
    assert.equal(all.cut, 3);
    assert.ok(all.summary.includes(`${KEY}ProgressiveCoveredAll`), all.summary);
  });

  it('reads an attempt an event failed: covered steps Reached, nothing granted, nothing fires', () => {
    const reading = read(answer({ ...META, voidedBy: 'event' }));
    assert.deepEqual(statesOf(reading), ['reached', 'reached', 'notReached']);
    assert.ok(!statesOf(reading).includes('granted'));
    assert.equal(reading.chip.state, 'failed');
    assert.equal(reading.note, `${KEY}ProgressiveVoided`);
    assert.ok(
      reading.steps.every((step) => step.complications.every((entry) => entry.state === 'clear'))
    );
  });

  it('reads no complication state while the system turns component complications off', () => {
    const reading = read(answer(META), { complicationsOn: false });
    assert.ok(
      reading.steps.every((step) => step.complications.every((entry) => entry.state === null)),
      'none is evaluated, so none reads Clear'
    );
    assert.ok(!reading.summary.includes('ProgressiveComplicationCount'), reading.summary);
    assert.equal(reading.diceNote, '');
    const voided = read(answer({ ...META, voidedBy: 'event' }), { complicationsOn: false });
    assert.ok(voided.steps.every((step) => step.complications.every((c) => c.state === null)));
  });

  it('says once that complications are off, only where a step has one', () => {
    const steps = progressiveSteps({ task: TASK, system: system(), components: COMPONENTS });
    assert.equal(
      progressiveComplicationsOff(steps, false, text),
      `${KEY}ProgressiveComplicationsOff`
    );
    assert.equal(progressiveComplicationsOff(steps, true, text), '');
    const bare = COMPONENTS.map((entry) => ({ ...entry, complications: [] }));
    const plain = progressiveSteps({ task: TASK, system: system(), components: bare });
    assert.equal(progressiveComplicationsOff(plain, false, text), '');
  });

  it("leaves a start refusal, and a roll with no total, to the shared roll's own words", () => {
    assert.equal(read({ refusal: 'start', message: 'x' }), null);
    // A step no total can spend is refused at start, so no answer with a total lacks a report.
    assert.equal(read({ ...answer(META), refusal: 'task-misconfigured-outcome' }), null);
    assert.equal(read(answer(undefined)), null);
    assert.equal(read(null), null);
    assert.equal(read({ outcome: {}, check: { data: {} } }), null);
  });
});

describe("a Progressive try-out roll's maths line", () => {
  it('names no DC, since each step reads its own', () => {
    const check = { value: 20, data: { total: 20, dc: 0, diceGroups: [{ sum: 20 }] } };
    const line = (mode) => tryMaths({ mode, check }, '', text);
    assert.equal(
      line('progressive'),
      `${KEY}MathsEnd|${JSON.stringify({ head: `${KEY}MathsDice|${JSON.stringify({ dice: 20 })}` })}`
    );
    assert.ok(line('routed').startsWith(`${KEY}MathsDc|`), 'a mode with a DC still names it');
  });
});

describe("a Progressive step's name", () => {
  it('carries its amount, worded as every rail words a result', () => {
    const task = {
      resultGroups: [{ id: 'g', results: [{ id: 's1', componentId: 'hide', quantity: 2 }] }],
    };
    const [step] = progressiveSteps({ task, system: system(), components: COMPONENTS, text });
    assert.equal(
      step.name,
      `${KEY}ResultAmount|${JSON.stringify({ amount: 2, name: 'Balehound Hide' })}`
    );
    const [plain] = progressiveSteps({ task, system: system(), components: COMPONENTS });
    assert.equal(plain.name, 'Balehound Hide');
  });
});
