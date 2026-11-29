import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RUN_LIFECYCLE_VERSION,
  RunLifecycleError,
  applyPause,
  applyResume,
  getRunLifecycleContract,
} from '../src/systems/runLifecycleState.js';
import {
  RunExecutionJournalError,
  getCommittedExecutionOutcome,
  observeExecutionJournal,
  persistExecutionJournalTransition,
  planExecutionJournal,
  planTransition,
  transitionExecutionJournal,
} from '../src/systems/runExecutionJournal.js';
import { interruptedJournals } from '../src/systems/runJournalReconstruction.js';

const plan = {
  operationId: 'operation-1',
  requestId: 'request-1',
  baseRunRevision: 3,
  intent: { stageIndex: 1, secret: false },
  effects: [
    { effectId: 'consume', kind: 'consumeItems', planned: { itemUuid: 'Item.herb' } },
    { effectId: 'award', kind: 'awardItems', planned: { componentId: 'potion' } },
  ],
};

test('run lifecycle contract distinguishes legacy, current, and unsupported persisted records', () => {
  assert.equal(getRunLifecycleContract({}), 'legacy');
  assert.equal(getRunLifecycleContract({ lifecycleVersion: RUN_LIFECYCLE_VERSION }), 'current');
  assert.equal(getRunLifecycleContract({ lifecycleVersion: 2 }), 'unsupported');
  assert.equal(getRunLifecycleContract({ lifecycleVersion: null }), 'unsupported');
});

test('run lifecycle pause and resume preserve a zero-second remainder', () => {
  const run = {
    lifecycleVersion: 1,
    runRevision: 0,
    completionMode: 'manual',
    pausedDurationSeconds: 0,
  };
  applyPause(run, { now: 20, availableAt: 10, expectedRevision: 0 });
  assert.deepEqual(run.pauseState, { pausedAt: 20, remainingSeconds: 0 });

  const resumed = applyResume(run, { now: 35, expectedRevision: 1 });
  assert.equal(resumed.availableAt, 35);
  assert.equal(run.pausedDurationSeconds, 15);
  assert.equal(run.runRevision, 2);
});

test('execution journal enforces an applied prefix and one applying effect', () => {
  const planned = transitionExecutionJournal(null, { type: 'plan', plan });
  assert.deepEqual(planned, {
    ...plan,
    status: 'planned',
    effects: plan.effects.map((effect) => ({ ...effect, phase: 'planned' })),
  });

  const applying = transitionExecutionJournal(planned, {
    type: 'effectApplying',
    effectId: 'consume',
  });
  assert.equal(applying.effects[0].phase, 'applying');
  assert.throws(
    () =>
      transitionExecutionJournal(applying, {
        type: 'effectApplying',
        effectId: 'award',
      }),
    (error) =>
      error instanceof RunExecutionJournalError && error.code === 'INVALID_EFFECT_TRANSITION'
  );

  const applied = transitionExecutionJournal(applying, {
    type: 'effectApplied',
    effectId: 'consume',
    receipt: { itemUuid: 'Item.herb', quantity: 1 },
  });
  assert.deepEqual(applied.effects[0], {
    ...planned.effects[0],
    phase: 'applied',
    receipt: { itemUuid: 'Item.herb', quantity: 1 },
  });
  assert.equal(applied.effects[1].phase, 'planned');
});

test('execution journal commits only after every planned effect has an actual receipt', () => {
  let journal = transitionExecutionJournal(null, { type: 'plan', plan });
  journal = transitionExecutionJournal(journal, {
    type: 'effectApplying',
    effectId: 'consume',
  });
  journal = transitionExecutionJournal(journal, {
    type: 'effectApplied',
    effectId: 'consume',
    receipt: { quantity: 1 },
  });

  assert.throws(
    () => transitionExecutionJournal(journal, { type: 'commit', outcome: { status: 'success' } }),
    (error) => error instanceof RunExecutionJournalError && error.code === 'INCOMPLETE_EFFECTS'
  );

  journal = transitionExecutionJournal(journal, {
    type: 'effectApplying',
    effectId: 'award',
  });
  journal = transitionExecutionJournal(journal, {
    type: 'effectApplied',
    effectId: 'award',
    receipt: { itemUuid: 'Item.potion' },
  });
  journal = transitionExecutionJournal(journal, {
    type: 'commit',
    outcome: { status: 'success' },
  });

  assert.equal(journal.status, 'committed');
  assert.deepEqual(journal.outcome, { status: 'success' });
  assert.deepEqual(getCommittedExecutionOutcome(journal, 'request-1'), { status: 'success' });
  assert.equal(getCommittedExecutionOutcome(journal, 'another-request'), null);
  assert.throws(
    () => transitionExecutionJournal(journal, { type: 'effectApplying', effectId: 'award' }),
    (error) => error instanceof RunExecutionJournalError && error.code === 'JOURNAL_SETTLED'
  );

  const next = transitionExecutionJournal(journal, {
    type: 'plan',
    plan: {
      operationId: 'operation-2',
      requestId: 'request-2',
      baseRunRevision: 8,
      intent: { stageIndex: 2 },
      effects: [],
    },
  });
  assert.equal(next.requestId, 'request-2');
  assert.equal(next.status, 'planned');
});

test('observing a live applying effect does not mark failure, while reload reconstruction blocks replay', () => {
  let journal = transitionExecutionJournal(null, { type: 'plan', plan });
  journal = transitionExecutionJournal(journal, {
    type: 'effectApplying',
    effectId: 'consume',
  });

  const observed = observeExecutionJournal(journal);
  assert.equal(observed.status, 'planned');
  assert.equal(observed.effects[0].phase, 'applying');

  const reconstructed = transitionExecutionJournal(journal, { type: 'reconstructAfterReload' });
  assert.equal(reconstructed.status, 'recoveryRequired');
  assert.equal(reconstructed.effects[0].phase, 'applying');
  assert.throws(
    () => transitionExecutionJournal(reconstructed, { type: 'effectApplying', effectId: 'consume' }),
    (error) => error instanceof RunExecutionJournalError && error.code === 'JOURNAL_SETTLED'
  );
});

test('current-only lifecycle operations expose a stable lifecycle error', () => {
  const error = new RunLifecycleError('unsupported', 'UNSUPPORTED_LIFECYCLE_VERSION');
  assert.equal(error.name, 'RunLifecycleError');
  assert.equal(error.code, 'UNSUPPORTED_LIFECYCLE_VERSION');
});

/** Both guards below were deletable with every suite green (issue 1648, Q-M2). */
test('an effect may only start applying at the head of the planned remainder', () => {
  const planned = transitionExecutionJournal(null, { type: 'plan', plan });
  const start = (journal, effectId) =>
    transitionExecutionJournal(journal, { type: 'effectApplying', effectId });
  const refusedTransition = (error) =>
    error instanceof RunExecutionJournalError && error.code === 'INVALID_EFFECT_TRANSITION';

  // Skipping the head. Distinct from the corrupt-journal code an out-of-order PERSISTED record
  // earns: this is a valid journal refusing an invalid transition.
  assert.throws(() => start(planned, 'award'), refusedTransition);
  // An effect id the plan never named is the same refusal.
  assert.throws(() => start(planned, 'absent'), refusedTransition);
  assert.deepEqual(
    planned.effects.map((effect) => effect.phase),
    ['planned', 'planned'],
    'a refused transition records nothing'
  );

  const applied = transitionExecutionJournal(start(planned, 'consume'), {
    type: 'effectApplied',
    effectId: 'consume',
    receipt: { quantity: 1 },
  });
  // The head has moved on, so the effect that was head-of-plan is now the one refused.
  assert.throws(() => start(applied, 'consume'), refusedTransition);
  assert.equal(start(applied, 'award').effects[1].phase, 'applying');
});

test('a persisted applied effect with no receipt is refused rather than observed', () => {
  const persisted = {
    ...plan,
    status: 'planned',
    effects: [
      { ...plan.effects[0], phase: 'applied', receipt: null },
      { ...plan.effects[1], phase: 'planned' },
    ],
  };
  // An explicitly null receipt is evidence; the KEY is what the guard requires.
  assert.equal(observeExecutionJournal(persisted).effects[0].receipt, null);

  delete persisted.effects[0].receipt;
  assert.throws(
    () => observeExecutionJournal(persisted),
    (error) =>
      error instanceof RunExecutionJournalError && error.code === 'INVALID_EXECUTION_JOURNAL'
  );
  // And the same record cannot be transitioned or read for its outcome either.
  assert.throws(() => getCommittedExecutionOutcome(persisted, 'request-1'), RunExecutionJournalError);
  assert.throws(
    () => transitionExecutionJournal(persisted, { type: 'effectApplying', effectId: 'award' }),
    RunExecutionJournalError
  );
});

test('an ordered batch applies each step with the same validation as single transitions', () => {
  const batched = transitionExecutionJournal(null, [
    { type: 'plan', plan },
    { type: 'effectApplying', effectId: 'consume' },
    { type: 'effectApplied', effectId: 'consume', receipt: { consumed: 1 } },
    { type: 'effectApplying', effectId: 'award' },
  ]);
  let stepwise = transitionExecutionJournal(null, { type: 'plan', plan });
  stepwise = transitionExecutionJournal(stepwise, { type: 'effectApplying', effectId: 'consume' });
  stepwise = transitionExecutionJournal(stepwise, {
    type: 'effectApplied',
    effectId: 'consume',
    receipt: { consumed: 1 },
  });
  stepwise = transitionExecutionJournal(stepwise, { type: 'effectApplying', effectId: 'award' });
  assert.deepEqual(batched, stepwise);
  assert.throws(
    () =>
      transitionExecutionJournal(batched, [
        { type: 'effectApplied', effectId: 'award', receipt: null },
        { type: 'effectApplying', effectId: 'consume' },
      ]),
    { code: 'INVALID_EFFECT_TRANSITION' }
  );
});

test('a batch refuses a late plan, an unbatchable step and an empty array', () => {
  const planned = transitionExecutionJournal(null, { type: 'plan', plan });
  for (const batch of [
    [{ type: 'effectApplying', effectId: 'consume' }, { type: 'plan', plan }],
    [{ type: 'effectApplying', effectId: 'consume' }, { type: 'recoveryRequired' }],
    [{ type: 'abandonPlan' }, { type: 'effectApplying', effectId: 'consume' }],
    [{ type: 'reconstructAfterReload' }, { type: 'commit' }],
    [],
  ]) {
    assert.throws(() => transitionExecutionJournal(planned, batch), {
      code: 'INVALID_JOURNAL_TRANSITION',
    });
  }
  assert.equal(transitionExecutionJournal(planned, [{ type: 'abandonPlan' }]), null);
});

test('a persisted batch is one write, validates before mutating and checks the plan revision', async () => {
  const run = { runRevision: 3, lifecycleVersion: 1, completionMode: 'manual' };
  let persisted = 0;
  const location = {
    run,
    assertMutation() {},
    persist: async () => {
      persisted += 1;
      return run;
    },
  };
  await persistExecutionJournalTransition(location, [
    { type: 'plan', plan },
    { type: 'effectApplying', effectId: 'consume' },
  ]);
  assert.equal(persisted, 1);
  assert.equal(run.runRevision, 4);
  assert.equal(run.executionJournal.effects[0].phase, 'applying');

  const before = structuredClone(run);
  await assert.rejects(
    () =>
      persistExecutionJournalTransition(location, [
        { type: 'effectApplied', effectId: 'consume', receipt: null },
        { type: 'effectApplying', effectId: 'missing' },
      ]),
    { code: 'INVALID_EFFECT_TRANSITION' }
  );
  assert.deepEqual(run, before);
  await assert.rejects(
    () =>
      persistExecutionJournalTransition({ ...location, run: { runRevision: 9 } }, [
        { type: 'plan', plan },
        { type: 'effectApplying', effectId: 'consume' },
      ]),
    { code: 'STALE_RUN_REVISION' }
  );
});

test('planTransition carries the first effect applying only on request', () => {
  assert.equal(planTransition({ executionPlan: plan }).type, 'plan');
  assert.deepEqual(planTransition({ executionPlan: plan, beginFirstEffect: true })[1], {
    type: 'effectApplying',
    effectId: 'consume',
  });
  const journal = planExecutionJournal({ executionPlan: plan, beginFirstEffect: true });
  assert.equal(journal.effects[0].phase, 'applying');
  assert.equal(journal.effects[1].phase, 'planned');
});

test('a plan carrying its first applying marker reconstructs as recovery, and abandons only while nothing applied', () => {
  const carried = planExecutionJournal({ executionPlan: plan, beginFirstEffect: true });
  const run = { lifecycleVersion: 1, executionJournal: carried, awardChoiceJournal: carried };

  assert.deepEqual(
    interruptedJournals(run).map(({ key, transition }) => [key, transition.type]),
    [
      ['executionJournal', 'reconstructAfterReload'],
      ['awardChoiceJournal', 'reconstructAfterReload'],
    ]
  );
  assert.equal(
    transitionExecutionJournal(carried, { type: 'reconstructAfterReload' }).status,
    'recoveryRequired'
  );
  assert.equal(transitionExecutionJournal(carried, { type: 'abandonPlan' }), null);

  const prefix = transitionExecutionJournal(carried, [
    { type: 'effectApplied', effectId: 'consume', receipt: {} },
    { type: 'effectApplying', effectId: 'award' },
  ]);
  assert.throws(() => transitionExecutionJournal(prefix, { type: 'abandonPlan' }), {
    code: 'INVALID_EFFECT_TRANSITION',
  });
  assert.equal(transitionExecutionJournal(prefix, { type: 'recoveryRequired' }).status, 'recoveryRequired');
});
