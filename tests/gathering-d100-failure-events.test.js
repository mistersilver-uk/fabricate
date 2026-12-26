/**
 * A d100 task's failure ties on a real attempt: a failed versioned run forces its forced ties'
 * events and adds its chance ties to their events' chances under the Modifier mode. A run that
 * succeeds, fails only by its events, runs legacy or is not d100 never reads them. A player's
 * response keeps the events but drops each tie's marks; the stored record keeps them.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GATHERING_HOOKS } from '../src/config/hooks.js';
import { GatheringHookPublisher } from '../src/systems/GatheringHookPublisher.js';

import { recordingHooks } from './helpers/gatheringAttemptHarness.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  resolvedCheck,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const ITEMS = ['ore', 'scrap'];
const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const SOURCES = Object.fromEntries(
  ITEMS.map((id) => [uuidOf(id), compendiumSourceItem({ uuid: uuidOf(id), name: id, img: null })])
);
const WOLVES = { id: 'wolves', name: 'Wolves', dropRate: 0, enabled: true };
const FORCED = { eventId: 'wolves', mode: 'forced' };

/** A d100 task whose faces below `failureBelow` fail, tied to Wolves by `failureEvents`. */
function world({
  failureEvents = [FORCED],
  failureBelow = 60,
  events = [WOLVES],
  rules = {},
  timeRequirement = null,
  mode = 'd100',
} = {}) {
  const fixture = gatheringFixture({
    mode,
    components: ITEMS.map((id) => ({ id, name: id, img: null, registeredItemUuid: uuidOf(id) })),
    dropRows: [{ id: 'row-ore', componentId: 'ore', quantity: 1, dropRate: 100, enabled: true }],
    resultGroups: [
      ...(mode === 'routed' ? [{ id: 'yield', name: 'Yield', results: [] }] : []),
      {
        id: 'set-failure',
        name: 'Scraps',
        role: 'failure',
        results: [{ id: 'r-scrap', componentId: 'scrap', quantity: 2 }],
      },
    ],
    timeRequirement,
  });
  if (mode === 'd100') {
    fixture.system.gatheringCraftingCheck = {
      enabled: true,
      d100: { failureRule: 'threshold', failureBelow },
      failureResultPolicy: 'perRecord',
    };
  }
  fixture.task.failureEvents = failureEvents;
  fixture.environment.events = structuredClone(events);
  Object.assign(fixture.environment.rules, { eventSelectionMode: 'allDrops', ...rules });
  return fixture;
}

/** The answered d100 face, as the execution grant carries it. */
const answered = (face) => ({
  success: true,
  outcome: null,
  value: face,
  data: { d100: { roll: face, situationalBonus: 0 } },
  engineEvaluated: true,
});

async function attempt(fixture, { face = 50, versioned = true, ...options } = {}) {
  const result = await runRealGatheringAttempt({
    ...fixture,
    sources: SOURCES,
    versioned,
    rolls: [face, face, face],
    ...(versioned && { resolvedCheckResult: answered(face) }),
    ...options,
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  const events = result.record.checkResult?.events ?? [];
  return { result, events, ids: events.map((event) => event.id) };
}

describe('a failed d100 attempt reads its forced ties', () => {
  for (const [label, timeRequirement, options] of [
    ['at once', null, {}],
    ['after a wait', { minutes: 1 }, { matureWorldTime: 1000 }],
  ]) {
    it(`forces the tied event past its 0% chance, ${label}`, async () => {
      const { result, events } = await attempt(world({ timeRequirement }), options);
      assert.equal(result.record.status, 'failed');
      assert.deepEqual(
        events.map(({ id, forced, forcedBy }) => ({ id, forced, forcedBy })),
        [{ id: 'wolves', forced: true, forcedBy: 'failure' }]
      );
      assert.deepEqual(
        result.actor.items.map((item) => item.name),
        ['scrap'],
        'the Failure set still awards'
      );
    });
  }

  it('reads the ties a timed run started with, not an edit made while it waits', async () => {
    const { ids } = await attempt(world({ timeRequirement: { minutes: 1 } }), {
      matureWorldTime: 1000,
      beforeMature: ({ task }) => {
        task.failureEvents = [];
      },
    });
    assert.deepEqual(ids, ['wolves']);
  });

  it('reads them when a trigger fails the attempt the rule would pass', async () => {
    const fixture = world({ failureBelow: 2 });
    fixture.system.gatheringCraftingCheck.d100.checkBreakage = {
      triggers: [
        {
          id: 'trigger-50',
          condition: { type: 'd100Face', operator: '==', value: 50 },
          outcome: 'failure',
        },
      ],
    };
    const { result, ids } = await attempt(fixture);
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(ids, ['wolves']);
  });

  it("drops every tie's marks from the player's response and keeps them on the record", async () => {
    const { result } = await attempt(world());
    const [shown] = result.response.checkResult.events;
    assert.equal(shown.id, 'wolves');
    for (const mark of ['forced', 'forcedBy', 'roll']) {
      assert.equal(Object.hasOwn(shown, mark), false, `${mark} reached the response`);
    }
    assert.equal(result.record.checkResult.events[0].forcedBy, 'failure');
  });
});

describe('a tied event that is already happening', () => {
  const certain = { ...WOLVES, dropRate: 100 };

  it('happens once when its own chance fires it', async () => {
    const { ids, events } = await attempt(world({ events: [certain] }));
    assert.deepEqual(ids, ['wolves']);
    assert.equal(events[0].forced, undefined, 'it fired by its own chance');
  });

  it('happens once when a fired trigger forces it too', async () => {
    const fixture = world();
    const condition = { type: 'd100Face', operator: '==', value: 50 };
    fixture.system.gatheringCraftingCheck.d100.checkBreakage = {
      triggers: [{ id: 'trigger-50', condition, outcome: 'none', forceEventId: 'wolves' }],
    };
    const { ids } = await attempt(fixture);
    assert.deepEqual(ids, ['wolves']);
  });
});

describe('a d100 attempt that did not fail before its events roll ignores its ties', () => {
  it('a passing attempt', async () => {
    const { result, ids } = await attempt(world(), { face: 70 });
    assert.equal(result.record.status, 'succeeded');
    assert.deepEqual(ids, []);
  });

  it('an attempt only its events fail', async () => {
    const storm = { id: 'storm', name: 'Storm', dropRate: 100, enabled: true };
    const fixture = world({
      failureBelow: 2,
      failureEvents: [{ eventId: 'wolves', mode: 'forced' }],
      events: [storm, WOLVES],
      rules: { eventPolicy: 'failureWithEvent' },
    });
    const { result, ids } = await attempt(fixture);
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(ids, ['storm'], 'the storm failed it, so no tie was read');
  });
});

describe('a chance tie moves its event under the Modifier mode', () => {
  // Face 50 fails a bar of 60. Storm at 20% needs 81; +50 additive needs 31, ×1.5 needs 71.
  const storm = { id: 'storm', name: 'Storm', dropRate: 20, enabled: true };
  const tie = { eventId: 'storm', mode: 'chance', value: 50 };
  for (const [dropModifierMode, fires] of [
    ['additive', true],
    ['multiplicative', false],
  ]) {
    it(`${dropModifierMode}: the storm ${fires ? 'fires' : 'stays away'}`, async () => {
      const fixture = world({ failureEvents: [tie], events: [storm], rules: { dropModifierMode } });
      const { ids, events } = await attempt(fixture);
      assert.deepEqual(ids, fires ? ['storm'] : []);
      if (!fires) return;
      assert.equal(events[0].failureChance, 50, 'the record keeps what the tie added');
      assert.equal(events[0].forced, undefined, 'a chance tie never forces');
    });
  }

  it("leaves the tie's chance, and the numbers that give it away, out of the player's response", async () => {
    const fixture = world({ failureEvents: [tie], events: [storm] });
    const { result } = await attempt(fixture);
    const [shown] = result.response.checkResult.events;
    assert.equal(shown.id, 'storm');
    for (const mark of ['failureChance', 'finalDropRate', 'threshold', 'effectiveRoll', 'roll']) {
      assert.equal(Object.hasOwn(shown, mark), false, `${mark} reached the response`);
    }
  });

  it('a negative tie lowers its event under either mode', async () => {
    // Storm at 60% needs 41, so face 50 fires it; -50 leaves 10% or 30%, needing 91 or 71.
    const likely = { ...storm, dropRate: 60 };
    for (const dropModifierMode of ['additive', 'multiplicative']) {
      const settings = { events: [likely], rules: { dropModifierMode } };
      const untied = await attempt(world({ ...settings, failureEvents: [] }));
      assert.deepEqual(untied.ids, ['storm'], dropModifierMode);
      const failureEvents = [{ ...tie, value: -50 }];
      const lowered = await attempt(world({ ...settings, failureEvents }));
      assert.deepEqual(lowered.ids, [], dropModifierMode);
    }
  });

  it('never reads a chance tie on an attempt that passes', async () => {
    const fixture = world({ failureEvents: [tie], events: [storm] });
    const { ids } = await attempt(fixture, { face: 70 });
    assert.deepEqual(ids, [], 'Storm at 20% needs 81');
  });
});

it('says nothing of a tie on the public hooks', async () => {
  const storm = { id: 'storm', name: 'Storm', dropRate: 20, enabled: true };
  const failureEvents = [FORCED, { eventId: 'storm', mode: 'chance', value: 50 }];
  const { result, ids } = await attempt(world({ failureEvents, events: [WOLVES, storm] }));
  assert.deepEqual(new Set(ids), new Set(['storm', 'wolves']));
  const hooks = recordingHooks();
  const publisher = new GatheringHookPublisher({ hooks });
  for (const publication of result.publications) publisher.publishAttemptCompleted(publication);
  const named = hooks.calls.filter(({ name }) => name === GATHERING_HOOKS.EVENT_TRIGGERED);
  assert.equal(named.length, 2, 'each event has its hook');
  const sent = JSON.stringify(hooks.calls);
  for (const mark of ['"forced"', 'forcedBy', 'failureChance', 'failureEvents']) {
    assert.equal(sent.includes(mark), false, `${mark} reached a hook`);
  }
});

describe('ties are read on a versioned d100 run only', () => {
  it('a legacy run', async () => {
    const { result, ids } = await attempt(world(), { versioned: false });
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(ids, []);
  });

  it('a versioned routed task its check fails', async () => {
    const fixture = world({ mode: 'routed', timeRequirement: { minutes: 1 } });
    const { result, ids } = await attempt(fixture, {
      resolvedCheckResult: resolvedCheck(false, null),
      matureWorldTime: 1000,
    });
    assert.equal(result.record.status, 'failed');
    assert.deepEqual(ids, []);
  });
});
