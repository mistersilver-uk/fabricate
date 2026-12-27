/**
 * A d100 task's try-out roll, through the engine's own sandbox attempt of the unsaved draft: the
 * shared roll reads the attempt's one d100 face as its total, and the d100 reading says which
 * rules that face hit, which hits the Rewards rule kept, and why a failed attempt fails.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { runGatheringSandbox } from '../src/systems/gatheringSandboxAttempt.js';
import {
  d100AuthoredChances,
  d100TryReading,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringD100TryModel.js';
import {
  tryFormula,
  tryMaths,
  tryTotal,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskTryModel.js';

import { economyWorld, TASK_ID } from './helpers/gatheringEconomyWorld.js';
import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const text = (key, fallback, data) => (data ? `${key}|${JSON.stringify(data)}` : key);
const COMPONENTS = [{ id: 'comp-ore', name: 'Silver Ore' }];

let restore = null;
afterEach(() => {
  restore?.();
  restore = null;
});

const rule = (id, dropRate) => ({
  id,
  componentId: 'comp-ore',
  quantity: 1,
  dropRate,
  enabled: true,
});

/**
 * A d100 economy world whose attempts roll `rolls` in turn, its check over `check`, its stored
 * rules `rules`; `roll(rows, extra)` rolls the stored task as a draft holding `rows`.
 */
function d100World({ rolls, check = {}, rules = null }) {
  restore = installTriggerGlobals().restore;
  const economy = economyWorld({ rolls, check });
  const { engine, actor } = economy.world;
  const system = structuredClone(economy.world.systems[0]);
  const library = economy.world.settings.get(SETTING_KEYS.GATHERING_CONFIG);
  if (rules) library.systems[system.id].rules = rules;
  const stored = library.systems[system.id].tasks.find((task) => task.id === TASK_ID);
  const state = () => JSON.stringify([[...economy.world.settings.entries()], actor.flags]);
  const before = state();
  const roll = async (rows, extra = {}) => {
    const draft = { ...structuredClone(stored), dropRows: rows, ...extra };
    const result = await runGatheringSandbox(engine, {
      system,
      taskId: TASK_ID,
      mode: 'd100',
      actor,
      draft,
    });
    return { draft, result };
  };
  return { system, roll, unchanged: () => state() === before };
}

const read = (world, result) =>
  d100TryReading({ system: world.system, result, components: COMPONENTS, text });
const verdicts = (reading) => reading.rules.map((entry) => [entry.id, entry.verdict, entry.needs]);

describe('the shared roll reads a d100 face', () => {
  it('takes the one face as the total, and says it is read by every rule', async () => {
    const world = d100World({ rolls: [63] });
    const { result } = await world.roll([rule('a', 40), rule('b', 10)]);
    assert.equal(result.refusal, undefined, JSON.stringify(result.message ?? null));
    assert.equal(tryTotal(result), 63, 'the attempt rolled 63 on its one d100');
    assert.equal(tryFormula(world.system, 'd100'), '1d100');
    assert.equal(tryMaths(result, 'Krusk', text), `${KEY}MathsD100|{"face":63}`);
    assert.ok(world.unchanged(), 'nothing is written');
  });

  it('has no total when no rule is thrown, so no face was drawn', () => {
    const result = {
      outcome: { status: 'succeeded', checkResult: { provider: 'd100', roll: null } },
    };
    assert.ok(tryTotal(result) === null);
    assert.equal(tryMaths(result, '', text), '');
  });
});

describe("the d100 reading of the engine's answer", () => {
  it('names the rules the face hit and the one granted, each with the face it needs', async () => {
    const world = d100World({ rolls: [63] });
    const { result } = await world.roll([rule('a', 40), rule('b', 10)]);
    const reading = read(world, result);
    assert.deepEqual(reading.chip, { label: `${KEY}Granted`, tone: 'positive', state: 'granted' });
    assert.deepEqual(verdicts(reading), [
      ['a:0', 'granted', 61],
      ['b:1', 'missed', 91],
    ]);
    assert.deepEqual(
      reading.rules.map((entry) => [entry.name, entry.percent]),
      [
        ['Silver Ore', 40],
        ['Silver Ore', 10],
      ]
    );
    assert.equal(reading.note, '', 'every hit was kept');
  });

  it('tells a hit the Rewards rule did not keep apart from the one it granted', async () => {
    const world = d100World({ rolls: [63], rules: { rewardSelectionMode: 'highestRankedDrop' } });
    const { result } = await world.roll([rule('a', 90), rule('b', 50)]);
    const reading = read(world, result);
    assert.deepEqual(verdicts(reading), [
      ['a:0', 'granted', 11],
      ['b:1', 'unkept', 51],
    ]);
    assert.equal([reading.hits, reading.granted].join(','), '2,1');
    assert.equal(reading.note, `${KEY}D100Unkept|{"hits":2,"granted":1}`);
  });

  it('reads Nothing when the face hits no rule', async () => {
    const world = d100World({ rolls: [20] });
    const { result } = await world.roll([rule('a', 40)]);
    const reading = read(world, result);
    assert.equal(reading.chip.state, 'nothing');
    assert.equal(reading.note, `${KEY}D100NoHit`);
  });

  it('says a natural 1 failed the attempt, reads no rule, and what a failure awards', async () => {
    const world = d100World({ rolls: [1], check: { d100: { failureRule: 'natural1' } } });
    const { result } = await world.roll([rule('a', 100)]);
    const reading = read(world, result);
    assert.equal(reading.chip.state, 'failed');
    assert.ok(
      reading.rules.every((entry) => entry.verdict === null),
      'no rule is read'
    );
    assert.equal(reading.note, `${KEY}D100FailedNatural1 ${KEY}D100FailedNothing`);
  });

  it('names the trigger that failed the attempt by its condition', async () => {
    const trigger = {
      id: 'trigger-high',
      condition: { type: 'd100Face', operator: '>=', value: 50 },
      outcome: 'failure',
    };
    const check = { d100: { checkBreakage: { triggers: [trigger] } } };
    const world = d100World({ rolls: [63], check });
    const { result } = await world.roll([rule('a', 100)]);
    const reading = read(world, result);
    assert.equal(reading.chip.state, 'failed');
    assert.match(
      reading.note,
      new RegExp(String.raw`^${KEY}D100FailedTrigger\|\{"condition":"FABRICATE`)
    );
  });

  it("reads a fired trigger's shift in the face a rule hits on, never in its chance", async () => {
    const trigger = {
      id: 'trigger-lucky',
      condition: { type: 'd100Face', operator: '>=', value: 1 },
      dropChanceShift: 30,
    };
    const check = { d100: { checkBreakage: { triggers: [trigger] } } };
    const world = d100World({ rolls: [40], check });
    const { result } = await world.roll([rule('a', 40)]);
    const reading = read(world, result);
    assert.deepEqual(verdicts(reading), [['a:0', 'granted', 31]]);
    assert.equal(reading.rules[0].percent, 40, "the character's chance, without the roll's shift");
    assert.equal(reading.note, `${KEY}D100Shift|{"shift":"+30"}`);
  });

  it("names the Failure set's components where the engine awards it", async () => {
    const check = { failureResultPolicy: 'always', d100: { failureRule: 'natural1' } };
    const world = d100World({ rolls: [1], check });
    const failure = {
      id: 'lost',
      role: 'failure',
      name: 'Failure',
      results: [{ id: 'scrap', componentId: 'comp-ore', quantity: 1 }],
    };
    const { result } = await world.roll([rule('a', 100)], { resultGroups: [failure] });
    assert.equal(result.awards, true, 'the engine awards the Failure set');
    const reading = read(world, result);
    assert.equal(
      reading.note,
      `${KEY}D100FailedNatural1 ${KEY}D100FailedAwards|{"names":"Silver Ore"}`
    );
  });

  it('never reads Granted without the engine saying the attempt awards', async () => {
    const world = d100World({ rolls: [63] });
    const { result } = await world.roll([rule('a', 40)]);
    const reading = read(world, { ...result, awards: false });
    assert.equal(reading.chip.state, 'nothing');
    assert.deepEqual(verdicts(reading), [['a:0', 'unkept', 61]]);
  });
});

describe("a d100 draft's authored chances", () => {
  it('lists each enabled rule at its own chance, capped by the failure rule', () => {
    const system = { gatheringCraftingCheck: { d100: { failureRule: 'natural1' } } };
    const task = { dropRows: [rule('a', 100), { ...rule('b', 30), enabled: false }, rule('c', 5)] };
    assert.deepEqual(d100AuthoredChances({ task, system, components: COMPONENTS }), [
      { id: 'a:0', name: 'Silver Ore', percent: 99, capped: true, needs: null, verdict: null },
      { id: 'c:1', name: 'Silver Ore', percent: 5, capped: false, needs: null, verdict: null },
    ]);
  });
});
