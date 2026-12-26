/**
 * The weather and time-of-day gate on the routes around a plain start: a versioned start through
 * `requestStart` and the Journal run authority, a blind listing's redaction, a system that keeps
 * no conditions of its own, and a task the environment merges its drop rates and node pool into.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import {
  createGatheringJournalRunOperations,
  createJournalRunCommandService,
  installGatheringJournalRunAuthority,
} from '../src/systems/journalRunCommands.js';

import {
  BLIND_ENVIRONMENT_ID,
  BLIND_GM,
  BLIND_PLAYER,
  blindLibraryTask,
  makeBlindWorld,
} from './helpers/gathering-blind-runs.js';
import { replicatedAuthorityFixture } from './helpers/replicatedJournalAuthority.js';

const TASK_ID = 'task-rain';
const RAIN = { ...blindLibraryTask({ id: TASK_ID, minutes: null }), weather: ['rain'] };
const kindBlock = (current, ids) => ({
  enabled: true,
  current,
  values: ids.map((id) => ({ id, label: id })),
});
const CLEAR = {
  weather: kindBlock('clear', ['clear', 'rain']),
  timeOfDay: kindBlock('day', ['day', 'night']),
};
const codes = (reasons) => (reasons ?? []).map((reason) => reason.code);

/** A targeted place composing `task`, its system's slice merged with `slice`. */
function world({ task = RAIN, slice = { conditions: CLEAR }, env = {} } = {}) {
  const built = makeBlindWorld({ tasks: [task], slice });
  Object.assign(built.environments[0], { selectionMode: 'targeted' }, env);
  return built;
}

const startAs = (built, viewer = BLIND_PLAYER) =>
  built.engine.startAttempt({
    viewer,
    actor: built.actor,
    environmentId: BLIND_ENVIRONMENT_ID,
    taskId: TASK_ID,
  });
const listedReasons = async (built) => {
  const listing = await built.engine.listForActor({ viewer: BLIND_PLAYER, actor: built.actor });
  const task = listing.environments[0]?.tasks?.find((entry) => entry.id === TASK_ID);
  return codes(task?.blockedReasons);
};

/** Wire `built`'s engine to the Journal run authority on a connected GM's client. */
function withAuthority(built) {
  const users = new Map([BLIND_GM, BLIND_PLAYER].map((user) => [user.id, user]));
  const services = {};
  const operations = createGatheringJournalRunOperations({
    engine: built.engine,
    runManager: built.runManager,
    getService: () => services.current,
    getUser: (id) => users.get(id) ?? null,
  });
  let sequence = 0;
  services.current = createJournalRunCommandService({
    authority: replicatedAuthorityFixture({ electedGM: () => BLIND_GM }).authority,
    operations: { gathering: operations },
    currentUser: () => BLIND_GM,
    activeGM: () => BLIND_GM,
    getUser: (id) => users.get(id) ?? null,
    resolveUuid: async (uuid) => (uuid === built.actor.uuid ? built.actor : null),
    emit: () => {},
    randomId: () => `request-${++sequence}`,
    timeoutMs: 1000,
  });
  installGatheringJournalRunAuthority({
    engine: built.engine,
    service: services.current,
    evaluatePreparedRunCheck: () => ({ engineEvaluated: true, success: false, data: {} }),
  });
  return () =>
    built.engine.requestStart({
      actor: built.actor,
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: TASK_ID,
      lifecycleVersion: 1,
    });
}

describe('gathering condition gate routes', () => {
  afterEach(() => {
    delete globalThis.ChatMessage;
  });

  it('refuses a versioned start through the run authority, writing no run', async () => {
    const built = world();
    const requestStart = withAuthority(built);
    const refused = await requestStart();
    assert.equal(refused.success, false, JSON.stringify(refused));
    assert.ok(JSON.stringify(refused).includes('CONDITIONS_BLOCKED'), JSON.stringify(refused));
    assert.equal(built.runManager.getActiveRuns(built.actor).length, 0);
    await built.richState.setConditions({ weather: 'rain' });
    const started = await requestStart();
    assert.equal(started.success, true, JSON.stringify(started));
  });

  it('redacts a blind listing reason for a player, but not for a GM or a revealed row', async () => {
    const built = world({
      slice: { conditions: CLEAR, rules: { blindCandidateGate: 'allMatching' } },
      env: { selectionMode: 'blind' },
    });
    const environment = built.engine._findEnvironment(BLIND_ENVIRONMENT_ID);
    const [task] = environment.tasks;
    const reasonFor = async (viewer, transparent = false) =>
      (
        await built.engine._taskBlockedReasons({
          environment,
          task,
          actor: built.actor,
          viewer,
          transparent,
        })
      ).find((reason) => reason.code === 'CONDITIONS_BLOCKED');
    assert.equal((await reasonFor(BLIND_PLAYER)).data, null, 'an opaque row tells nothing');
    assert.deepEqual((await reasonFor(BLIND_GM)).data.requiredWeather, ['rain']);
    assert.deepEqual((await reasonFor(BLIND_PLAYER, true)).data.requiredWeather, ['rain']);
  });

  it('gates a system with no conditions of its own on the world-wide current values', async () => {
    const built = world({ slice: {} });
    const config = built.settings.get(SETTING_KEYS.GATHERING_CONFIG);
    Object.assign(config, {
      conditions: { weather: 'rain', timeOfDay: 'day' },
      vocabularies: { weather: ['clear', 'rain'], timeOfDay: ['day', 'night'] },
    });
    // Rain is not the fallback weather, so a start under it reads the world-wide value.
    assert.deepEqual(await listedReasons(built), []);
    assert.equal((await startAs(built)).accepted, true);
    await built.richState.setConditions({ weather: 'clear' });
    assert.deepEqual(await listedReasons(built), ['CONDITIONS_BLOCKED']);
    assert.deepEqual(codes((await startAs(built)).blockedReasons), ['CONDITIONS_BLOCKED']);
  });

  it('lists a place with its own system’s current conditions, by that system’s labels', async () => {
    const weather = {
      enabled: true,
      current: 'rain',
      values: [
        { id: 'clear', label: 'Clear' },
        { id: 'rain', label: 'Acid rain' },
      ],
    };
    const built = world({ slice: { conditions: { ...CLEAR, weather } } });
    const listing = await built.engine.listForActor({ viewer: BLIND_PLAYER, actor: built.actor });
    const [place] = listing.environments;
    assert.deepEqual(place.conditions, { weather: 'rain', timeOfDay: 'day' });
    assert.deepEqual(place.conditionLabels, { weather: 'Acid rain', timeOfDay: 'day' });
    assert.deepEqual([place.weatherEnabled, place.timeOfDayEnabled], [true, true]);
  });

  it('keeps the requirement on a task the place merges drop rates and nodes into', async () => {
    const built = world({
      env: { taskDropRateAdjustments: { [TASK_ID]: { [`${TASK_ID}-row`]: -10 } } },
    });
    built.seedNodeRuntime(TASK_ID, { current: 1, max: 2 });
    const [composed] = built.engine._findEnvironment(BLIND_ENVIRONMENT_ID).tasks;
    assert.equal(composed.nodes.current, 1, 'the stored pool merged');
    assert.equal(composed.dropRows[0].dropRate, 90, 'the drop rate adjusted');
    assert.deepEqual(await listedReasons(built), ['CONDITIONS_BLOCKED']);
    assert.deepEqual(codes((await startAs(built)).blockedReasons), ['CONDITIONS_BLOCKED']);
  });
});
