/**
 * `taskEnvironmentEntries`: which of a system's environments list a gathering task, in which
 * composition state, which of them wait on conditions, and that its count is the active set.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { activeEnvironmentsForRecord } from '../src/systems/gatheringComposition.js';
import { taskEnvironmentEntries } from '../src/ui/model/gatheringTaskEnvironments.js';

const SYSTEM = 's1';
const task = { id: 't1', enabled: true, biomes: ['forest'], weather: [] };
const rainyTask = { ...task, weather: ['rain'] };
const settings = { weather: { enabled: true, current: 'clear' }, timeOfDay: { enabled: true } };

const env = (id, extra = {}) => ({
  id,
  craftingSystemId: SYSTEM,
  enabled: true,
  biomes: ['forest'],
  ...extra,
});

const MATRIX = [
  env('auto-match'),
  env('manual-unmatched', {
    compositionMode: 'manual',
    biomes: ['desert'],
    enabledTaskIds: ['t1'],
  }),
  env('forced', { biomes: ['desert'], forcedTaskIds: ['t1'] }),
  env('excluded', { disabledTaskIds: ['t1'] }),
  env('no-match', { biomes: ['desert'] }),
  env('switched-off', { enabled: false }),
  env('other-system', { craftingSystemId: 's2' }),
  env('unowned', { craftingSystemId: '' }),
];

function entriesFor(record, environments = MATRIX, conditionSettings = settings) {
  return taskEnvironmentEntries({
    task: record,
    environments,
    systemId: SYSTEM,
    conditionSettings,
  });
}

/** The environments the engine-side reader counts, scoped as the browser scopes them. */
function activeIds(record, conditionSettings = settings) {
  const scoped = MATRIX.filter(
    (environment) =>
      environment.enabled !== false && String(environment.craftingSystemId || SYSTEM) === SYSTEM
  );
  return activeEnvironmentsForRecord(record, scoped, 'task', { conditionSettings }).map(
    (environment) => environment.id
  );
}

describe('taskEnvironmentEntries', () => {
  it('lists the including and excluding environments with their states', () => {
    const { entries, activeCount } = entriesFor(task);
    assert.deepEqual(
      entries.map(({ environment, state, waiting }) => [environment.id, state, waiting]),
      [
        ['auto-match', 'includedByMatch', false],
        ['manual-unmatched', 'includedNotMatching', false],
        ['forced', 'forceIncluded', false],
        ['excluded', 'excluded', false],
        ['unowned', 'includedByMatch', false],
      ]
    );
    assert.equal(activeCount, activeIds(task).length);
    assert.equal(activeCount, 4);
  });

  it('marks composed entries waiting while the conditions are unmet, and counts none', () => {
    const { entries, activeCount } = entriesFor(rainyTask);
    assert.deepEqual(
      entries.filter((entry) => entry.composed).map((entry) => entry.waiting),
      [true, true, true, true]
    );
    assert.equal(entries.find((entry) => entry.state === 'excluded').waiting, false);
    assert.equal(activeCount, activeIds(rainyTask).length);
    assert.equal(activeCount, 0);
  });

  it('agrees with the engine once the weather is on', () => {
    const raining = { ...settings, weather: { enabled: true, current: 'rain' } };
    assert.equal(
      entriesFor(rainyTask, MATRIX, raining).activeCount,
      activeIds(rainyTask, raining).length
    );
    assert.equal(entriesFor(rainyTask, MATRIX, raining).activeCount, 4);
  });

  it('lists nothing for a disabled task or no task', () => {
    assert.deepEqual(entriesFor({ ...task, enabled: false }), { entries: [], activeCount: 0 });
    assert.deepEqual(entriesFor(null), { entries: [], activeCount: 0 });
  });

  it("counts an environment with no system as nobody's when asked to", () => {
    const { entries } = taskEnvironmentEntries({
      task,
      environments: MATRIX,
      systemId: SYSTEM,
      unownedSystemId: '',
      conditionSettings: settings,
    });
    assert.ok(entries.every((entry) => entry.environment.id !== 'unowned'));
  });
});
