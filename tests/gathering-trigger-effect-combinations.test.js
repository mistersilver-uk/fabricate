/**
 * Trigger world effects meeting the rest of the attempt: each failure policy, a broken tool, a
 * failing event, results awarded on failure, more than one node effect, a free task, a timed run,
 * switches turned off after the start, and a check graded for real.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { evaluatePreparedRunCheck } from '../src/systems/checkRoll.js';
import { terminalTriggerEffects } from '../src/systems/gatheringTriggerEffects.js';

import { COST, economyWorld } from './helpers/gatheringEconomyWorld.js';
import {
  attempt,
  change,
  DEPLETES,
  NODE_MAX,
  POOL_MAX,
  REFUND_ALL,
  trigger,
} from './helpers/gatheringTriggerEffectAttempt.js';
import { triggerWorld } from './helpers/gatheringTriggerWorld.js';

const FAILED = { passes: false };
const KEEPS_NODE = { failureDepletesNode: false };
const ON_SUCCESS = { depletionTiming: 'onSuccess' };
const switchOff = (feature) => (economy) =>
  economy.world.richState.setSystemEconomy({
    systemId: 'system-blind',
    patch: { [feature]: { enabled: false } },
  });

// [title, options, pool, node units left, refund receipt (null: no refund planned), status]
const ROWS = [
  [
    'a no-spend failure that spends 2 more',
    { ...FAILED, policy: { failureStamina: 'none' }, triggers: [change('more', 2)] },
    8,
    1,
    { refundedAmount: 1 },
  ],
  [
    'a no-spend failure that spends 2 less, never past the charge',
    { ...FAILED, policy: { failureStamina: 'none' }, triggers: [change('less', -2)] },
    POOL_MAX,
    1,
    { refundedAmount: COST },
  ],
  [
    'a no-spend failure that returns all',
    { ...FAILED, policy: { failureStamina: 'none' }, triggers: [REFUND_ALL] },
    POOL_MAX,
    1,
    { refundedAmount: COST },
  ],
  [
    'a full-spend failure that returns all',
    { ...FAILED, policy: { failureStamina: 'full' }, triggers: [REFUND_ALL] },
    POOL_MAX,
    1,
    { refundedAmount: COST },
  ],
  [
    'a full-spend failure that spends 2 more',
    { ...FAILED, policy: { failureStamina: 'full' }, triggers: [change('more', 2)] },
    5,
    1,
    { refundedAmount: 0, extraCharged: 2 },
  ],
  [
    'a broken tool fails a node-keeping attempt whose trigger uses the node',
    { toolBreaks: true, policy: KEEPS_NODE, triggers: [DEPLETES] },
    POOL_MAX - COST,
    1,
    null,
    'failed',
  ],
  [
    'a broken tool fails an attempt that returns all',
    { toolBreaks: true, triggers: [REFUND_ALL] },
    POOL_MAX,
    1,
    { refundedAmount: COST },
    'failed',
  ],
  [
    'results awarded on failure, with two effects',
    { ...FAILED, policy: KEEPS_NODE, check: { failureResultPolicy: 'always' } },
    POOL_MAX,
    1,
    { refundedAmount: COST },
    'failed',
  ],
  [
    'a failing event fails a passing check, with two effects',
    { eventPolicy: 'failureWithEvent', policy: KEEPS_NODE },
    POOL_MAX,
    1,
    { refundedAmount: COST },
    'failed',
  ],
  [
    'two node effects fire at once and take one unit',
    { ...FAILED, ...ON_SUCCESS, triggers: [DEPLETES, trigger('again', { depletesNode: true })] },
    POOL_MAX - COST,
    1,
    null,
  ],
  [
    'a free task moves no stamina and still takes the unit',
    { ...FAILED, ...ON_SUCCESS, cost: 0, triggers: [change('more', 2), DEPLETES] },
    POOL_MAX,
    1,
    null,
  ],
  [
    'a timed half-spend failure spends 2 more and takes a unit',
    { ...FAILED, ...ON_SUCCESS, timed: true, policy: { failureStamina: 'half' } },
    6,
    1,
    { refundedAmount: 0, extraCharged: 1 },
  ],
  [
    'stamina switched off after the start still settles what the start charged',
    { triggers: [change('more', 2)], afterStart: switchOff('stamina') },
    5,
    1,
    { refundedAmount: 0, extraCharged: 2 },
  ],
  [
    'nodes switched off after the start: the trigger uses none and the failure keeps the unit',
    { ...FAILED, policy: KEEPS_NODE, triggers: [DEPLETES], afterStart: switchOff('nodes') },
    POOL_MAX - COST,
    NODE_MAX,
    null,
  ],
];
const TWO_EFFECTS = [DEPLETES, REFUND_ALL];
const TIMED_EFFECTS = [DEPLETES, change('more', 2)];

for (const [title, options, pool, node, receipt, status] of ROWS) {
  test(title, async () => {
    const defaults = options.timed ? TIMED_EFFECTS : TWO_EFFECTS;
    const { economy, refund, result, staminaWrites } = await attempt({
      triggers: defaults,
      ...options,
    });
    assert.equal(economy.stamina().current, pool, 'stamina');
    assert.equal(economy.node()?.current ?? NODE_MAX, node, 'node units left');
    assert.deepEqual(refund?.receipt ?? null, receipt);
    assert.equal(staminaWrites, receipt ? 1 : 0, 'at most one terminal stamina write');
    if (status) assert.equal(result.run.status, status);
  });
}

test('a margin trigger graded for real forces failure and returns all the stamina', async () => {
  const rescue = {
    id: 'collapse',
    condition: { type: 'margin', operator: '<=', value: 10 },
    outcome: 'failure',
    breakTools: false,
    stamina: { mode: 'refundAll' },
  };
  const slot = { dc: 10, checkBreakage: { triggers: [rescue] } };
  const world = triggerWorld('simple', { ids: ['steady'], slot });
  let graded;
  try {
    graded = await evaluatePreparedRunCheck(world.describe().privateEvaluation, world.actor, {});
  } finally {
    world.restore();
  }
  assert.equal(graded.triggerFacts.dcMargin, 3, '11 + 2 against DC 10');
  assert.equal(graded.data.forcedOutcome, 'failure');

  const economy = economyWorld({ passes: true, triggers: [rescue], graded });
  const started = await economy.start();
  const result = await economy.execute(started);
  assert.equal(result.run.status, 'failed', 'the forced failure settles as a failure');
  assert.equal(economy.stamina().current, POOL_MAX, 'and returns the whole charge');
  assert.deepEqual(economy.effect(started.runId, 'refund').receipt, { refundedAmount: COST });
});

test('a legacy unversioned run fires no world effect on the same engine-evaluated result', () => {
  const system = {
    gatheringCraftingCheck: {
      simple: { rollFormula: '1d20', checkBreakage: { triggers: TWO_EFFECTS } },
    },
  };
  const task = { checkEnabled: true, resolutionMode: 'simple' };
  const outcome = {
    status: 'succeeded',
    checkResult: { success: true, value: 18, engineEvaluated: true, data: { total: 18 } },
  };
  const versioned = terminalTriggerEffects({ system, task, outcome, versionedContext: {} });
  assert.deepEqual(
    [versioned.refundAll, versioned.depletesNode],
    [true, true],
    'a versioned run fires both'
  );
  const legacy = terminalTriggerEffects({ system, task, outcome, versionedContext: null });
  assert.deepEqual(
    [legacy.refundAll, legacy.depletesNode, legacy.staminaChange, legacy.firedIds],
    [false, false, 0, []]
  );
});
