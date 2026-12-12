import assert from 'node:assert/strict';
import test from 'node:test';

import { REASON, decide } from '../scripts/lib/prMergeGuard.js';
import { run } from '../scripts/merge-pr-safely.mjs';

const HEAD = 'a'.repeat(40);

function makePr(overrides = {}) {
  return {
    state: 'open',
    draft: false,
    mergeable: true,
    head: { sha: HEAD },
    base: { ref: 'main', sha: 'b'.repeat(40) },
    ...overrides,
  };
}

let nextId = 1;
function makeRun(overrides = {}) {
  return {
    id: nextId++,
    name: `check-${nextId}`,
    status: 'completed',
    conclusion: 'success',
    started_at: '2026-01-01T00:00:00Z',
    completed_at: '2026-01-01T00:05:00Z',
    ...overrides,
  };
}

function makeStatus(overrides = {}) {
  return {
    id: nextId++,
    context: 'ci/legacy',
    state: 'success',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeState(overrides = {}) {
  return {
    pr: makePr(),
    compare: { behind_by: 0, ahead_by: 1 },
    checkRuns: [makeRun({ name: 'test' })],
    statuses: [],
    required: [],
    expectHead: HEAD,
    ...overrides,
  };
}

function codes(decision) {
  return new Set(decision.reasons.map((r) => r.code));
}

function assertCodes(decision, expected) {
  assert.deepEqual(codes(decision), new Set(expected));
  assert.equal(decision.ok, expected.length === 0);
}

/** A fixed permutation: `step` must be coprime to the length. */
function permute(items, step) {
  return items
    .map((item, index) => ({ item, key: (index * step + 1) % items.length }))
    .toSorted((a, b) => a.key - b.key)
    .map((entry) => entry.item);
}

test('positive controls: plain pass, all neutral or skipped, zero statuses with runs', () => {
  assertCodes(decide(makeState()), []);
  const quiet = [
    makeRun({ name: 'a', conclusion: 'neutral' }),
    makeRun({ name: 'b', conclusion: 'skipped' }),
  ];
  assertCodes(decide(makeState({ checkRuns: quiet })), []);
  assertCodes(decide(makeState({ statuses: [] })), []);
  assertCodes(decide(makeState({ statuses: [makeStatus()] })), []);
});

test('each pull-request refusal carries its own code', () => {
  const cases = [
    [{ state: 'closed' }, REASON.notOpen],
    [{ draft: true }, REASON.draft],
    [{ mergeable: false }, REASON.notMergeable],
    [{ head: { sha: 'c'.repeat(40) } }, REASON.headMoved],
  ];
  for (const [prOverride, code] of cases) {
    assertCodes(decide(makeState({ pr: makePr(prOverride) })), [code]);
  }
  assertCodes(decide(makeState({ pr: makePr({ mergeable: null }) })), []);
});

test('a missing expected head is a usage refusal', () => {
  assertCodes(decide(makeState({ expectHead: undefined })), [REASON.missingExpectHead]);
});

test('a head behind its base, or an unreadable comparison, refuses', () => {
  for (const compare of [{ behind_by: 3 }, {}, { behind_by: '0' }, null]) {
    assertCodes(decide(makeState({ compare })), [REASON.behindBase]);
  }
});

test('every non-green conclusion and every unfinished run refuses', () => {
  const conclusions = ['failure', 'cancelled', 'timed_out', 'action_required', 'stale', null];
  for (const conclusion of conclusions) {
    const checkRuns = [makeRun({ name: 'test', conclusion })];
    assertCodes(decide(makeState({ checkRuns })), [REASON.checkNotGreen]);
  }
  for (const status of ['queued', 'in_progress']) {
    const checkRuns = [makeRun({ name: 'test', status, conclusion: null, completed_at: null })];
    assertCodes(decide(makeState({ checkRuns })), [REASON.checkNotGreen]);
  }
});

test('a legacy status that is not success refuses, including an unknown state', () => {
  for (const state of ['pending', 'failure', 'error', 'unrecognised']) {
    const statuses = [makeStatus({ state })];
    assertCodes(decide(makeState({ statuses })), [REASON.statusNotGreen]);
  }
  const superseded = [
    makeStatus({ state: 'pending', updated_at: '2026-01-01T00:00:00Z' }),
    makeStatus({ state: 'success', updated_at: '2026-01-01T01:00:00Z' }),
  ];
  assertCodes(decide(makeState({ statuses: superseded })), []);
});

test('a required check with no run or status refuses, and either satisfies it', () => {
  const required = ['test', 'ci/legacy', 'lint'];
  const statuses = [makeStatus({ context: 'ci/legacy' })];
  assertCodes(decide(makeState({ required, statuses })), [REASON.requiredCheckMissing]);
  const checkRuns = [makeRun({ name: 'test' }), makeRun({ name: 'lint' })];
  assertCodes(decide(makeState({ required, statuses, checkRuns })), []);
});

test('no check run at all refuses', () => {
  assertCodes(decide(makeState({ checkRuns: [] })), [REASON.noCheckRuns]);
});

test('the latest run per name decides, in either order and shuffled', () => {
  const older = { name: 'test', started_at: '2026-01-01T00:00:00Z' };
  const newer = { name: 'test', started_at: '2026-01-02T00:00:00Z' };
  const failThenPass = [
    makeRun({ ...older, conclusion: 'failure', completed_at: '2026-01-01T00:05:00Z' }),
    makeRun({ ...newer, conclusion: 'success', completed_at: '2026-01-02T00:05:00Z' }),
  ];
  const passThenFail = [
    makeRun({ ...older, conclusion: 'success', completed_at: '2026-01-01T00:05:00Z' }),
    makeRun({ ...newer, conclusion: 'failure', completed_at: '2026-01-02T00:05:00Z' }),
  ];
  const fillers = Array.from({ length: 8 }, (_, i) => makeRun({ name: `other-${i}` }));
  for (const [runs, expected] of [
    [failThenPass, []],
    [passThenFail, [REASON.checkNotGreen]],
  ]) {
    assertCodes(decide(makeState({ checkRuns: runs })), expected);
    assertCodes(decide(makeState({ checkRuns: runs.toReversed() })), expected);
    for (const step of [3, 7, 9]) {
      const checkRuns = permute([...runs, ...fillers], step);
      assertCodes(decide(makeState({ checkRuns })), expected);
    }
  }
  const tie = { name: 'test', completed_at: '2026-01-01T00:05:00Z' };
  const byId = [
    makeRun({ ...tie, id: 900, conclusion: 'failure' }),
    makeRun({ ...tie, id: 100, conclusion: 'success' }),
  ];
  assertCodes(decide(makeState({ checkRuns: byId })), [REASON.checkNotGreen]);
  assertCodes(decide(makeState({ checkRuns: byId.toReversed() })), [REASON.checkNotGreen]);
});

test('a multi-violation input returns every code', () => {
  const state = makeState({
    pr: makePr({ state: 'closed', draft: true, mergeable: false, head: { sha: 'd'.repeat(40) } }),
    compare: { behind_by: 2 },
    checkRuns: [makeRun({ name: 'test', conclusion: 'failure' })],
    statuses: [makeStatus({ state: 'error' })],
    required: ['lint'],
  });
  assertCodes(decide(state), [
    REASON.notOpen,
    REASON.draft,
    REASON.notMergeable,
    REASON.headMoved,
    REASON.behindBase,
    REASON.checkNotGreen,
    REASON.statusNotGreen,
    REASON.requiredCheckMissing,
  ]);
});

function pageOf(items, path) {
  const page = Number(new URL(path, 'https://x/').searchParams.get('page'));
  return items.slice((page - 1) * 100, page * 100);
}

function makeGh(state, { fail } = {}) {
  const calls = [];
  const gh = async (path, options = {}) => {
    calls.push({ path, ...options });
    if (fail && path.includes(fail)) throw new Error(`gh failed on ${fail}`);
    if (options.method === 'PUT') return { merged: true };
    if (path.includes('/check-runs')) return { check_runs: pageOf(state.checkRuns, path) };
    if (path.includes('/statuses')) return pageOf(state.statuses, path);
    if (path.includes('/rules/branches/')) {
      const checks = state.required.map((context) => ({ context }));
      const rules = [
        { type: 'required_status_checks', parameters: { required_status_checks: checks } },
      ];
      return pageOf(rules, path);
    }
    if (path.includes('/compare/')) return state.compare;
    return state.pr;
  };
  return { gh, calls };
}

const ARGV = ['--pr', '12', '--expect-head', HEAD, '--repo', 'o/r'];
const quiet = () => {};
const puts = (calls) => calls.filter((call) => call.method === 'PUT');
const codesOf = (reasons) => new Set(reasons.map((reason) => reason.code));

async function runWith(state, { argv = ARGV, fail } = {}) {
  const { gh, calls } = makeGh(state, { fail });
  const reasons = [];
  const exitCode = await run(argv, {
    gh,
    log: quiet,
    onRefuse: (refused) => {
      reasons.push(...refused);
    },
  });
  return { exitCode, calls, reasons };
}

test('a failing run only on page 2 is fetched and refuses', async () => {
  const checkRuns = [
    ...Array.from({ length: 100 }, (_, i) => makeRun({ name: `p1-${i}` })),
    ...Array.from({ length: 4 }, (_, i) => makeRun({ name: `p2-${i}` })),
    makeRun({ name: 'p2-red', conclusion: 'failure' }),
  ];
  const { exitCode, calls } = await runWith(makeState({ checkRuns }), {});
  assert.equal(exitCode, 1);
  const runPages = calls.filter((call) => call.path.includes('/check-runs'));
  assert.deepEqual(
    runPages.map((call) => new URL(call.path, 'https://x/').searchParams.get('page')),
    ['1', '2']
  );
  for (const call of runPages) {
    assert.equal(new URL(call.path, 'https://x/').searchParams.get('filter'), 'latest');
  }
  assert.equal(puts(calls).length, 0);
});

test('exactly 100 runs triggers a next-page request', async () => {
  const checkRuns = Array.from({ length: 100 }, (_, i) => makeRun({ name: `p1-${i}` }));
  const { exitCode, calls } = await runWith(makeState({ checkRuns }), {
    argv: [...ARGV, '--dry-run'],
  });
  assert.equal(exitCode, 0);
  assert.equal(calls.filter((call) => call.path.includes('/check-runs')).length, 2);
});

test('a clear PR merges with a PUT carrying the expected head and the method', async () => {
  const { exitCode, calls } = await runWith(makeState(), { argv: [...ARGV, '--method', 'rebase'] });
  assert.equal(exitCode, 0);
  assert.deepEqual(puts(calls), [
    {
      path: 'repos/o/r/pulls/12/merge',
      method: 'PUT',
      fields: { sha: HEAD, merge_method: 'rebase' },
    },
  ]);
});

test('a dry run on a clear PR makes no PUT', async () => {
  const { exitCode, calls } = await runWith(makeState(), { argv: [...ARGV, '--dry-run'] });
  assert.equal(exitCode, 0);
  assert.equal(puts(calls).length, 0);
});

test('every refusal makes no PUT', async () => {
  const refusals = [
    makeState({ pr: makePr({ state: 'closed' }) }),
    makeState({ pr: makePr({ draft: true }) }),
    makeState({ pr: makePr({ mergeable: false }) }),
    makeState({ pr: makePr({ head: { sha: 'e'.repeat(40) } }) }),
    makeState({ compare: { behind_by: 1 } }),
    makeState({ checkRuns: [makeRun({ conclusion: 'cancelled' })] }),
    makeState({ statuses: [makeStatus({ state: 'pending' })] }),
    makeState({ required: ['lint'] }),
    makeState({ checkRuns: [] }),
  ];
  for (const state of refusals) {
    const { exitCode, calls } = await runWith(state, {});
    assert.equal(exitCode, 1);
    assert.equal(puts(calls).length, 0);
  }
});

test('any gh error refuses with gh-error and makes no PUT', async () => {
  for (const fail of ['/pulls/12', '/compare/', '/check-runs', '/statuses', '/rules/']) {
    const { exitCode, calls, reasons } = await runWith(makeState(), { fail });
    assert.equal(exitCode, 1);
    assert.equal(puts(calls).length, 0);
    assert.deepEqual(codesOf(reasons), new Set([REASON.ghError]));
  }
});

test('a missing --expect-head is a usage error with no gh call', async () => {
  const { gh, calls } = makeGh(makeState());
  const reasons = [];
  const exitCode = await run(['--pr', '12'], {
    gh,
    log: quiet,
    onRefuse: (refused) => {
      reasons.push(...refused);
    },
  });
  assert.equal(exitCode, 2);
  assert.equal(calls.length, 0);
  assert.deepEqual(codesOf(reasons), new Set([REASON.missingExpectHead]));
  assert.equal(await run([...ARGV, '--method', 'octopus'], { gh, log: quiet }), 2);
});
