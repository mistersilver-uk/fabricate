/**
 * The terminal plan as a pure function of the run's start record: it never plans a second node
 * unit over one already planned, and restores none when the start took none.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { planTerminalSettlement } from '../src/systems/gatheringFailureSettlement.js';

const NODE = { scope: 'environment', environmentId: 'env', taskId: 'task', units: 1 };
const richState = {
  nodesEnabled: () => true,
  nodeService: {
    environmentStore: { get: () => ({}) },
    _effectiveEnvironmentNode: () => ({ current: 1, max: 2 }),
  },
};

/** A context whose start record planned `startNode` and consumed `consumed` units. */
function context({ status, startNode = null, consumed = 0, effects = {} }) {
  const start = {
    kind: 'commitGatheringEconomy',
    phase: 'applied',
    planned: { node: startNode },
    receipt: { node: { consumed } },
  };
  return {
    outcome: { status },
    triggerEffects: effects,
    system: { id: 'system' },
    actor: { flags: {} },
    activeRun: {
      economyEvidence: { runtimeSnapshot: { check: { failureDepletesNode: false } } },
      executionJournal: { effects: [start] },
    },
    planNodeTake: () => assert.fail('a node unit is already planned'),
  };
}

test('a node effect never plans a second unit over the one the success planned', () => {
  const planned = { node: NODE };
  const ctx = context({ status: 'succeeded', effects: { depletesNode: true } });
  const plan = planTerminalSettlement(richState, planned, ctx);
  assert.equal(plan.planned.node, NODE);
});

test('a kept node restores nothing when the start consumed none', () => {
  const ctx = context({ status: 'failed', startNode: NODE, consumed: 0 });
  const plan = planTerminalSettlement(richState, { node: null }, ctx);
  assert.equal(plan.settlement.nodeRestore, null);
  const took = context({ status: 'failed', startNode: NODE, consumed: 1 });
  const restored = planTerminalSettlement(richState, { node: null }, took).settlement.nodeRestore;
  assert.equal(restored.units, 1, 'and restores the unit it did take');
});
