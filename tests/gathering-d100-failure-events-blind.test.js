/**
 * Failure ties in a blind place: the tied events happen on a failed d100 attempt, and neither the
 * response nor the player's own run names them or says that a failure caused them.
 */
import assert from 'node:assert/strict';
import { afterEach, it } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';

import { BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import { economyWorld } from './helpers/gatheringEconomyWorld.js';
import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';

const EVENTS = [
  { id: 'event-wolves', name: 'Wolves', dropRate: 0, enabled: true },
  { id: 'event-storm', name: 'Storm', dropRate: 20, enabled: true },
];
const TIES = [
  { eventId: 'event-wolves', mode: 'forced' },
  { eventId: 'event-storm', mode: 'chance', value: 50 },
];

let restore = null;
afterEach(() => {
  restore?.();
  restore = null;
});

/** One failed blind d100 attempt whose events all roll 50, its task holding `failureEvents`. */
async function blindFailure(failureEvents) {
  restore?.();
  restore = installTriggerGlobals().restore;
  const economy = economyWorld({
    selectionMode: 'blind',
    rolls: [1, 50, 50, 50],
    mode: 'd100',
    events: EVENTS,
    check: { d100: { failureRule: 'natural1' } },
  });
  economy.world.environments[0].rules = {
    ...economy.world.environments[0].rules,
    eventSelectionMode: 'allDrops',
  };
  const { tasks } = economy.world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[
    BLIND_SYSTEM_ID
  ];
  tasks[0].failureEvents = failureEvents;
  const started = await economy.start();
  const response = await economy.execute(started);
  return { response, run: economy.run(started.runId) };
}

const eventCount = (run) =>
  run.executionJournal.effects.find(({ effectId }) => effectId === 'events').receipt.eventCount;

it('happens in a blind place, and tells the player only how many events happened', async () => {
  const untied = await blindFailure([]);
  assert.equal(untied.run.status, 'failed');
  assert.equal(eventCount(untied.run), 0, 'untied, neither event happens');

  const { response, run } = await blindFailure(TIES);
  assert.equal(run.status, 'failed');
  assert.equal(eventCount(run), 2);
  const secrets = ['forced', 'failureChance', 'failureEvents', 'Wolves', 'Storm', 'event-'];
  for (const [where, value] of Object.entries({ response, run })) {
    for (const secret of secrets) {
      assert.equal(JSON.stringify(value).includes(secret), false, `${secret} is in the ${where}`);
    }
  }
});
