/**
 * The failure policy's pure parts: refund amounts, how stored fields read, which outcomes the
 * policy reaches, the net stamina a display shows, and the pool plans a player never receives.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { stripRuntimeSnapshotFromRun } from '../src/systems/gatheringEngineInternals.js';
import {
  failureCostFields,
  failureDepletesNode,
  failurePolicyApplies,
  failureStaminaPolicy,
  failureStaminaRefund,
  netStaminaSpent,
  publicPoolPlans,
} from '../src/systems/gatheringFailureSettlement.js';
import { normalizeGatheringCraftingCheck } from '../src/systems/normalize/craftingCheck.js';
import { opaqueRun } from '../src/ui/presenters/gatheringTaskProjection.js';

// Decision 4: the policy reaches every final failed status, whatever ended the attempt.
const POLICY_REACHES = { failed: true, succeeded: false, cancelled: false, waitingTime: false };

test('a refund keeps the larger half and returns all or nothing as chosen', () => {
  const refunds = (policy) => [0, 1, 2, 5].map((charged) => failureStaminaRefund(charged, policy));
  assert.deepEqual(refunds('full'), [0, 0, 0, 0]);
  assert.deepEqual(refunds('half'), [0, 0, 1, 2]);
  assert.deepEqual(refunds('none'), [0, 1, 2, 5]);
  assert.equal(failureStaminaRefund(undefined, 'none'), 0);
});

test('only valid policy fields are kept, and anything else reads as the default', () => {
  assert.deepEqual(failureCostFields({ failureStamina: 'half', failureDepletesNode: false }), {
    failureStamina: 'half',
    failureDepletesNode: false,
  });
  for (const value of ['HALF', 'false', null, 0, undefined]) {
    const check = { failureStamina: value, failureDepletesNode: value };
    assert.deepEqual(failureCostFields(check), {});
    assert.equal(failureStaminaPolicy(check), 'full');
    assert.equal(failureDepletesNode(check), true);
  }
  assert.equal(failureDepletesNode({ failureDepletesNode: false }), false);
});

test('the gathering check normalizer keeps valid policy fields and leaves absent ones absent', () => {
  const kept = normalizeGatheringCraftingCheck({
    failureStamina: 'none',
    failureDepletesNode: true,
  });
  assert.deepEqual([kept.failureStamina, kept.failureDepletesNode], ['none', true]);
  const absent = normalizeGatheringCraftingCheck({ failureStamina: 'HALF' });
  assert.ok(!('failureStamina' in absent) && !('failureDepletesNode' in absent));
});

test('the policy reaches exactly the final failed status', () => {
  for (const [status, reaches] of Object.entries(POLICY_REACHES)) {
    assert.equal(failurePolicyApplies({ outcome: { status } }), reaches, status);
  }
  const ruinedPass = { status: 'failed', checkResult: { success: true } };
  assert.equal(failurePolicyApplies({ outcome: ruinedPass }), POLICY_REACHES.failed);
});

test('the net stamina is what was charged less what came back, else the older spent', () => {
  assert.equal(netStaminaSpent({ spent: 3, charged: 3, refundedAmount: 2 }), 1);
  assert.equal(netStaminaSpent({ spent: 3, charged: 2 }), 2);
  assert.equal(netStaminaSpent({ spent: 3, charged: 3, refundedAmount: 3 }), 0);
  assert.equal(netStaminaSpent({ spent: 4 }), 4);
  assert.equal(netStaminaSpent(null), null);
});

const POOL = { scope: 'environment', environmentId: 'env', taskId: 'task', units: 1, seq: 4 };

function journalRun() {
  const effects = [
    {
      effectId: 'economy',
      kind: 'commitGatheringEconomy',
      planned: { phase: 'timedMaturity', stamina: { systemId: 's', cost: 3, seq: 2 }, node: POOL },
      receipt: { stamina: { spent: 3, charged: 3 }, node: null },
    },
    {
      effectId: 'refund',
      kind: 'refundGatheringStamina',
      planned: { systemId: 's', amount: 2, seq: 3 },
      receipt: { refundedAmount: 2 },
    },
    {
      effectId: 'nodeRestore',
      kind: 'restoreGatheringNode',
      planned: POOL,
      receipt: { restored: 1, remaining: 2 },
    },
    { effectId: 'results', kind: 'createGatheredResults', planned: [], receipt: [] },
  ];
  return { id: 'run', taskId: 'task', executionJournal: { status: 'committed', effects } };
}

const plansOf = (run) => run.executionJournal.effects.map((effect) => effect.planned);

test('a clear run reaches a player without any pool or write sequence in its plans', () => {
  const plans = plansOf(stripRuntimeSnapshotFromRun(journalRun()));
  assert.deepEqual(plans, [{ phase: 'timedMaturity' }, { amount: 2 }, { units: 1 }, []]);
  assert.deepEqual(publicPoolPlans(null), null);
});

test('an opaque run never states a returned unit, and its refund is only an amount', () => {
  const run = opaqueRun(journalRun());
  const kinds = run.executionJournal.effects.map((effect) => effect.kind);
  assert.ok(!kinds.includes('restoreGatheringNode'));
  assert.deepEqual(plansOf(run), [{ phase: 'timedMaturity' }, { amount: 2 }, []]);
  const text = JSON.stringify(run);
  assert.ok(!text.includes('"seq"') && !text.includes('env'), 'no pool and no sequence');
});
