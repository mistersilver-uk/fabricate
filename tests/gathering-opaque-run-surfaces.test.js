/**
 * Every exit through which a player's client receives a blind run sends the same bytes for paired
 * worlds that differ only in the drawn task's own facts, while the GM's start response tells them
 * apart. The player's own stamina is the one fact a run may report, so no pair varies it.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BLIND_GM,
  BLIND_PLAYER,
  MODIFIER,
  cancelledSurfaces,
  immediateSurfaces,
  relayedStart,
  timedSurfaces,
  versionedSurfaces,
} from './helpers/gatheringOpaqueSurfaces.js';

const ROW = { id: 'task-silver-row', componentId: 'comp-ore', quantity: 1, dropRate: 100 };
const NODES = { enabled: true, max: 3, current: 3, depletionTiming: 'onStart' };
const quiet = (id) => ({ id, name: `Event ${id}`, enabled: true, dropRate: 0 });

// Each pair leaves the draw, the haul and attemptability unchanged.
const PAIRS = {
  'event count': [{ events: [quiet('a')] }, { events: [quiet('a'), quiet('b'), quiet('c')] }],
  'drop row count': [
    {},
    {
      taskFields: {
        dropRows: [ROW, { ...ROW, id: 'row-b', dropRate: 1 }, { ...ROW, id: 'row-c', dropRate: 1 }],
      },
    },
  ],
  'character modifier': [
    {},
    {
      taskFields: {
        dropRows: [
          { ...ROW, characterModifiers: [{ id: 'ref', modifierId: MODIFIER.id, operator: '+' }] },
        ],
      },
    },
  ],
  'risk override': [{}, { after: (task) => ({ ...task, riskOverride: 'extreme' }) }],
  'node flags': [
    { taskFields: { nodes: { ...NODES, respawn: { policy: 'manual' } } } },
    { taskFields: { nodes: { ...NODES, respawn: { policy: 'nonRegenerating' } } } },
  ],
};

const immediate = ({ taskFields = {}, ...options }, viewer = BLIND_PLAYER) =>
  immediateSurfaces({ ...options, taskFields }, viewer);

function assertSame(label, left, right) {
  assert.deepEqual(Object.keys(left), Object.keys(right), label);
  for (const [surface, value] of Object.entries(left)) {
    assert.equal(
      JSON.stringify(value),
      JSON.stringify(right[surface]),
      `${label}: the ${surface} differs`
    );
  }
}

test('an immediate blind attempt sends a player the same bytes on every surface', async () => {
  for (const [fact, [left, right]] of Object.entries(PAIRS)) {
    const [a, b] = [await immediate(left), await immediate(right)];
    assert.equal(a['start response'].accepted, true, fact);
    assert.equal(b['start response'].accepted, true, fact);
    assert.ok(a['chat card'].length > 0, `${fact}: a chat card was posted`);
    assert.ok(a['completion hook'].length > 0, `${fact}: the hook fired`);
    assertSame(fact, a, b);
    const [gmA, gmB] = [await immediate(left, BLIND_GM), await immediate(right, BLIND_GM)];
    assert.notEqual(
      JSON.stringify(gmA['start response']),
      JSON.stringify(gmB['start response']),
      `${fact}: the GM control`
    );
  }
});

test('a timed blind attempt sends a player the same bytes from its start to its completion', async () => {
  for (const [fact, [left, right]] of Object.entries(PAIRS)) {
    const [a, b] = [await timedSurfaces(left), await timedSurfaces(right)];
    assert.equal(a['waiting start response'].state, 'waitingTime', fact);
    assert.equal(a['timed completion response'].length, 1, `${fact}: the run matured`);
    assertSame(fact, a, b);
  }
});

test('a cancelled blind run sends a player the same bytes', async () => {
  for (const [fact, [left, right]] of Object.entries(PAIRS)) {
    const [a, b] = [await cancelledSurfaces(left), await cancelledSurfaces(right)];
    assert.equal(a['cancellation response'].length, 1, `${fact}: the run was cancelled`);
    assertSame(fact, a, b);
  }
});

test('a versioned blind start, its roll prompt and its cancel send a player the same bytes', async () => {
  for (const [fact, [left, right]] of Object.entries(PAIRS)) {
    const [a, b] = [await versionedSurfaces(left), await versionedSurfaces(right)];
    assert.equal(a['versioned ready start response'].state, 'ready', fact);
    assert.equal(a['roll prompt'].required, true, `${fact}: a roll is prompted`);
    assert.equal(a['versioned cancellation response'].cancelled, true, `${fact}: it cancelled`);
    assert.equal(a['versioned cancellation response'].run.taskId, null, `${fact}: no task id`);
    assertSame(fact, a, b);
  }
});

test('a relayed blind start answers a player sender as a direct start does', async () => {
  for (const [fact, [left, right]] of Object.entries(PAIRS)) {
    const [a, b] = [await relayedStart(left), await relayedStart(right)];
    assert.equal(a.relayed?.state, 'waitingTime', `${fact}: the relay started the run`);
    assert.equal(JSON.stringify(a.relayed), JSON.stringify(a.direct), `${fact}: relay and direct`);
    assert.equal(JSON.stringify(a.relayed), JSON.stringify(b.relayed), `${fact}: the pair`);
  }
});

test('an opaque run carries no character modifier contribution, risk of its own or node detail', async () => {
  const { taskFields } = PAIRS['character modifier'][1];
  const surfaces = await immediate({
    taskFields: { ...taskFields, nodes: { ...NODES, respawn: { policy: 'nonRegenerating' } } },
    after: (task) => ({ ...task, riskOverride: 'extreme' }),
  });
  const { run } = surfaces['start response'];
  const text = JSON.stringify(surfaces);
  assert.equal(text.includes('characterModifierSnapshot'), false, 'no modifier snapshot at all');
  assert.equal(text.includes('extreme'), false, "the task's risk override");
  assert.equal(text.includes('nonRegenerating'), false, "the task's node flags");
  assert.equal(run.economyEvidence.risk, 'unsafe', "the place's risk");
  assert.equal(run.riskLevel, 'unsafe');
  assert.equal(run.economyEvidence.nodes, undefined, 'a task pool is absent');
  assert.equal(surfaces['completion hook'][0].riskLevel, 'unsafe');
});
