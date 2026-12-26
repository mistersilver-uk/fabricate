/**
 * An environmental event bound to a weather or time of day fires only while its system meets it,
 * through a real d100 attempt over the real rich-state service; a switched-off kind gates nothing.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { environment, makeEngine, makeRichState } from './helpers/gathering.js';

const SYSTEM = 'system-test';
const TASK = {
  id: 'task-plain',
  name: 'Bark',
  enabled: true,
  dropRows: [{ id: 'bark', componentId: 'herb', quantity: 1, dropRate: 100 }],
};
const EVENT = { id: 'event-bound', name: 'Flood', enabled: true, dropRate: 100 };
const BOUND = {
  weather: { requires: ['rain'], unmet: 'clear', met: 'rain', ids: ['clear', 'rain'] },
  timeOfDay: { requires: ['night'], unmet: 'day', met: 'night', ids: ['day', 'night'] },
};
const kindBlock = (enabled, current, ids) => ({
  enabled,
  current,
  values: ids.map((id) => ({ id, label: id })),
});

/** The ids of the events the attempt fired, for an event bound on `kind` alone. */
async function firedEvents(kind, { enabled, current }) {
  const conditions = {
    weather: kindBlock(true, 'clear', BOUND.weather.ids),
    timeOfDay: kindBlock(true, 'day', BOUND.timeOfDay.ids),
    [kind]: kindBlock(enabled, current, BOUND[kind].ids),
  };
  const event = { ...EVENT, [kind]: BOUND[kind].requires };
  const config = {
    systems: { [SYSTEM]: { resolutionMode: 'd100', tasks: [TASK], events: [event], conditions } },
  };
  const { service, system } = makeRichState({ systemId: SYSTEM, config, rolls: [1, 1, 1, 1] });
  const calls = {};
  const engine = makeEngine({ richState: service, system, env: environment(), calls });
  const result = await engine.startAttempt({
    viewer: { id: 'user-1', isGM: false },
    environmentId: 'env-test',
    taskId: TASK.id,
  });
  assert.equal(result.accepted, true);
  return (calls.terminal[0]?.payload?.checkResult?.events ?? []).map((fired) => fired.id);
}

describe('gathering event condition gate', () => {
  for (const [kind, { met, unmet }] of Object.entries(BOUND)) {
    it(`fires a ${kind}-bound event only while its ${kind} is met`, async () => {
      assert.deepEqual(await firedEvents(kind, { enabled: true, current: met }), ['event-bound']);
      assert.deepEqual(await firedEvents(kind, { enabled: true, current: unmet }), []);
    });

    it(`fires a ${kind}-bound event whatever the ${kind} while the kind is off`, async () => {
      for (const current of [met, unmet]) {
        assert.deepEqual(await firedEvents(kind, { enabled: false, current }), ['event-bound']);
      }
    });
  }
});
