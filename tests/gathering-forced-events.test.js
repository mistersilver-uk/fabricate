/**
 * A fired gathering trigger's `forceEventId` adds its event to the attempt after the outcome, in
 * every mode, outside the event limit and the chance roll, once, and only when the run's own event
 * set holds it enabled with its weather and time met. The event rule then reads every event.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  withoutForcedMarks,
  withVisibleForcedMarks,
} from '../src/systems/gatheringEventVisibility.js';
import {
  forceEvents,
  resolveOutcomeEvents,
  withForcedEvents,
} from '../src/systems/gatheringOutcomeEvents.js';
import { terminalTriggerEffects } from '../src/systems/gatheringTriggerEffects.js';

import { economyWorld } from './helpers/gatheringEconomyWorld.js';

const QUAKE = { id: 'event-quake', name: 'Quake', dropRate: 0, enabled: true };
const ROCKFALL = { id: 'event-rockfall', name: 'Rockfall', dropRate: 100, enabled: true };
const ALWAYS = { type: 'rollTotal', operator: '>=', value: 1 };
const forcing = (eventId, id = `force-${eventId}`) => ({
  id,
  condition: ALWAYS,
  outcome: 'none',
  breakTools: false,
  forceEventId: eventId,
});

/** One passing attempt with `triggers` and the library `events`, the place patched by `place`. */
async function forcedAttempt({
  events: library = [QUAKE],
  triggers = [forcing(QUAKE.id)],
  place,
  ...options
}) {
  const economy = economyWorld({ passes: true, events: library, triggers, ...options });
  Object.assign(economy.world.environments[0], place);
  const started = await economy.start();
  const result = await economy.execute(started);
  // The run's stored record keeps the marks a player's response drops.
  const [record] = economy.world.actor.flags.fabricate.gatheringRuns.history;
  const events = record.checkResult?.events ?? [];
  return { economy, result, events, forced: events.filter((event) => event.forced) };
}

for (const mode of ['simple', 'routed', 'progressive']) {
  test(`${mode}: a fired trigger forces its event past a 0% chance`, async () => {
    const { result, forced } = await forcedAttempt({ mode });
    assert.equal(result.run.status, 'succeeded');
    assert.deepEqual(
      forced.map(({ id, rank, dropped, roll }) => ({ id, rank, dropped, roll })),
      [{ id: QUAKE.id, rank: 0, dropped: true, roll: null }]
    );
  });
}

test('two triggers forcing one event, and an event already rolled, add nothing twice', async () => {
  const { events } = await forcedAttempt({
    events: [ROCKFALL, QUAKE],
    triggers: [forcing(QUAKE.id), forcing(QUAKE.id, 'again'), forcing(ROCKFALL.id)],
  });
  assert.deepEqual(
    events.map(({ id, forced = false }) => [id, forced]),
    [
      [ROCKFALL.id, false],
      [QUAKE.id, true],
    ]
  );
});

test('a forced event sits outside the event limit', async () => {
  const { events } = await forcedAttempt({
    events: [ROCKFALL, QUAKE],
    place: { eventSelectionMode: 'limit', eventLimit: 1 },
  });
  assert.deepEqual(
    events.map(({ id }) => id),
    [ROCKFALL.id, QUAKE.id]
  );
});

test('failureWithEvent fails a passing attempt on a forced event', async () => {
  const { result, forced } = await forcedAttempt({ eventPolicy: 'failureWithEvent' });
  assert.equal(forced.length, 1);
  assert.equal(result.run.status, 'failed');
  assert.equal(result.checkResult.eventPolicy, 'failureWithEvent');
});

for (const [title, events, place] of [
  ['a disabled event', [{ ...QUAKE, enabled: false }], {}],
  ['an event the place excludes', [QUAKE], { disabledEventIds: [QUAKE.id] }],
  [
    'an event whose biome the place lacks',
    [{ ...QUAKE, biomes: ['tundra'] }],
    { forcedEventIds: [] },
  ],
  [
    'an event above the danger the place reaches',
    [{ ...QUAKE, dangerTags: ['deadly'] }],
    { forcedEventIds: [], dangerLevel: 'safe' },
  ],
  ['an event whose weather is unmet', [{ ...QUAKE, weather: ['storm'] }], {}],
  ['an event whose time of day is unmet', [{ ...QUAKE, timeOfDay: ['midnight'] }], {}],
]) {
  test(`${title} is never forced`, async () => {
    const { result, forced } = await forcedAttempt({ events, place });
    assert.deepEqual(forced, []);
    assert.equal(result.run.status, 'succeeded');
  });
}

test('a switched-off weather or time kind no longer holds a forced event back', async () => {
  const events = [{ ...QUAKE, weather: ['storm'], timeOfDay: ['midnight'] }];
  const conditions = { weather: { enabled: false }, timeOfDay: { enabled: false } };
  const { forced } = await forcedAttempt({ events, conditions });
  assert.deepEqual(
    forced.map(({ id }) => id),
    [QUAKE.id]
  );
});

test('an id naming no event forces nothing and throws nothing', async () => {
  const { forced } = await forcedAttempt({ triggers: [forcing('event-gone')] });
  assert.deepEqual(forced, []);
});

test('a d100 outcome takes the same final step', () => {
  const environment = { events: [ROCKFALL, QUAKE], rules: { eventPolicy: 'failureWithEvent' } };
  const outcome = { status: 'succeeded', checkResult: { events: [] } };
  const task = { resolutionMode: 'd100' };
  const triggerEffects = { forceEventIds: [QUAKE.id] };
  const next = withForcedEvents({ task, environment, outcome, triggerEffects });
  assert.equal(next.status, 'failed');
  assert.deepEqual(
    next.checkResult.events.map(({ id, rank }) => [id, rank]),
    [[QUAKE.id, 1]]
  );
  assert.equal(next.checkResult.eventPolicy, 'failureWithEvent', 'the rule it read is recorded');
  assert.equal(withForcedEvents({ task, environment, outcome, triggerEffects: {} }), outcome);
});

test('a legacy unversioned run forces nothing', () => {
  const system = {
    gatheringCraftingCheck: {
      simple: { rollFormula: '1d20', checkBreakage: { triggers: [forcing(QUAKE.id)] } },
    },
  };
  const task = { checkEnabled: true, resolutionMode: 'simple' };
  const outcome = {
    status: 'succeeded',
    checkResult: { success: true, value: 18, engineEvaluated: true, data: { total: 18 } },
  };
  const environment = { events: [QUAKE] };
  const effects = (versionedContext) =>
    terminalTriggerEffects({ system, task, outcome, versionedContext });
  assert.deepEqual(effects({}).forceEventIds, [QUAKE.id], 'a versioned run forces it');
  const legacy = withForcedEvents({ task, environment, outcome, triggerEffects: effects(null) });
  assert.equal(legacy, outcome);
  assert.deepEqual(forceEvents({ environment, forceEventIds: [] }), []);
});

test('forceEvents skips a disabled or gated event even in a set that holds it', () => {
  const environment = {
    conditions: { weather: 'clear' },
    events: [
      { ...QUAKE, enabled: false },
      { ...ROCKFALL, weather: ['storm'] },
    ],
  };
  const forceEventIds = [QUAKE.id, ROCKFALL.id];
  assert.deepEqual(forceEvents({ environment, forceEventIds }), []);
  const open = { ...environment, conditions: { weather: 'storm' } };
  assert.deepEqual(
    forceEvents({ environment: open, forceEventIds }).map(({ id, rank }) => [id, rank]),
    [[ROCKFALL.id, 0]],
    'ranked among the enabled, open events, as a rolled one is'
  );
});

test("a GM's view keeps a forced event's marks and a player's view drops them", () => {
  const rolled = { id: ROCKFALL.id, roll: 90, dropped: true };
  const forced = { id: QUAKE.id, rank: 1, forced: true, dropped: true, roll: null };
  const checkResult = { events: [rolled, forced] };
  assert.equal(withVisibleForcedMarks(checkResult, { isGM: true }), checkResult);
  assert.deepEqual(withVisibleForcedMarks(checkResult, { isGM: false }).events, [
    rolled,
    { id: QUAKE.id, rank: 1, dropped: true },
  ]);
  assert.equal(withoutForcedMarks({ events: [rolled] }).events[0], rolled, 'nothing to drop');
});

test("a forced event is a copy, never the run set's own record", () => {
  const environment = { events: [{ ...QUAKE, weather: [] }] };
  const [forced] = forceEvents({ environment, forceEventIds: [QUAKE.id] });
  forced.weather.push('storm');
  assert.deepEqual(environment.events[0].weather, []);
});

const stubbed = (resolved) => ({ resolveEnvironmentalEvents: async () => resolved });
const passed = { status: 'succeeded', checkResult: { success: true, events: [] } };

test('the ordinary roll fails the outcome by its own event rule, and reports a bad reference', async () => {
  const failed = await resolveOutcomeEvents(
    stubbed({ status: 'failed', events: [ROCKFALL], eventPolicy: 'failureWithEvent' }),
    { outcome: passed }
  );
  assert.equal(failed.status, 'failed');
  assert.deepEqual(failed.checkResult.events, [ROCKFALL]);
  const broken = await resolveOutcomeEvents(
    stubbed({ status: 'misconfigured', diagnostics: [{ code: 'x' }] }),
    { outcome: passed }
  );
  assert.equal(broken.status, 'misconfigured');
  assert.equal(broken.code, 'CHARACTER_MODIFIER_MISCONFIGURED');
});

test('a rolled event fails the attempt under failureWithEvent when nothing is forced', async () => {
  const { result, forced } = await forcedAttempt({
    events: [ROCKFALL],
    triggers: [forcing('event-gone')],
    eventPolicy: 'failureWithEvent',
  });
  assert.deepEqual(forced, []);
  assert.equal(result.run.status, 'failed');
});

test('a forced failure settles the failure stamina and node policy as any failure', async () => {
  const { economy, result } = await forcedAttempt({
    eventPolicy: 'failureWithEvent',
    policy: { failureStamina: 'none', failureDepletesNode: false },
  });
  assert.equal(result.run.status, 'failed');
  assert.equal(economy.stamina().current, economy.stamina().max, 'the whole charge came back');
  assert.equal(economy.node().current, economy.node().max, 'and the node unit');
});
