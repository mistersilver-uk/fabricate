/**
 * The `1.41.0` gathering rules upgrade after it ran: a weather change keeps a place under its
 * system's rules, the startup election reads a stripped slice the same, a run started before the
 * upgrade keeps its own rules, and a downgrade to `1.40.0` resolves as upgraded.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { migrateGatheringSystemModes } from '../src/migration/migrateGatheringSystemModes.js';
import { resolveRulesForAttempt } from '../src/systems/gatheringDropChance.js';
import { normalizeGatheringRules } from '../src/systems/gatheringRules.js';
import { resolveRunSnapshotContext } from '../src/systems/gatheringRunSnapshot.js';

import { makeRichState } from './helpers/gathering.js';
import {
  DEFAULTS,
  holdsOwn,
  place,
  reportOf,
  rulesOf,
  settle,
  task,
} from './helpers/gatheringSystemRulesWorld.js';

test('a weather change leaves a place under its system’s rules, never its own', async () => {
  const environment = place('raw', 's', { eventPolicy: 'failureWithEvent', conditions: {} });
  const { service } = makeRichState({ config: { systems: { s: { tasks: [] } } }, systemId: 's' });
  const policy = () =>
    resolveRulesForAttempt({}, service.composeEnvironment(environment, { id: 's' })).eventPolicy;
  const before = policy();
  await service.setConditions({ weather: 'rain' });
  assert.deepEqual([before, policy()], ['successWithEvent', 'successWithEvent']);
});

test('the startup election reads a slice the same after its tasks lose their own selection', () => {
  const straight = (own) =>
    task('dig', {
      resolutionMode: 'straight',
      ...own,
      resultGroups: [
        {
          id: 'g',
          name: 'Yield',
          results: [
            { id: 'r1', componentId: 'ore', quantity: 1 },
            { id: 'r2', componentId: 'ore', quantity: 2 },
          ],
        },
      ],
    });
  for (const value of ['allDrops', 'highestRankedDrop']) {
    const own = { itemSelectionMode: value };
    const data = {
      systems: [{ id: 's', name: 'S' }],
      gatheringConfig: {
        systems: { s: { tasks: [straight(own), task('a', own), task('b', own)] } },
      },
      environments: [],
    };
    const settled = settle(data);
    const after = { ...data, gatheringConfig: settled.gatheringConfig ?? data.gatheringConfig };
    const elect = (world) =>
      migrateGatheringSystemModes(structuredClone(world))._gatheringModeReport;
    const strip = ({ converted, switchedOff }) => ({
      converted: converted.length,
      switchedOff: switchedOff.map((entry) => entry.reason),
    });
    assert.deepEqual(strip(elect(after)), strip(elect(data)), value);
  }
});

test('a run started before the upgrade keeps its own reward and event rules', () => {
  const rows = ['first', 'second'].map((id) => ({
    id,
    componentId: 'ore',
    quantity: 1,
    dropRate: 100,
  }));
  const live = { id: 'env', rules: DEFAULTS, events: [], conditions: {} };
  const resolve = (snapshot) =>
    resolveRulesForAttempt(
      {},
      resolveRunSnapshotContext({
        run: { economyEvidence: { runtimeSnapshot: snapshot } },
        system: { id: 's' },
        environment: live,
      }).environment
    );
  const started = {
    task: task('t', { resolutionMode: 'd100', itemSelectionMode: 'allDrops', dropRows: rows }),
    events: [],
    rules: DEFAULTS,
    useLegacyTaskItemSelectionMode: true,
    eventSelectionMode: 'allDrops',
    eventLimit: 1,
    eventPolicy: 'successWithEvent',
    conditions: {},
  };
  assert.equal(resolve(started).rewardSelectionMode, 'allDrops', 'the task’s own selection');
  assert.equal(
    resolve({ ...started, useLegacyTaskItemSelectionMode: false }).rewardSelectionMode,
    'highestRankedDrop'
  );
  // Its recorded rules decide its events: the place's own fields beside them never override them.
  const beside = {
    eventSelectionMode: 'highestRankedDrop',
    eventLimit: 3,
    eventPolicy: 'failureWithEvent',
  };
  for (const useLegacyTaskItemSelectionMode of [true, false]) {
    const resolved = resolve({ ...started, ...beside, useLegacyTaskItemSelectionMode });
    assert.deepEqual(
      [resolved.eventSelectionMode, resolved.eventLimit, resolved.eventPolicy],
      [DEFAULTS.eventSelectionMode, DEFAULTS.eventLimit, DEFAULTS.eventPolicy]
    );
  }
  // An older snapshot recorded no rules, only the place's own event fields: they are kept.
  const { rules: _none, ...older } = {
    ...started,
    ...beside,
    useLegacyTaskItemSelectionMode: false,
  };
  const resolved = resolve(older);
  assert.deepEqual(
    [resolved.eventSelectionMode, resolved.eventLimit, resolved.eventPolicy],
    ['highestRankedDrop', 3, 'failureWithEvent'],
    'a snapshot with no rules keeps its own'
  );
});

test('a run started before the upgrade awards every hit it would have', async () => {
  const rows = ['first', 'second'].map((id) => ({
    id,
    componentId: 'ore',
    quantity: 1,
    dropRate: 100,
  }));
  const { service } = makeRichState({ rolls: [50, 50, 50] });
  const snapshot = {
    task: task('t', { resolutionMode: 'd100', itemSelectionMode: 'allDrops', dropRows: rows }),
    events: [],
    rules: DEFAULTS,
    useLegacyTaskItemSelectionMode: true,
    conditions: {},
  };
  const context = resolveRunSnapshotContext({
    run: { economyEvidence: { runtimeSnapshot: snapshot } },
    system: { id: 's' },
    environment: { id: 'env', rules: DEFAULTS, events: [], conditions: {} },
  });
  const result = await service.resolveD100Attempt({
    task: context.task,
    environment: context.environment,
  });
  assert.deepEqual(
    result.items.map((row) => row.id),
    ['first', 'second']
  );
});

// Frozen from 1.40.0: the rules a place and its task resolved under, over stored data.
const LEGACY_MODES = new Set(['highestRankedDrop', 'allDrops']);
function rulesAt140(storedRules, environment, runtimeTask) {
  const keys = storedRules && typeof storedRules === 'object' ? Object.keys(storedRules) : null;
  const hasSystemRules = !!keys && !(keys.length === 1 && keys[0] === 'progressiveEvents');
  const systemRules = normalizeGatheringRules(storedRules ?? {});
  if (hasSystemRules) return systemRules;
  const { eventSelectionMode, eventLimit, eventPolicy } = environment;
  const { progressiveEvents } = storedRules ?? {};
  const normalized = normalizeGatheringRules({
    eventSelectionMode,
    eventLimit,
    eventPolicy,
    progressiveEvents,
  });
  return {
    ...normalized,
    rewardSelectionMode: LEGACY_MODES.has(runtimeTask?.itemSelectionMode)
      ? runtimeTask.itemSelectionMode
      : normalized.rewardSelectionMode,
  };
}

test('downgraded to 1.40.0, every place and task resolves under the rules the upgrade left', () => {
  const minority = (id, systemId) => place(id, systemId, { eventPolicy: 'failureWithEvent' });
  const plain = (id, systemId) => place(id, systemId, { eventPolicy: 'successWithEvent' });
  const tasks = [
    task('a', { itemSelectionMode: 'allDrops' }),
    task('b', { itemSelectionMode: 'highestRankedDrop' }),
    task('c', { itemSelectionMode: 'highestRankedDrop' }),
  ];
  const result = settle({
    gatheringConfig: {
      systems: {
        defaults: { resolutionMode: 'd100', tasks },
        stub: { resolutionMode: 'd100', rules: { progressiveEvents: false }, tasks },
        settled: { resolutionMode: 'd100', tasks: tasks.slice(0, 1) },
      },
    },
    environments: [
      minority('d1', 'defaults'),
      plain('d2', 'defaults'),
      plain('d3', 'defaults'),
      minority('s1', 'stub'),
      plain('s2', 'stub'),
      plain('s3', 'stub'),
      minority('x1', 'settled'),
    ],
  });
  assert.equal(rulesOf(result, 'defaults'), undefined, 'the defaults are not written');
  assert.deepEqual(rulesOf(result, 'stub'), { progressiveEvents: false });
  const checked = [];
  for (const environment of result.environments) {
    const slice = result.gatheringConfig.systems[environment.craftingSystemId];
    for (const runtimeTask of slice.tasks) {
      const now = normalizeGatheringRules(slice.rules ?? {});
      assert.deepEqual(
        rulesAt140(slice.rules, environment, runtimeTask),
        now,
        `${environment.id} ${runtimeTask.id}`
      );
      checked.push(`${environment.id}:${runtimeTask.id}`);
    }
  }
  assert.equal(checked.length, 19);
});

test('the old spellings strip and vote: event and hazard limits, and the hazard selection', () => {
  const hazardBest = { hazardSelectionMode: 'highestRankedDrop' };
  const result = settle({
    gatheringConfig: { systems: { s: { resolutionMode: 'd100', tasks: [] } } },
    environments: [
      place('a', 's', { ...hazardBest, hazardLimit: 2 }),
      place('b', 's', { ...hazardBest, eventLimit: 3 }),
      place('c', 's', { eventSelectionMode: 'allDrops' }),
    ],
  });
  assert.equal(rulesOf(result, 's').eventSelectionMode, 'highestRankedDrop');
  assert.ok(result.environments.every((environment) => !holdsOwn(environment)));
  assert.deepEqual(
    reportOf(result).places.map((entry) => entry.environmentId),
    ['c']
  );
});
