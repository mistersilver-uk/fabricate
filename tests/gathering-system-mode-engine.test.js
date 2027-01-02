/**
 * A system that stores its Gathering Resolution Mode resolves every composed task in that mode,
 * through real composition and the real engine, against the unchanged-world golden.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { WORLD_CASES } from './fixtures/gatheringModeWorldCases.js';
import { runWorldAttempt, withoutOwnRewardSelection } from './helpers/gatheringModeWorld.js';

const GOLDEN = JSON.parse(
  readFileSync(new URL('fixtures/gatheringModeWorldGolden.json', import.meta.url), 'utf8')
);

function worldCase(label, overrides = {}) {
  const found = WORLD_CASES.find((entry) => entry.label === label);
  return { ...found, ...overrides };
}

/** The golden's record of `label`'s `index`th attempt, as the legacy world resolved it, less the
 * task's own reward selection `1.41.0` retired. */
function goldenAttempt(label, index) {
  return withoutOwnRewardSelection(JSON.parse(GOLDEN[label][index]));
}

async function attempt(base, index, overrides) {
  const target = worldCase(base, overrides);
  const systemIndex = WORLD_CASES.findIndex((entry) => entry.label === base);
  return runWorldAttempt(target, target.attempts[index], systemIndex);
}

/** Whether nothing was spent: stamina, node pool, awards and commit hooks all untouched. */
function assertNothingSpent(result) {
  assert.equal(result.stamina.current, result.stamina.max, 'no stamina spent');
  assert.equal(result.nodes, null, 'no node depleted');
  assert.deepEqual(result.awards, []);
  assert.deepEqual(result.hooks, []);
  assert.equal(result.status, null, 'no run recorded');
}

const STRAIGHT_ONLY = 'straight only, no check flag';

for (const [index, timing] of [
  [0, 'immediate'],
  [1, 'timed'],
]) {
  test(`a stored simple mode awards a straight task's results without a roll, ${timing}`, async () => {
    const legacy = goldenAttempt(STRAIGHT_ONLY, index);
    const result = await attempt(STRAIGHT_ONLY, index, { slice: { resolutionMode: 'simple' } });

    assert.equal(result.state, legacy.state);
    assert.deepEqual(result.awards, legacy.awards);
    assert.deepEqual(result.stamina, legacy.stamina);
    assert.deepEqual(result.nodes, legacy.nodes);
    assert.deepEqual(result.resolution, { kind: 'none', mode: 'simple' });
    const [published] = result.published;
    assert.equal(published.task.resolutionMode, 'simple');
    assert.equal(published.task.checkEnabled, false, 'Simple is check-off only');
  });
}

test('a stored simple mode stays check-off whatever the stored check flag says', async () => {
  const result = await attempt(STRAIGHT_ONLY, 0, {
    slice: { resolutionMode: 'simple' },
    check: { enabled: true },
  });
  assert.equal(result.published[0].task.checkEnabled, false);
  assert.deepEqual(result.resolution, { kind: 'none', mode: 'simple' });
});

for (const mode of ['d100', 'routed', 'progressive']) {
  test(`a stored ${mode} mode with its check switched off refuses at start, spending nothing`, async () => {
    const result = await attempt('uniform d100', 0, {
      slice: { resolutionMode: mode },
      check: { enabled: false },
    });
    assert.equal(result.state, 'GATHERING_CHECK_OFF');
    assertNothingSpent(result);
  });
}

test('a stored mode beats each task’s own: a straight task in a d100 system is not straight', async () => {
  const result = await attempt('mixed', 1, { slice: { resolutionMode: 'd100' } });
  assert.equal(result.state, 'TASK_MISCONFIGURED');
  assertNothingSpent(result);
});

test('a task already in the stored mode resolves as the legacy world did, stamped', async () => {
  const legacy = goldenAttempt('mixed', 0);
  const result = await attempt('mixed', 0, { slice: { resolutionMode: 'd100' } });
  const { checkEnabled, ...task } = result.published[0].task;

  assert.equal(
    checkEnabled,
    true,
    'the raw fixture system, with no check flag, reads its check as on'
  );
  assert.deepEqual({ ...result, published: [] }, { ...legacy, published: [] });
  assert.deepEqual(task, legacy.published[0].task);
});

for (const resolutionMode of ['straight', 'bogus', null]) {
  for (const enabled of [true, false]) {
    test(`below the upgrade, a slice storing ${resolutionMode} refuses every start, check ${enabled ? 'on' : 'off'}`, async () => {
      for (const label of ['uniform routed', 'uniform d100']) {
        const result = await attempt(label, 0, { slice: { resolutionMode }, check: { enabled } });
        assert.equal(result.state, 'GATHERING_NOT_UPGRADED', label);
        assertNothingSpent(result);
      }
    });
  }
}

test('a run task with no mode fails closed: the check descriptor refuses, never d100', async () => {
  const { GatheringEngine } = await import('../src/systems/GatheringEngine.js');
  const engine = Object.create(GatheringEngine.prototype);
  for (const resolutionMode of [null, undefined, '']) {
    assert.throws(
      () => engine._versionedCheckDescriptor({ run: { taskId: 't' }, task: { resolutionMode } }),
      (error) => error.code === 'GATHERING_NOT_UPGRADED',
      String(resolutionMode)
    );
  }
});
