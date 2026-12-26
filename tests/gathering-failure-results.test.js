/**
 * Gathering's failure-result path — the mirrored award gate, and the
 * four dispositions that must never participate in it.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { failurePolicyAfter } from '../src/ui/svelte/apps/manager/gathering-settings/gatheringModeToggles.js';

import {
  GatheringDocumentActor,
  compendiumSourceItem,
  gatheringFixture,
  resolvedCheck,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

globalThis.foundry = globalThis.foundry || {
  utils: { randomID: () => `rid-${Math.random().toString(36).slice(2)}` },
};
globalThis.game = globalThis.game || { user: { id: 'u1', isGM: true } };

const { GatheringEngine } = await import('../src/systems/GatheringEngine.js');
const { withForcedEvents } = await import('../src/systems/gatheringOutcomeEvents.js');

const TASK = { id: 'task-1', name: 'Forage', resolutionMode: 'routed' };
const ENVIRONMENT = { id: 'env-1', name: 'Glade' };

/** A failure outcome carrying an authored group, as the routed seam now hands one over. */
function failedOutcome({ failureAward = true, resultGroups = null } = {}) {
  return {
    status: 'failed',
    resultGroups: resultGroups ?? [
      { id: 'rg-ruined', name: 'Ruined', results: [{ componentId: 'scrap', quantity: 1 }] },
    ],
    ...(failureAward ? { failureAward: true } : {}),
    checkResult: { outcome: 'Ruined', success: false, value: 3, data: {} },
  };
}

function makeEngine() {
  const calls = { planned: 0, created: 0 };
  const engine = new GatheringEngine({
    environmentStore: {},
    runManager: {},
    evaluator: {},
    resultCreator: {
      plan: async () => {
        calls.planned += 1;
        return [{ itemUuid: 'Item.scrap', quantity: 1, name: 'Scrap' }];
      },
      create: async () => {
        calls.created += 1;
        return [{ itemUuid: 'Item.scrap', quantity: 1 }];
      },
    },
    toolBreakage: { apply: async () => [] },
    failureFeedback: { apply: async () => null },
  });
  // The tool seams are exercised by their own suites; here they must simply not decide
  // the award, so both are neutralised to keep this file's subject unambiguous.
  engine._planTerminalTools = async () => [];
  engine._applyTerminalTools = async () => [];
  engine._resolveTaskTools = () => ({ tools: [] });
  return { engine, calls };
}

async function runBothHalves(system, outcome) {
  const { engine, calls } = makeEngine();
  const args = {
    viewer: { id: 'v1' },
    actor: { id: 'a1', uuid: 'Actor.a1' },
    system,
    environment: ENVIRONMENT,
    task: TASK,
    outcome,
    checkResult: outcome.checkResult,
  };
  const plan = await engine._terminalSideEffectPlan(args);
  await engine._commitTerminalSideEffects(args);
  return { plan, calls };
}

const systemWith = (failureResultPolicy) => ({
  id: 'sys-1',
  gatheringCraftingCheck: { failureResultPolicy },
});

test('a failed gathering outcome awards under a permitting policy, on BOTH halves', async () => {
  for (const policy of ['perRecord', 'always']) {
    const { plan, calls } = await runBothHalves(systemWith(policy), failedOutcome());
    assert.equal(calls.planned, 1, `${policy}: the PLAN half ran`);
    assert.equal(calls.created, 1, `${policy}: the COMMIT half ran`);
    // The plan's `createdResults` is what feeds the run record, the API response and the
    // chat card. An empty list here beside a created item would leave the award unreported.
    assert.equal(plan.createdResults.length, 1, `${policy}: and the award is REPORTED`);
  }
});

test('`never` awards nothing, and reports nothing, on both halves', async () => {
  const { plan, calls } = await runBothHalves(systemWith('never'), failedOutcome());
  assert.equal(calls.planned, 0);
  assert.equal(calls.created, 0);
  assert.deepEqual(plan.createdResults, []);
});

test('a succeeded outcome is unaffected by the policy, including under `never`', async () => {
  const succeeded = {
    status: 'succeeded',
    resultGroups: [{ id: 'rg', results: [{ componentId: 'herb', quantity: 1 }] }],
    checkResult: { outcome: 'Good', success: true, value: 18, data: {} },
  };
  const { plan, calls } = await runBothHalves(systemWith('never'), succeeded);
  assert.equal(calls.planned, 1, 'the success path never consults the failure-result policy');
  assert.equal(calls.created, 1);
  assert.equal(plan.createdResults.length, 1);
});

test('a `failureOnBreak`-voided attempt does NOT award, even under `always`', async () => {
  // A VOIDED SUCCESS, not an authored failure.
  const { engine, calls } = makeEngine();
  engine._planTerminalTools = async () => [{ id: 't1', broken: true }];
  const outcome = {
    status: 'succeeded',
    resultGroups: [{ id: 'rg', results: [{ componentId: 'herb', quantity: 1 }] }],
    checkResult: { success: true, value: 18, data: {} },
  };

  const plan = await engine._terminalSideEffectPlan({
    viewer: { id: 'v1' },
    actor: { id: 'a1', uuid: 'Actor.a1' },
    system: systemWith('always'),
    environment: { ...ENVIRONMENT, toolBreakagePolicy: 'failureOnBreak' },
    task: TASK,
    outcome,
    checkResult: outcome.checkResult,
  });

  assert.equal(outcome.status, 'failed', 'the policy voided the attempt');
  assert.equal(calls.planned, 0, 'and nothing was planned');
  assert.deepEqual(plan.createdResults, []);
});

test('a failed outcome carrying no `failureAward` marker does NOT award — the d100 case', async () => {
  // The d100 resolver's `failureWithEvent` policy returns a FAILED outcome that still carries the
  // matched drop rows (they are what the "nothing found" card reports).
  const { plan, calls } = await runBothHalves(
    systemWith('always'),
    failedOutcome({ failureAward: false })
  );
  assert.equal(calls.planned, 0);
  assert.equal(calls.created, 0);
  assert.deepEqual(plan.createdResults, []);
});

test('a failed outcome carrying NO group does not award — the null outcome-name case', async () => {
  // A fixed-tier total outside every authored range resolves to a null outcome name, and
  // the routed seam deliberately carries nothing for it: there is no tier, so there is no
  // authored failure output to select.
  const { plan, calls } = await runBothHalves(
    systemWith('always'),
    failedOutcome({ resultGroups: [] })
  );
  assert.equal(calls.planned, 0);
  assert.equal(calls.created, 0);
  assert.deepEqual(plan.createdResults, []);
});

test('a MISCONFIGURED outcome never participates — ROUTED_TIER_UNROUTED', async () => {
  // Its status is `misconfigured`, not `failed`.
  const { plan, calls } = await runBothHalves(systemWith('always'), {
    status: 'misconfigured',
    resultGroups: [{ id: 'rg', results: [{ componentId: 'scrap', quantity: 1 }] }],
    checkResult: { outcome: 'Ruined', success: false, value: 3, data: {} },
  });
  assert.equal(calls.planned, 0);
  assert.equal(calls.created, 0);
  assert.deepEqual(plan.createdResults, []);
});

/**
 * The zero-award evidence half. The gate above decides whether
 * anything is awarded; this decides how a run that awarded nothing says so.
 */

const SOURCE_UUID = 'Compendium.fixture.materials.Item.scrap';
const SCRAP = compendiumSourceItem({ uuid: SOURCE_UUID, name: 'Scrap', img: 'icons/scrap.webp' });
const sources = { [SOURCE_UUID]: SCRAP };
const components = [
  {
    id: 'scrap',
    name: 'Scrap',
    img: 'icons/scrap.webp',
    registeredItemUuid: SOURCE_UUID,
    difficulty: 1,
  },
];

/** A routed task whose failure tier ('Ruined') and success tier ('Yield') both award. */
function routedFixture(failureResultPolicy) {
  return gatheringFixture({
    mode: 'routed',
    failureResultPolicy,
    components,
    resultGroups: [
      {
        id: 'ruined',
        name: 'Ruined',
        results: [{ id: 'r-fail', componentId: 'scrap', quantity: 1 }],
      },
      { id: 'yield', name: 'Yield', results: [{ id: 'r-win', componentId: 'scrap', quantity: 2 }] },
    ],
  });
}

const resultsEffect = (record) =>
  record?.executionJournal?.effects?.find((effect) => effect.effectId === 'results') ?? null;

test('a versioned failed run that awards nothing records an APPLIED EMPTY receipt, not an omission', async () => {
  const versioned = await runRealGatheringAttempt({
    ...routedFixture('never'),
    sources,
    versioned: true,
    rollTotal: 3,
    resolvedCheckResult: resolvedCheck(false, 'Ruined'),
  });

  assert.equal(versioned.error, null);
  assert.equal(versioned.record.status, 'failed');
  assert.equal(versioned.actor.items.length, 0, 'the policy refused the failure award');
  const effect = resultsEffect(versioned.record);
  // The DECISION, not its absence: the effect is present, applied, and its receipt is an
  // explicitly empty list. An omitted effect would read as evidence that was never taken.
  assert.equal(effect.phase, 'applied');
  assert.deepEqual(effect.receipt, []);
  assert.deepEqual(versioned.record.createdResults, []);

  // The legacy contract for the same decision is the settled counterpart.
  const legacy = await runRealGatheringAttempt({
    ...routedFixture('never'),
    sources,
    rollTotal: 3,
  });
  assert.equal(legacy.record.status, 'failed');
  assert.equal(legacy.record.historySettlement.awards, 'complete');
  assert.deepEqual(legacy.record.createdResults, []);
});

test('a successful all-miss records the same confirmed zero, and a permitted failure award keeps its receipt', async () => {
  const allMiss = await runRealGatheringAttempt({
    ...gatheringFixture({
      components,
      dropRows: [
        { id: 'row-scrap', componentId: 'scrap', quantity: 1, dropRate: 40, enabled: true },
      ],
    }),
    sources,
    versioned: true,
    rolls: [5],
    resolvedCheckResult: resolvedCheck(true, null),
  });

  assert.equal(allMiss.record.status, 'succeeded', 'a native all-miss still succeeds');
  assert.deepEqual(
    resultsEffect(allMiss.record).receipt,
    [],
    'nothing dropped, and that is recorded'
  );
  assert.equal(allMiss.actor.items.length, 0);

  const permitted = await runRealGatheringAttempt({
    ...routedFixture('always'),
    sources,
    versioned: true,
    rollTotal: 3,
    resolvedCheckResult: resolvedCheck(false, 'Ruined'),
  });
  assert.equal(permitted.record.status, 'failed');
  assert.deepEqual(
    resultsEffect(permitted.record).receipt.map((entry) => [entry.quantity, entry.resultRowId]),
    [[1, 'ruined:r-fail:0']],
    'a permitted failure award keeps an actual receipt with its row link'
  );
  assert.equal(permitted.actor.items.length, 1);
});

test('the policy Map failure tiers writes awards a rolled failure tier, or nothing', async () => {
  for (const stored of ['never', 'perRecord', 'always', 'junk']) {
    for (const on of [true, false]) {
      const policy = failurePolicyAfter(stored, on);
      const run = await runRealGatheringAttempt({
        ...routedFixture(policy),
        sources,
        versioned: true,
        rollTotal: 3,
        resolvedCheckResult: resolvedCheck(false, 'Ruined'),
      });
      assert.equal(run.record.status, 'failed', `${stored} ${on}`);
      assert.equal(run.actor.items.length, on ? 1 : 0, `${stored} → ${policy}`);
    }
  }
});

test('an OPAQUE record reports an empty list without claiming zero, while the award really happened', async () => {
  const blind = await runRealGatheringAttempt({
    ...gatheringFixture({
      selectionMode: 'blind',
      components,
      dropRows: [
        { id: 'row-scrap', componentId: 'scrap', quantity: 2, dropRate: 90, enabled: true },
      ],
    }),
    sources,
    taskId: null,
    rolls: [50],
  });

  assert.equal(blind.error, null);
  assert.equal(blind.actor.items.length, 1, 'the blind gather really did award an item');
  // Withheld evidence is never encoded as a complete empty: the list is empty because the
  // viewer may not see it, so no settlement state is asserted alongside it.
  assert.deepEqual(blind.record.createdResults, []);
  assert.equal(blind.record.historySettlement, undefined);
  assert.equal(blind.record.resolutionSnapshot, undefined);
});

test('an interrupted results effect stays APPLYING with no receipt, establishing neither zero nor awards', async () => {
  const actor = new GatheringDocumentActor();
  actor.createEmbeddedDocuments = async () => [];

  const stuck = await runRealGatheringAttempt({
    ...routedFixture('always'),
    actor,
    sources,
    versioned: true,
    rollTotal: 18,
    resolvedCheckResult: resolvedCheck(true, 'Yield'),
  });

  assert.equal(stuck.error?.code, 'RECOVERY_REQUIRED');
  const effect = resultsEffect(stuck.record);
  assert.equal(effect.phase, 'applying');
  assert.ok(!Object.hasOwn(effect, 'receipt'), 'an unapplied effect owns no receipt at all');
  assert.deepEqual(
    effect.planned.map((entry) => entry.quantity),
    [2],
    'the PLAN is not a receipt'
  );
  assert.deepEqual(stuck.record.createdResults, []);
  assert.equal(stuck.publications.length, 0, 'nothing planned is published as actual');
});

test('a Progressive success a forced event fails under `failureWithEvent` awards nothing', async () => {
  const quake = { id: 'event-quake', name: 'Quake', dropRate: 0, enabled: true };
  const succeeded = {
    status: 'succeeded',
    resultGroups: [{ id: 'rg', results: [{ componentId: 'herb', quantity: 1 }] }],
    checkResult: { success: true, value: 18, data: {} },
  };
  const environment = { events: [quake], rules: { eventPolicy: 'failureWithEvent' } };
  const forced = withForcedEvents({
    task: { resolutionMode: 'progressive' },
    environment,
    outcome: succeeded,
    triggerEffects: { forceEventIds: [quake.id] },
  });
  assert.equal(forced.status, 'failed');
  const { plan, calls } = await runBothHalves(systemWith(undefined), forced);
  assert.deepEqual([calls.planned, calls.created, plan.createdResults], [0, 0, []]);
});
