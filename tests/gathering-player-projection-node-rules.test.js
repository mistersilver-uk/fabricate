/**
 * What a player's browser receives when two worlds differ only in a task's respawn rule, its
 * amount and the system's node pool defaults: nothing in a blind place, and in a transparent place
 * only the pool facts and respawn time a player already sees.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { byCodePoint } from './helpers/codePointOrder.js';
import {
  GM,
  PLAYER,
  holds,
  plainTask,
  playerPayload,
  playerWorld,
} from './helpers/gatheringPlayerWorld.js';

const DEFAULTS_MAX = 8111;
const DAY = { intervalUnit: 'days', intervalAmount: 1 };

/** A world whose plain task's pool respawns by `rule`, with stored `defaults`. */
function nodeWorld({ rule, defaults, selectionMode, ownNode = false, enabled = true }) {
  const respawn = { policy: 'overTime', ...DAY, ...rule };
  const nodes = { enabled: true, max: 6, current: 6, depletionTiming: 'onStart', respawn };
  const stored = { ...nodes, current: 2, respawn: { ...respawn, lastEvaluatedWorldTime: 0 } };
  return playerWorld({
    selectionMode,
    tasks: [plainTask('plain-task', { nodes }), plainTask('other-task')],
    economy: { stamina: { enabled: true }, nodes: { enabled: true, defaults } },
    env: { enabled, ...(ownNode && { nodeRuntime: { 'plain-task': stored } }) },
  });
}

const PAIR = [
  { rule: { gainMode: 'guaranteed', gainAmount: 3 }, defaults: { max: DEFAULTS_MAX } },
  {
    rule: { gainMode: 'refill' },
    defaults: { max: 2, respawn: { policy: 'overTime', gainMode: 'refill', ...DAY } },
  },
];

/** The control: the two worlds store a different rule, amount and defaults. */
function assertWorldsDiffer(worlds, label) {
  const [a, b] = worlds.map((world) => JSON.stringify(world.service._config()));
  for (const fact of ['"gainAmount":3', '"gainMode":"refill"', `"max":${DEFAULTS_MAX}`]) {
    assert.notEqual(a.includes(fact), b.includes(fact), `${label}: the worlds differ in ${fact}`);
  }
}

/** Every leaf of `value` by its path, arrays by index. */
function leaves(value, prefix = '', out = new Map()) {
  if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) leaves(entry, `${prefix}.${key}`, out);
  } else {
    out.set(prefix, value);
  }
  return out;
}

/** The paths at which two payloads differ, each array index written as `[]`. */
function differingPaths(left, right) {
  const [a, b] = [leaves(left), leaves(right)];
  const paths = new Set();
  for (const path of new Set([...a.keys(), ...b.keys()])) {
    if (a.get(path) !== b.get(path)) paths.add(path.replaceAll(/\.\d+(?=\.|$)/g, '[]'));
  }
  return [...paths].sort(byCodePoint);
}

test("a blind place sends a player nothing of a task's respawn rule or the defaults", async () => {
  for (const ownNode of [false, true]) {
    const label = ownNode ? 'with its own stored pool' : 'with no stored pool';
    const worlds = await Promise.all(
      PAIR.map((side) => nodeWorld({ ...side, selectionMode: 'blind', ownNode }))
    );
    const [a, b] = await Promise.all(worlds.map((world) => playerPayload(world)));
    assert.equal(JSON.stringify(a), JSON.stringify(b), label);
    assert.equal(holds(JSON.stringify(a), DEFAULTS_MAX), false, label);
    const [gmA, gmB] = await Promise.all(worlds.map((world) => playerPayload(world, GM)));
    assert.equal(JSON.stringify(gmA), JSON.stringify(gmB), `${label}: nor does a GM's`);
    assertWorldsDiffer(worlds, label);
  }
});

// The exact paths at which a transparent place may differ: none, because a row's pool facts and
// respawn time read neither the rule's amount nor the defaults, and both rules share an interval.
const TRANSPARENT_DIFFERENCES = [];

test('a transparent place differs only where its pool facts already do', async () => {
  for (const ownNode of [false, true]) {
    const worlds = await Promise.all(
      PAIR.map((side) => nodeWorld({ ...side, selectionMode: 'targeted', ownNode }))
    );
    const [a, b] = await Promise.all(worlds.map((world) => playerPayload(world, PLAYER)));
    assert.deepEqual(differingPaths(a, b), TRANSPARENT_DIFFERENCES, String(ownNode));
    const moved = structuredClone(a);
    moved.listing.environments[0].tasks[0].rich.nodes.max = 99;
    const path = '.listing.environments[].tasks[].rich.nodes.max';
    assert.deepEqual(differingPaths(a, moved), [path], 'the control: a changed pool is found');
    assert.equal(holds(JSON.stringify(a), DEFAULTS_MAX), false, String(ownNode));
    assertWorldsDiffer(worlds, String(ownNode));
  }
});

test('a disabled place sends a player nothing of the rule or the defaults', async () => {
  for (const selectionMode of ['blind', 'targeted']) {
    const worlds = await Promise.all(
      PAIR.map((side) => nodeWorld({ ...side, selectionMode, enabled: false }))
    );
    const [a, b] = await Promise.all(worlds.map((world) => playerPayload(world)));
    assert.equal(a.listing.environments.length, 1, `${selectionMode}: the place is listed`);
    assert.deepEqual(a.listing.environments[0].tasks ?? [], [], `${selectionMode}: identity only`);
    assert.equal(JSON.stringify(a), JSON.stringify(b), selectionMode);
    assert.equal(holds(JSON.stringify(a), DEFAULTS_MAX), false, selectionMode);
    assertWorldsDiffer(worlds, selectionMode);
  }
});

test('the defaults are read only through the economy read', async () => {
  const world = await nodeWorld({ ...PAIR[0], selectionMode: 'targeted' });
  assert.equal(world.service.systemEconomy('system-test').nodes.defaults.max, DEFAULTS_MAX);
});
