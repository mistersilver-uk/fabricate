/**
 * The manager's current weather and time of day over two systems: a change reaches every system
 * that offers the value, as the public setter's does, and touches no other current condition.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { openGatheringWorld } from '../helpers/gatheringConfigWriters.js';

const kind = (current, ids) => ({ enabled: true, current, values: ids.map((id) => ({ id })) });

/** `sys2` offers rain and has its own night; `sys3` offers no rain. */
function world() {
  const opened = openGatheringWorld();
  const { systems } = opened.settings.gatheringConfig;
  systems.sys2.conditions = {
    weather: { ...kind('clear', ['clear', 'rain']), enabled: false },
    timeOfDay: kind('night', ['day', 'night']),
  };
  systems.sys3 = {
    resolutionMode: 'simple',
    conditions: { weather: kind('clear', ['clear']), timeOfDay: kind('day', ['day']) },
  };
  return opened;
}
const currents = ({ settings }) => {
  const { conditions, systems } = settings.gatheringConfig;
  const own = Object.values(systems).map((system) => [
    system.conditions.weather.current,
    system.conditions.timeOfDay.current,
  ]);
  return [[conditions.weather, conditions.timeOfDay], ...own];
};

describe('the manager sets the current conditions', () => {
  it('in every system offering the value, switched off or not, as the public setter does', async () => {
    const expected = [
      ['rain', 'day'],
      ['rain', 'day'],
      ['rain', 'night'],
      ['clear', 'day'],
    ];
    const manager = world();
    await manager.store.updateGatheringConditions({ systemId: 'sys1', weather: 'rain' });
    assert.deepEqual(currents(manager), expected);
    const api = world();
    await api.rich.setConditions({ weather: 'rain' });
    assert.deepEqual(currents(api), expected);
  });

  it('and leaves the other kind of the world alone when the edited system differs', async () => {
    const opened = world();
    await opened.store.updateGatheringConditions({ systemId: 'sys2', weather: 'rain' });
    assert.deepEqual(currents(opened)[0], ['rain', 'day'], 'the world stays in daytime');
  });

  it('to nothing the selected system does not offer', async () => {
    const opened = world();
    await opened.store.updateGatheringConditions({ systemId: 'sys3', weather: 'rain' });
    assert.deepEqual(currents(opened), [
      ['clear', 'day'],
      ['clear', 'day'],
      ['clear', 'night'],
      ['clear', 'day'],
    ]);
  });
});
