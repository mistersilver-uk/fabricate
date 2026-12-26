/**
 * The weather and time-of-day gate, through real engine attempts over the real rich-state service:
 * a task whose required conditions the system's current ones do not meet is listed as blocked and
 * refused at start, whatever composes it, while a switched-off kind gates nothing.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GatheringRunManager } from '../src/systems/GatheringRunManager.js';

import { environment, makeEngine, makeFakeActor, makeRichState } from './helpers/gathering.js';

const SYSTEM = 'system-test';
const viewer = { id: 'user-1', isGM: false };
const drop = (id) => [{ id: `${id}-drop`, componentId: 'herb', quantity: 1, dropRate: 100 }];
const RAIN_NIGHT = {
  id: 'task-rain',
  name: 'Rain Moss',
  enabled: true,
  weather: ['rain'],
  timeOfDay: ['night'],
  dropRows: drop('rain'),
};
const PLAIN = { id: 'task-plain', name: 'Bark', enabled: true, dropRows: drop('plain') };

const label = (id) => `${id[0].toUpperCase()}${id.slice(1)}`;

/** The system's conditions block: each kind on or off, at its current value. */
function conditions({ weather = true, time = true, now = 'clear', hour = 'day' } = {}) {
  const kind = (enabled, current, ids) => ({
    enabled,
    current,
    values: ids.map((id) => ({ id, label: label(id) })),
  });
  return {
    weather: kind(weather, now, ['clear', 'rain', 'fog']),
    timeOfDay: kind(time, hour, ['day', 'night']),
  };
}

/** An engine over one environment of the test system, storing `tasks` and `slice`. */
function world({ tasks = [RAIN_NIGHT], env = {}, slice = {}, actor, runManager } = {}) {
  const config = {
    systems: {
      [SYSTEM]: { resolutionMode: 'd100', tasks: structuredClone(tasks), ...slice },
    },
  };
  const { service, system } = makeRichState({ systemId: SYSTEM, config });
  const calls = {};
  const engine = makeEngine({
    richState: service,
    system,
    env: environment(env),
    calls,
    ...(actor && { actingActor: actor }),
    ...(runManager && { runManager }),
  });
  return { service, engine, calls };
}

const start = (engine, taskId = 'task-rain', actor = undefined) =>
  engine.startAttempt({ viewer, environmentId: 'env-test', taskId, ...(actor && { actor }) });
const codes = (reasons) => (reasons ?? []).map((reason) => reason.code);
const listedTask = async (engine, taskId = 'task-rain') => {
  const listing = await engine.listForActor({ viewer });
  return listing.environments[0]?.tasks?.find((task) => task.id === taskId) ?? null;
};

const COMPOSITIONS = {
  'by biome match': {},
  manually: { compositionMode: 'manual', enabledTaskIds: ['task-rain'] },
  forcibly: { biomes: ['desert'], forcedTaskIds: ['task-rain'] },
};

describe('gathering condition gate', () => {
  for (const [how, env] of Object.entries(COMPOSITIONS)) {
    it(`refuses a task composed ${how} while its weather and time are unmet`, async () => {
      const { engine, calls } = world({ env, slice: { conditions: conditions() } });
      assert.deepEqual(codes((await listedTask(engine)).blockedReasons), ['CONDITIONS_BLOCKED']);
      const result = await start(engine);
      assert.equal(result.accepted, false);
      assert.deepEqual(codes(result.blockedReasons), ['CONDITIONS_BLOCKED']);
      assert.equal(calls.terminal.length, 0, 'no run is made');
    });

    it(`starts a task composed ${how} while both kinds are switched off`, async () => {
      const off = conditions({ weather: false, time: false });
      const { engine, calls } = world({ env, slice: { conditions: off } });
      assert.deepEqual(codes((await listedTask(engine)).blockedReasons), []);
      assert.equal((await start(engine)).accepted, true);
      assert.equal(calls.terminal.length, 1);
    });
  }

  it('gates on each kind alone, naming what it requires by id and label', async () => {
    const named = (weather, time) => ({
      requiredWeather: weather,
      requiredTimeOfDay: time,
      requiredWeatherLabels: weather.map(label),
      requiredTimeOfDayLabels: time.map(label),
    });
    for (const [on, data] of [
      [{ time: false }, named(['rain'], [])],
      [{ weather: false }, named([], ['night'])],
    ]) {
      const { engine } = world({ slice: { conditions: conditions(on) } });
      const listed = (await listedTask(engine)).blockedReasons[0];
      const refused = (await start(engine)).blockedReasons[0];
      assert.equal(refused.code, 'CONDITIONS_BLOCKED');
      assert.deepEqual(refused.data, { taskId: 'task-rain', ...data });
      assert.deepEqual(refused.data, listed.data, 'the start refusal carries the listing data');
    }
    // Met weather with the time kind off, and met time with the weather kind off, both start.
    const metWeather = world({ slice: { conditions: conditions({ time: false, now: 'rain' }) } });
    assert.equal((await start(metWeather.engine)).accepted, true);
    const metTime = world({ slice: { conditions: conditions({ weather: false, hour: 'night' }) } });
    assert.equal((await start(metTime.engine)).accepted, true);
  });

  it('names a required value outside the vocabulary as stored', async () => {
    const odd = { ...RAIN_NIGHT, weather: ['rain', 'ash-fall'], timeOfDay: [] };
    const { engine } = world({ tasks: [odd], slice: { conditions: conditions() } });
    const { data } = (await start(engine)).blockedReasons[0];
    assert.deepEqual(data.requiredWeather, ['rain', 'ash-fall']);
    assert.deepEqual(data.requiredWeatherLabels, ['Rain', 'ash-fall']);
  });

  it('starts when the current value is any one of several allowed, or nothing is required', async () => {
    const several = { ...RAIN_NIGHT, weather: ['rain', 'fog'], timeOfDay: [] };
    const fog = world({ tasks: [several], slice: { conditions: conditions({ now: 'fog' }) } });
    assert.equal((await start(fog.engine)).accepted, true);
    const plain = world({ tasks: [PLAIN], slice: { conditions: conditions() } });
    assert.equal((await start(plain.engine, 'task-plain')).accepted, true);
  });

  it('decides at start, not from the listing the player opened', async () => {
    const rainy = conditions({ now: 'rain', hour: 'night' });
    const { engine, service } = world({ slice: { conditions: rainy } });
    assert.deepEqual(codes((await listedTask(engine)).blockedReasons), []);
    await service.setConditions({ weather: 'clear' });
    assert.deepEqual(codes((await start(engine)).blockedReasons), ['CONDITIONS_BLOCKED']);
    await service.setConditions({ weather: 'rain' });
    assert.equal((await start(engine)).accepted, true);
  });

  it('spends no stamina and commits nothing on a refusal, as an allowed start does', async () => {
    const economy = { stamina: { enabled: true, max: '10' }, nodes: { enabled: true } };
    const pooled = {
      ...RAIN_NIGHT,
      staminaCost: 2,
      nodes: { enabled: true, max: 3, current: 3, depletionTiming: 'onStart' },
    };
    const attempt = async (now) => {
      const actor = makeFakeActor();
      const slice = { economy, conditions: conditions({ now, hour: 'night' }) };
      const { engine, service } = world({ tasks: [pooled], slice, actor });
      // Stamina, nodes and tool wear are all spent through the one commit of an accepted attempt.
      let commits = 0;
      const commit = service.commitAcceptedAttempt.bind(service);
      service.commitAcceptedAttempt = (args) => {
        commits += 1;
        return commit(args);
      };
      const result = await start(engine, 'task-rain', actor);
      const stamina = actor.getFlag('fabricate', 'gatheringState')?.stamina?.[SYSTEM]?.current;
      return {
        accepted: result.accepted,
        stamina,
        commits,
      };
    };
    const allowed = await attempt('rain');
    assert.equal(allowed.accepted, true);
    assert.equal(allowed.stamina, 8, 'an allowed start spends its stamina');
    assert.equal(allowed.commits, 1, 'through one economy commit');
    const refused = await attempt('clear');
    assert.equal(refused.accepted, false);
    assert.equal(refused.stamina, undefined, 'a refusal spends none');
    assert.equal(refused.commits, 0, 'and commits nothing');
  });

  it('lets a timed run that began under its weather finish after the weather turns', async () => {
    let now = 1000;
    const actor = makeFakeActor();
    const runManager = new GatheringRunManager({
      randomID: () => 'run-timed',
      nowWorldTime: () => now,
      getUserId: () => viewer.id,
      getActors: () => [actor],
    });
    const timed = { ...RAIN_NIGHT, timeRequirement: { minutes: 1 } };
    const slice = { conditions: conditions({ now: 'rain', hour: 'night' }) };
    const { engine, service } = world({ tasks: [timed], slice, actor, runManager });
    assert.equal((await start(engine, 'task-rain', actor)).state, 'waitingTime');
    await service.setConditions({ weather: 'clear' });
    now = 1060;
    const result = await engine.processWorldTime(now);
    assert.deepEqual(
      result.completed.map((run) => run.state),
      ['succeeded']
    );
  });

  describe('at a blind site', () => {
    const blind = { selectionMode: 'blind' };

    it('never draws a task whose conditions are unmet while another can be attempted', async () => {
      const slice = { conditions: conditions() };
      const { engine } = world({ tasks: [RAIN_NIGHT, PLAIN], env: blind, slice });
      // The pool the weighted draw picks from, seen at the one seam the draw takes.
      const pools = [];
      const pick = engine._pickBlindTask.bind(engine);
      engine._pickBlindTask = (pool, weights) => {
        pools.push(pool.map((task) => task.id));
        return pick(pool, weights);
      };
      const result = await engine.startAttempt({ viewer, environmentId: 'env-test' });
      assert.equal(result.accepted, true);
      assert.deepEqual(pools, [['task-plain']]);
    });

    it('finds no candidate when the only task waits on its conditions', async () => {
      const { engine } = world({ env: blind, slice: { conditions: conditions() } });
      const result = await engine.startAttempt({ viewer, environmentId: 'env-test' });
      assert.deepEqual(codes(result.blockedReasons), ['BLIND_NO_CANDIDATE']);
    });

    it('refuses a drawn task under allMatching without telling its weather', async () => {
      const slice = { conditions: conditions(), rules: { blindCandidateGate: 'allMatching' } };
      const { engine } = world({ env: blind, slice });
      const listing = await engine.listForActor({ viewer });
      const result = await engine.startAttempt({ viewer, environmentId: 'env-test' });
      assert.deepEqual(codes(result.blockedReasons), ['CONDITIONS_BLOCKED']);
      assert.equal(result.blockedReasons[0].data, null);
      for (const said of [listing, result]) {
        assert.ok(
          !JSON.stringify(said).includes('night'),
          'the hidden task requirement stays hidden'
        );
      }
    });
  });

  it('keeps the requirement and the settings it is read under out of listings and runs', async () => {
    const actor = makeFakeActor();
    const runManager = new GatheringRunManager({
      randomID: () => 'run-kept',
      nowWorldTime: () => 1000,
      getUserId: () => viewer.id,
      getActors: () => [actor],
    });
    // Fog is named only by the task's requirement, so any trace of it is the requirement leaking.
    const task = { ...RAIN_NIGHT, weather: ['rain', 'fog'], timeRequirement: { minutes: 1 } };
    const slice = { conditions: conditions({ now: 'rain', hour: 'night' }) };
    const { engine } = world({ tasks: [task], slice, actor, runManager });
    const listing = await engine.listForActor({ viewer });
    const started = await start(engine, 'task-rain', actor);
    assert.equal(started.state, 'waitingTime');
    const sent = JSON.stringify([listing, started, runManager.getActiveRuns(actor)]);
    assert.ok(sent.includes('runtimeSnapshot'), 'the stored run carries its snapshot');
    assert.ok(!sent.includes('__condition'), 'no hidden field travels');
    assert.ok(!sent.includes('fog'), 'no task requirement travels');
  });
});
