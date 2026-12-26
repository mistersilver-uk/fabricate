/**
 * A versioned attempt's fired trigger effects settle through the terminal plan: stamina once, by
 * one signed keyed write against what the start charged, and a node unit the attempt keeps or
 * takes, never a second. Driven through the engine's own start and execute commands.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { COST, economyWorld } from './helpers/gatheringEconomyWorld.js';

const POOL_MAX = 10;
const NODE_MAX = 2;
const ALWAYS = { type: 'rollTotal', operator: '>=', value: 1 };
const NEVER = { type: 'rollTotal', operator: '>', value: 100 };

const trigger = (id, effects, condition = ALWAYS) => ({
  id,
  condition,
  outcome: 'none',
  breakTools: false,
  tierStep: { mode: 'none', steps: 1, tierId: null },
  ...effects,
});
const change = (id, amount, condition = ALWAYS) =>
  trigger(id, { stamina: { mode: 'change', amount } }, condition);
const REFUND_ALL = trigger('refund-all', { stamina: { mode: 'refundAll' } });
const DEPLETES = trigger('depletes', { depletesNode: true });

/** Stamina flag writes from now on. */
function countStaminaWrites({ world }) {
  let count = 0;
  const setFlag = world.actor.setFlag;
  world.actor.setFlag = async function counting(...args) {
    if (args[1] === 'gatheringState') count += 1;
    return setFlag.apply(this, args);
  };
  return () => count;
}

async function attempt(options) {
  const economy = economyWorld({ passes: true, ...options });
  const started = await economy.start();
  assert.equal(economy.stamina().current, POOL_MAX - (options.cost ?? COST), 'the start charged');
  const writes = countStaminaWrites(economy);
  const result = await economy.execute(started);
  const refund = economy.effect(started.runId, 'refund');
  return { economy, result, refund, runId: started.runId, staminaWrites: writes() };
}

for (const [title, options, pool, receipt] of [
  [
    'a success that spends 2 more',
    { triggers: [change('more', 2)] },
    5,
    { refundedAmount: 0, extraCharged: 2 },
  ],
  ['a success that returns all', { triggers: [REFUND_ALL] }, POOL_MAX, { refundedAmount: COST }],
  [
    'a half-refund failure that spends 5 less, never past the charge',
    { passes: false, policy: { failureStamina: 'half' }, triggers: [change('less', -5)] },
    POOL_MAX,
    { refundedAmount: COST },
  ],
  [
    'two fired changes, summed',
    { triggers: [change('one', 1), change('two', 1), change('unfired', -9, NEVER)] },
    5,
    { refundedAmount: 0, extraCharged: 2 },
  ],
]) {
  test(`${title} settles by one keyed write`, async () => {
    const settled = await attempt(options);
    assert.equal(settled.economy.stamina().current, pool);
    assert.equal(settled.staminaWrites, 1, 'one terminal write to the pool');
    assert.deepEqual(settled.refund.receipt, receipt);
    const asked = receipt.refundedAmount - (receipt.extraCharged ?? 0);
    assert.equal(settled.refund.planned.amount, asked, 'the plan never returns past the charge');
  });
}

test('an extra charge larger than the pool stops at 0 and records what it took', async () => {
  const posted = [];
  const create = async (data) => {
    posted.push(data);
  };
  Object.assign(globalThis, { ChatMessage: { getSpeaker: () => ({}), create } });
  try {
    const { economy, refund } = await attempt({ chat: true, triggers: [change('heavy', 20)] });
    assert.equal(economy.stamina().current, 0);
    assert.equal(refund.planned.amount, -20, 'the plan asks for the whole change');
    assert.deepEqual(refund.receipt, { refundedAmount: 0, extraCharged: POOL_MAX - COST });
    const shown = posted[0].content.match(/Stamina[^<]*<span class="[^"]*stat-value">(\d+)/);
    assert.equal(Number(shown?.[1]), POOL_MAX, 'the card shows everything the pool gave');
  } finally {
    delete globalThis.ChatMessage;
  }
});

test('effects that cancel out plan no write', async () => {
  const { refund, staminaWrites, economy } = await attempt({
    triggers: [REFUND_ALL, change('back', COST)],
  });
  assert.equal(refund, undefined);
  assert.equal(staminaWrites, 0);
  assert.equal(economy.stamina().current, POOL_MAX - COST);
});

test('a start that charged no stamina settles none, whatever fires', async () => {
  const free = await attempt({ cost: 0, triggers: [REFUND_ALL, change('more', 2)] });
  assert.equal(free.refund, undefined);
  assert.equal(free.staminaWrites, 0);
  assert.equal(free.economy.stamina().current, POOL_MAX);
});

for (const [title, options, units, restore] of [
  [
    'an on-start success that uses a node takes the start unit only',
    { triggers: [DEPLETES] },
    1,
    false,
  ],
  [
    "a failure that keeps its node keeps the start's unit when a trigger uses it",
    { passes: false, policy: { failureDepletesNode: false }, triggers: [DEPLETES] },
    1,
    false,
  ],
  [
    'an on-success failure takes one unit when a trigger uses it',
    { passes: false, depletionTiming: 'onSuccess', triggers: [DEPLETES] },
    1,
    false,
  ],
  [
    'an on-success failure takes none when the trigger does not fire',
    {
      passes: false,
      depletionTiming: 'onSuccess',
      triggers: [trigger('idle', { depletesNode: true }, NEVER)],
    },
    0,
    false,
  ],
]) {
  test(title, async () => {
    const { economy, runId } = await attempt(options);
    assert.equal(economy.node()?.current ?? NODE_MAX, NODE_MAX - units);
    assert.equal(Boolean(economy.effect(runId, 'nodeRestore')), restore);
  });
}

test('an opaque blind run takes its trigger node under its blind record, never the journal', async () => {
  const economy = economyWorld({
    selectionMode: 'blind',
    depletionTiming: 'onSuccess',
    passes: false,
    triggers: [DEPLETES],
  });
  const store = economy.world.blindStore;
  const planNode = store.planNode.bind(store);
  const recorded = [];
  store.planNode = async (runId, node) => {
    const record = await planNode(runId, node);
    recorded.push(record?.nodeWriteKey);
    return record;
  };
  const started = await economy.start();
  await economy.execute(started);
  assert.equal(economy.node()?.current, NODE_MAX - 1);
  assert.equal(recorded.length, 1);
  assert.ok(recorded[0], 'the record carries the key the node write used');
  assert.equal(economy.effect(started.runId, 'economy').planned.node ?? null, null);
});

// Every effect fires from each slot that can fire it, and on each fact a slot carries.
const FACTS = { dcMargin: 3, appliedModifier: 2 };
const SLOT_CONDITIONS = {
  simple: [ALWAYS, { type: 'margin', operator: '==', value: 3 }],
  routed: [
    { type: 'outcomeTier', tierIds: [], outcomeKeys: ['yield'] },
    { type: 'margin', operator: '>=', value: 3 },
  ],
  progressive: [
    { type: 'progressiveValue', operator: '>=', value: 18 },
    { type: 'appliedModifier', operator: '==', value: 2 },
  ],
};
const EFFECTS = {
  spends: [{ stamina: { mode: 'change', amount: 1 } }, POOL_MAX - COST - 1, NODE_MAX - 1],
  refunds: [{ stamina: { mode: 'refundAll' } }, POOL_MAX, NODE_MAX - 1],
  depletes: [{ depletesNode: true }, POOL_MAX - COST, NODE_MAX - 1],
};

for (const [mode, conditions] of Object.entries(SLOT_CONDITIONS)) {
  for (const condition of [...conditions, { ...conditions.at(-1), value: 99 }]) {
    for (const [name, [effects, pool, nodes]] of Object.entries(EFFECTS)) {
      const fires = condition.value !== 99;
      test(`${mode} ${condition.type} ${fires ? 'fires' : 'misses'} ${name}`, async () => {
        const { economy } = await attempt({
          mode,
          depletionTiming: 'onSuccess',
          triggerFacts: FACTS,
          triggers: [trigger(`${mode}-${name}`, effects, condition)],
        });
        assert.equal(economy.stamina().current, fires ? pool : POOL_MAX - COST, 'stamina');
        assert.equal(economy.node()?.current ?? NODE_MAX, nodes, 'one unit at most');
      });
    }
  }
}
