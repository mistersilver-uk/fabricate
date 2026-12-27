/**
 * A Progressive task's try-out roll, read for the rail: each step's state from the engine's own
 * award report, what each of a step's complications does on that roll as the shared planner plans
 * it, an attempt an event failed, a refused one, and why nothing can be rolled before a roll.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  progressiveAwardNote,
  progressiveBlocked,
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
    assert.equal(
      reading.note,
      `${KEY}ProgressiveGrantedCount|${JSON.stringify({ granted: 2, steps: 3 })}`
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

  it('fires nothing while the system turns component complications off', () => {
    const reading = read(answer(META), { complicationsOn: false });
    assert.ok(
      reading.steps.every((step) => step.complications.every((entry) => entry.state === 'clear'))
    );
  });

  it('reads a refused roll that still drew a total, naming the step with no DC', () => {
    const components = [{ ...COMPONENTS[0], difficulty: null }, ...COMPONENTS.slice(1)];
    const result = {
      refusal: 'task-misconfigured-outcome',
      outcome: { status: 'misconfigured' },
      check: { value: 9, data: { total: 9 } },
      message: 'Progressive gathering result references a component without valid difficulty',
    };
    const reading = read(result, { components });
    assert.equal(reading.chip.state, 'refused');
    assert.deepEqual(statesOf(reading), [null, null, null]);
    assert.equal(reading.total, null, 'no cut on a refused roll');
    assert.equal(
      reading.note,
      `${KEY}ProgressiveNoDc|${JSON.stringify({ name: 'Balehound Hide' })}`
    );
  });

  it("leaves a start refusal, and a roll with no total, to the shared roll's own words", () => {
    assert.equal(read({ refusal: 'start', message: 'x' }), null);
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
