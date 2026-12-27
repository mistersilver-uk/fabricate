/**
 * Real attempts, with scripted dice, through the stored system rules: the rarest selection modes
 * for rewards and events, and the progressive component complications switch, read from the
 * run's start snapshot.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { GatheringBlindRunStore } from '../src/systems/GatheringBlindRunStore.js';
import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { GatheringEnvironmentStore } from '../src/systems/GatheringEnvironmentStore.js';
import { complicationsPatch } from '../src/ui/svelte/apps/manager/gathering-settings/gatheringModeToggles.js';

import { COMPONENTS } from './fixtures/gatheringModeWorldCases.js';
import { runWorldAttempt } from './helpers/gatheringModeWorld.js';
import { resolvedCheck } from './helpers/real-gathering-attempt.js';

const NODES = { enabled: true, max: 3, depletionTiming: 'onAttempt' };
const row = (id, componentId, dropRate) => ({ id, componentId, quantity: 1, dropRate });

function task(id, resolutionMode, fields = {}) {
  return { id, name: id, enabled: true, resolutionMode, staminaCost: 1, nodes: NODES, ...fields };
}

// One roll of 75 clears all three rows: 90% scrap, 30% ore, 60% gem.
const threeRows = (id) =>
  task(id, 'd100', {
    dropRows: [row(`${id}-a`, 'scrap', 90), row(`${id}-b`, 'ore', 30), row(`${id}-c`, 'gem', 60)],
  });
const stages = (id) =>
  task(id, 'progressive', {
    resultGroups: [
      {
        id: `${id}-g`,
        name: 'Stages',
        results: [
          { id: `${id}-s1`, componentId: 'scrap', quantity: 1 },
          { id: `${id}-s2`, componentId: 'ore', quantity: 1 },
        ],
      },
    ],
  });

let caseIndex = 100;
async function attempt({ rules, tasks, environment, system, observe, ...run }) {
  // The system stores its first task's mode, as each case's tasks share one.
  const slice = { rules, resolutionMode: tasks[0].resolutionMode };
  const worldCase = { label: `case ${caseIndex}`, slice, tasks, environment, system };
  if (observe) worldCase.observe = observe;
  return runWorldAttempt(worldCase, { taskId: tasks[0].id, ...run }, caseIndex++);
}
const awards = (result) => result.awards.map((award) => award.name);

test('the same reward roll awards the rarest row, the rarest two, or the first', async () => {
  const roll = { tasks: [threeRows('rewards')], rolls: [75] };
  const kept = async (rewardSelectionMode) =>
    awards(await attempt({ ...roll, rules: { rewardSelectionMode, rewardLimit: 2 } }));
  assert.deepEqual(await kept('rarestDrop'), ['Ore']);
  assert.deepEqual(await kept('limitedRarestDrops'), ['Ore', 'Gem'], 'returned in row order');
  assert.deepEqual(await kept('highestRankedDrop'), ['Scrap'], 'negative control');
  assert.deepEqual(await kept('limitedDrops'), ['Scrap', 'Ore'], 'negative control');
});

test('a blind run and a timed run award the rarest row too', async () => {
  const rules = { rewardSelectionMode: 'rarestDrop' };
  const blind = await attempt({
    rules,
    tasks: [threeRows('blind')],
    rolls: [75],
    environment: { selectionMode: 'blind' },
    taskId: null,
  });
  assert.deepEqual(awards(blind), ['Ore']);
  const timed = await attempt({ rules, tasks: [threeRows('timed')], rolls: [75], timed: true });
  assert.equal(timed.state, 'succeeded');
  assert.deepEqual(awards(timed), ['Ore']);
});

test('a timed run keeps the selection mode it started with', async () => {
  const rules = { rewardSelectionMode: 'rarestDrop' };
  const result = await attempt({
    rules,
    tasks: [threeRows('edited')],
    rolls: [75],
    timed: true,
    beforeMature: () => {
      rules.rewardSelectionMode = 'highestRankedDrop';
    },
  });
  assert.deepEqual(awards(result), ['Ore']);
});

test('a legacy system with no stored rules never selects by rarity', async () => {
  const result = await attempt({
    rules: undefined,
    tasks: [{ ...threeRows('legacy'), itemSelectionMode: 'rarestDrop' }],
    rolls: [75],
  });
  assert.deepEqual(awards(result), ['Scrap']);
});

test('the legacy environment event selection refuses both rarest modes, on either key', () => {
  const store = new GatheringEnvironmentStore({ randomID: () => 'env' });
  for (const mode of ['rarestDrop', 'limitedRarestDrops', 'highestRankedDrop']) {
    for (const key of ['eventSelectionMode', 'hazardSelectionMode']) {
      const kept = store._normalizeEnvironment({ id: 'env', [key]: mode }).eventSelectionMode;
      assert.equal(kept, mode === 'highestRankedDrop' ? mode : 'allDrops', `${key}=${mode}`);
    }
  }
});

// A 20% event an own modifier of +40 lifts to 60%, and a plain 40% event; rolls of 50 and 70 hit
// both. By real chance the 40% event is the rarer.
const EVENTS = [
  { id: 'lifted', name: 'Lifted', dropRate: 20, eventModifier: { provider: 'static', value: 40 } },
  { id: 'plain', name: 'Plain', dropRate: 40 },
];
async function eventAttempt(rules, rolls) {
  const worldCase = {
    label: `case ${caseIndex}`,
    slice: {
      rules: { rewardSelectionMode: 'allDrops', ...rules },
      events: EVENTS,
      resolutionMode: 'd100',
    },
    tasks: [threeRows('events')],
    observe: ['events'],
  };
  return runWorldAttempt(worldCase, { taskId: 'events', rolls }, caseIndex++);
}

test('event selection by rarity reads each event’s real chance, its own modifier included', async () => {
  const kept = async (eventSelectionMode) =>
    (await eventAttempt({ eventSelectionMode, eventLimit: 1 }, [1, 50, 70])).events;
  assert.deepEqual(await kept('rarestDrop'), ['plain']);
  assert.deepEqual(await kept('limitedRarestDrops'), ['plain']);
  assert.deepEqual(await kept('highestRankedDrop'), ['lifted'], 'negative control');
});

test('failure with an event fails a rarest attempt exactly when an event is kept', async () => {
  const rules = (eventLimit) => ({
    eventSelectionMode: 'limitedRarestDrops',
    eventLimit,
    eventPolicy: 'failureWithEvent',
  });
  const hit = await eventAttempt(rules(1), [1, 50, 70]);
  assert.equal(hit.state, 'failed');
  const invalidLimit = await eventAttempt(rules(0), [1, 50, 70]);
  assert.deepEqual(invalidLimit.events, ['plain'], 'a limit of 0 reads as 1');
  assert.equal(invalidLimit.state, 'failed');
  const miss = await eventAttempt(rules(2), [1, 1, 1]);
  assert.deepEqual(miss.events, []);
  assert.equal(miss.state, 'succeeded');
});

test('an unmigrated legacy hazard policy now applies at runtime, as the manager shows it', async () => {
  const result = await eventAttempt({ hazardPolicy: 'failureWithHazard' }, [1, 50, 70]);
  assert.deepEqual(result.events, ['lifted', 'plain']);
  assert.equal(result.state, 'failed');
});

// Scrap carries a visible complication that fires when its stage is awarded.
const COMPLICATED = {
  components: COMPONENTS.map((component) =>
    component.id === 'scrap'
      ? {
          ...component,
          complications: [
            {
              id: 'cx',
              name: 'Cave-in',
              description: 'Cave-in',
              severity: 'major',
              visibility: 'visible',
              activities: { gathering: true },
              match: 'any',
              when: { stageAwarded: true },
              rollCondition: { enabled: false },
              effectRoll: { enabled: false },
            },
          ],
        }
      : component
  ),
};

/** The real blind run store over an in-memory setting, so a blind timed run can mature. */
function blindRunStore() {
  let stored = {};
  const setSetting = async (_key, value) => {
    stored = value;
  };
  return new GatheringBlindRunStore({ getSetting: () => stored, setSetting, settingKey: 'blind' });
}

/** Each `_fireComplications` answer an attempt gave: the fired count, or null for none run. */
async function complications({ rules, resolution = stages, blind = false, ...run }) {
  const fired = [];
  const result = await attempt({
    rules,
    tasks: [resolution('work')],
    system: COMPLICATED,
    rollTotal: 18,
    observe: ['complications'],
    ...(blind && { environment: { selectionMode: 'blind' }, taskId: null }),
    ...(run.versioned && { resolvedCheckResult: resolvedCheck(true, 'success') }),
    beforeStart: ({ engine }) => {
      const fire = engine._fireComplications.bind(engine);
      engine._fireComplications = async (args) => {
        const answer = await fire(args);
        fired.push(answer ? answer.fired.length : null);
        return answer;
      };
      if (blind) engine.blindRunStore = blindRunStore();
    },
    ...run,
  });
  return { result, fired };
}

test('an immediate progressive attempt fires complications unless the switch is false', async () => {
  for (const rules of [{}, { progressiveComplications: true }, { progressiveComplications: 0 }]) {
    const { result, fired } = await complications({ rules });
    assert.equal(result.state, 'succeeded');
    assert.deepEqual(fired, [1], JSON.stringify(rules));
  }
  const off = await complications({ rules: { progressiveComplications: false } });
  assert.equal(off.result.state, 'succeeded');
  assert.deepEqual(awards(off.result), ['Scrap', 'Ore'], 'the award is unchanged');
  assert.deepEqual(off.fired, [null]);
});

// [versioned, blind, timed, the switch at the start, the value it is edited to before maturity].
const SWITCH_CASES = [false, true].flatMap((versioned) =>
  [false, true].flatMap((blind) => [
    [versioned, blind, false, undefined],
    [versioned, blind, false, false],
    [versioned, blind, true, undefined, false],
    [versioned, blind, true, false, true],
  ])
);

test('the Rules tab switch’s write fires the complications, or stops them', async () => {
  for (const on of [true, false]) {
    const { result, fired } = await complications({ rules: complicationsPatch(on) });
    assert.deepEqual(awards(result), ['Scrap', 'Ore'], String(on));
    assert.deepEqual(fired, [on ? 1 : null], String(on));
  }
});

test('every progressive path reads the switch from the run start, the award unchanged', async () => {
  for (const [versioned, blind, timed, start, editedTo] of SWITCH_CASES) {
    const label = JSON.stringify({ versioned, blind, timed, start, editedTo });
    const rules = start === undefined ? {} : { progressiveComplications: start };
    const beforeMature = () => {
      rules.progressiveComplications = editedTo;
    };
    const { result, fired } = await complications({ rules, versioned, blind, timed, beforeMature });
    const fires = start !== false;
    assert.equal(result.status, 'succeeded', label);
    assert.deepEqual(awards(result), ['Scrap', 'Ore'], label);
    if (!versioned) {
      assert.deepEqual(fired, [fires ? 1 : null], label);
      continue;
    }
    // Switched off, the journal records the no-op receipt and the seam never runs.
    assert.deepEqual(fired, fires ? [1] : [], label);
    const receipt = fires ? ['cx'] : [];
    assert.deepEqual(result.complications, blind ? { count: receipt.length } : receipt, label);
  }
});

test('other modes never fire complications, with the switch on', async () => {
  const routed = (id) =>
    task(id, 'routed', {
      resultGroups: [
        {
          id: 'Yield',
          name: 'Yield',
          checkOutcomeIds: ['tier-Yield'],
          results: [{ id: 'y', componentId: 'scrap' }],
        },
      ],
    });
  for (const resolution of [routed, threeRows]) {
    const { fired } = await complications({
      rules: { rewardSelectionMode: 'allDrops' },
      resolution,
      rolls: [75],
    });
    assert.deepEqual(fired, [null], resolution.name);
  }
});

test('the versioned complications effect is the no-op receipt when the switch is off', () => {
  const engine = new GatheringEngine({});
  for (const opaqueBlind of [false, true]) {
    const effect = (rules) =>
      engine._versionedComplicationsEffect({
        task: { id: 'work', resolutionMode: 'progressive' },
        environment: { id: 'env', rules },
        opaqueBlind,
        state: { complications: [] },
      });
    assert.deepEqual(
      effect({ progressiveComplications: false }).noop(),
      opaqueBlind ? { count: 0 } : []
    );
    assert.equal(effect({}).noop(), undefined, 'negative control: the seam runs');
    assert.equal(effect({ progressiveComplications: 'false' }).noop(), undefined);
  }
});

test('a progressive outcome with no award report fires nothing, though its stage could', async () => {
  const engine = new GatheringEngine({});
  const fire = (resolutionMeta) =>
    engine._fireComplications({
      system: COMPLICATED,
      task: stages('work'),
      environment: { rules: {} },
      outcome: { checkResult: { resolutionMeta } },
    });
  assert.equal(await fire({}), null);
  const control = await fire({ awardedResultIds: ['work-s1'], remaining: 0 });
  assert.equal(control?.fired.length, 1, 'negative control: the stage fires once awarded');
});
