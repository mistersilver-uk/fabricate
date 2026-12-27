/**
 * Progressive gathering's ordinary event roll, through the real engine: it rolls unless the rules
 * store `progressiveEvents: false`, which stops only that roll and never a trigger-forced event; a
 * run started before Progressive rolled events, stored as the released build stored it, rolls none
 * when it matures; and an attempt an event fails awards nothing and records why.
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { voidedByEvent } from '../src/systems/gatheringOutcomeEvents.js';

import { BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import { economyWorld } from './helpers/gatheringEconomyWorld.js';
import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';
import { storeSnapshotsAsReleasedBuild } from './helpers/releasedBuildComposition.js';

const QUAKE = { id: 'event-quake', name: 'Quake', dropRate: 0, enabled: true };
const ALWAYS = { type: 'rollTotal', operator: '>=', value: 1 };
const FORCE_QUAKE = {
  id: 'force-quake',
  condition: ALWAYS,
  outcome: 'none',
  breakTools: false,
  forceEventId: QUAKE.id,
};

let restore = null;
afterEach(() => {
  restore?.();
  restore = null;
});

/** A passing Progressive world with a certain event under `eventPolicy`, its rules `rules`. */
function progressiveWorld({ rules = null, eventPolicy = 'successWithEvent', ...options } = {}) {
  restore = installTriggerGlobals().restore;
  const economy = economyWorld({ passes: true, mode: 'progressive', eventPolicy, ...options });
  const slice = economy.world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[BLIND_SYSTEM_ID];
  slice.rules = { ...slice.rules, eventPolicy, ...rules };
  return economy;
}

/** One attempt from start to its terminal record, the run released-built when `released`. */
async function attempt(economy, { released = false } = {}) {
  const started = await economy.start();
  if (released) await storeSnapshotsAsReleasedBuild(economy.world);
  const snapshot = economy.run(started.runId)?.economyEvidence?.runtimeSnapshot ?? null;
  const result = await economy.execute(started);
  const [record] = economy.world.actor.flags.fabricate.gatheringRuns.history;
  const events = record.checkResult?.events ?? [];
  const ordinary = events.filter((event) => !event.forced);
  return { snapshot, result, record, events, ordinary };
}

test('a Progressive attempt rolls its ordinary event while the rules store no switch', async () => {
  for (const rules of [null, { progressiveEvents: true }, { progressiveEvents: 0 }]) {
    const { ordinary } = await attempt(progressiveWorld({ rules }));
    assert.deepEqual(
      ordinary.map((event) => event.id),
      ['event-rockfall'],
      JSON.stringify(rules)
    );
  }
});

test('progressiveEvents false stops the ordinary roll, leaving the award as it was', async () => {
  const on = await attempt(progressiveWorld());
  const off = await attempt(progressiveWorld({ rules: { progressiveEvents: false } }));
  assert.deepEqual(off.events, [], 'no event, not even a certain one');
  assert.equal(off.result.run.status, 'succeeded');
  assert.deepEqual(
    off.record.resultGroups?.map((group) => group.id),
    on.record.resultGroups?.map((group) => group.id),
    'the same award either way'
  );
});

test('the switch stops only Progressive: another mode still rolls its event', async () => {
  const economy = progressiveWorld({ rules: { progressiveEvents: false }, mode: 'simple' });
  const { ordinary } = await attempt(economy);
  assert.deepEqual(
    ordinary.map((event) => event.id),
    ['event-rockfall']
  );
});

test('a trigger still forces its event with the switch off, and its rule still fails', async () => {
  const forced = (eventPolicy) =>
    attempt(
      progressiveWorld({
        rules: { progressiveEvents: false },
        eventPolicy,
        events: [QUAKE],
        triggers: [FORCE_QUAKE],
      })
    );
  const kept = await forced('successWithEvent');
  assert.deepEqual(
    kept.events.map(({ id, forced: isForced }) => [id, isForced]),
    [[QUAKE.id, true]]
  );
  assert.equal(kept.result.run.status, 'succeeded');
  const failed = await forced('failureWithEvent');
  assert.equal(failed.result.run.status, 'failed', 'failureWithEvent still fails the attempt');
});

test('a run started before Progressive rolled events rolls none when it matures', async () => {
  const live = await attempt(progressiveWorld({ timed: true }));
  assert.equal(live.ordinary.length, 1, 'a run started now stamps events on, and rolls one');
  assert.equal(live.snapshot.rules.progressiveEvents, true);
  const released = await attempt(progressiveWorld({ timed: true }), { released: true });
  assert.deepEqual(released.events, [], 'the released build stamped nothing, so it reads off');
  assert.equal(released.result.run.status, 'succeeded');
});

test('a snapshot stamps the switch only for a Progressive run with events on', async () => {
  for (const options of [{ mode: 'simple' }, { rules: { progressiveEvents: false } }]) {
    const { snapshot } = await attempt(progressiveWorld({ timed: true, ...options }));
    assert.ok(!Object.hasOwn(snapshot.rules, 'progressiveEvents'), JSON.stringify(options));
  }
});

test('an event that fails a Progressive attempt voids its award and says so', async () => {
  const cases = [
    ['ordinary', { eventPolicy: 'failureWithEvent' }],
    [
      'forced',
      {
        eventPolicy: 'failureWithEvent',
        rules: { progressiveEvents: false },
        events: [QUAKE],
        triggers: [FORCE_QUAKE],
      },
    ],
  ];
  for (const [label, options] of cases) {
    const economy = progressiveWorld(options);
    const { result, record } = await attempt(economy);
    assert.equal(result.run.status, 'failed', label);
    assert.deepEqual(record.resultGroups ?? [], [], `${label}: no set is awarded`);
    assert.equal(record.checkResult.resolutionMeta?.voidedBy, 'event', label);
    assert.deepEqual(economy.world.created, [], `${label}: nothing is created`);
  }
});

test('only a failed Progressive outcome is voided, its reading kept', () => {
  const meta = { awardedResultIds: ['r'], remaining: 2 };
  const outcome = {
    status: 'failed',
    resultGroups: [{ id: 'g' }],
    checkResult: { resolutionMeta: meta },
  };
  const progressive = { resolutionMode: 'progressive' };
  const voided = voidedByEvent(progressive, true, outcome);
  assert.deepEqual(voided.resultGroups, []);
  assert.deepEqual(voided.checkResult.resolutionMeta, { ...meta, voidedBy: 'event' });
  assert.equal(voidedByEvent(progressive, false, outcome), outcome, 'no event failed it');
  assert.equal(voidedByEvent({ resolutionMode: 'routed' }, true, outcome), outcome, 'another mode');
});
