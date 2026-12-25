/**
 * Every gathering start goes through the Journal run authority on the active GM. With no GM
 * connected it is refused before anything is written, in every mode, clear and blind, and a start
 * that names no lifecycle version is refused the same way, with a GM or without.
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import {
  createGatheringJournalRunOperations,
  createJournalRunCommandService,
  installGatheringJournalRunAuthority,
} from '../src/systems/journalRunCommands.js';

import { BLIND_ENVIRONMENT_ID, BLIND_GM, BLIND_PLAYER } from './helpers/gathering-blind-runs.js';
import { TASK_ID, economyWorld } from './helpers/gatheringEconomyWorld.js';
import { replicatedAuthorityFixture } from './helpers/replicatedJournalAuthority.js';

const MODES = {
  simple: { passes: false },
  routed: { passes: false, mode: 'routed' },
  progressive: { passes: false, mode: 'progressive' },
  d100: { check: { d100: { failureRule: 'threshold', failureBelow: 50 } } },
};

afterEach(() => {
  delete globalThis.ChatMessage;
});

/** A world whose start goes through the real command service, counting every kind of write. */
function startWorld({ mode, selectionMode, gmConnected }) {
  const { world } = economyWorld({ selectionMode, chat: true, ...MODES[mode] });
  const writes = { actor: 0, chat: 0, hooks: 0 };
  const setFlag = world.actor.setFlag.bind(world.actor);
  world.actor.setFlag = async (...args) => {
    writes.actor += 1;
    return setFlag(...args);
  };
  const count = (kind) => () => {
    writes[kind] += 1;
  };
  Object.assign(globalThis, { ChatMessage: { getSpeaker: () => ({}), create: count('chat') } });
  world.engine.hookPublisher = new Proxy({}, { get: () => count('hooks') });
  const gm = gmConnected ? () => BLIND_GM : () => null;
  const users = new Map([BLIND_GM, BLIND_PLAYER].map((user) => [user.id, user]));
  const services = {};
  const operations = createGatheringJournalRunOperations({
    engine: world.engine,
    runManager: world.runManager,
    getService: () => services.current,
    getUser: (id) => users.get(id) ?? null,
  });
  let sequence = 0;
  services.current = createJournalRunCommandService({
    authority: replicatedAuthorityFixture({ electedGM: gm }).authority,
    operations: { gathering: operations },
    currentUser: gmConnected ? gm : () => BLIND_PLAYER,
    activeGM: gm,
    getUser: (id) => users.get(id) ?? null,
    resolveUuid: async (uuid) => (uuid === world.actor.uuid ? world.actor : null),
    emit: () => {},
    randomId: () => `request-${++sequence}`,
    timeoutMs: 1000,
  });
  installGatheringJournalRunAuthority({
    engine: world.engine,
    service: services.current,
    evaluatePreparedRunCheck: () => ({ engineEvaluated: true, success: false, data: {} }),
  });
  const start = (version = { lifecycleVersion: 1 }) =>
    world.engine.requestStart({
      actor: world.actor,
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: selectionMode === 'blind' ? null : TASK_ID,
      ...version,
    });
  const settings = world.settingWrites.length;
  const stored = () => ({
    ...writes,
    settings: world.settingWrites.length - settings,
    runs: world.runManager.getActiveRuns(world.actor).length,
  });
  return { start, stored };
}

const NOTHING = { actor: 0, chat: 0, hooks: 0, settings: 0, runs: 0 };
const CASES = Object.keys(MODES).flatMap((mode) =>
  ['targeted', 'blind'].map((selectionMode) => ({ mode, selectionMode }))
);

test('with no GM connected a start in any mode, clear or blind, writes nothing', async () => {
  for (const { mode, selectionMode } of CASES) {
    const world = startWorld({ mode, selectionMode, gmConnected: false });
    const refused = await world.start();
    assert.equal(refused.success, false, `${mode} ${selectionMode}`);
    assert.equal(refused.reason, 'active-gm-missing', `${mode} ${selectionMode}`);
    assert.deepEqual(world.stored(), NOTHING, `${mode} ${selectionMode}`);
  }
});

test('the same start with the GM connected does write, so the counts can see a write', async () => {
  for (const { mode, selectionMode } of CASES) {
    const world = startWorld({ mode, selectionMode, gmConnected: true });
    const started = await world.start();
    assert.equal(started.success, true, `${mode} ${selectionMode}: ${JSON.stringify(started)}`);
    const stored = world.stored();
    assert.ok(stored.actor > 0, `${mode} ${selectionMode}: the start wrote the actor`);
    assert.equal(stored.runs, 1, `${mode} ${selectionMode}`);
  }
});

test('a start that names no lifecycle version is refused and writes nothing, GM or not', async () => {
  for (const { mode, selectionMode } of CASES) {
    for (const gmConnected of [true, false]) {
      const world = startWorld({ mode, selectionMode, gmConnected });
      const refused = await world.start({});
      const label = `${mode} ${selectionMode} gm:${gmConnected}`;
      assert.equal(refused.success, false, label);
      assert.equal(refused.code, 'LIFECYCLE_VERSION_REQUIRED', label);
      assert.equal(typeof refused.message, 'string', `${label}: the refusal states its reason`);
      assert.deepEqual(world.stored(), NOTHING, label);
    }
  }
});
