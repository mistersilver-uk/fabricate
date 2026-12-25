/**
 * The respawn rules a task's node pool may use: `guaranteed` adds its `gainAmount` per interval,
 * `refill` fills the pool once an interval passes, and dice and chance are unchanged. A placed
 * interactable's own pool takes neither new rule.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  planRestockScopedNode,
  planSetTaskNodeLink,
  summarizeInteractable,
} from '../src/canvas/regions/interactableConfigActions.js';
import {
  buildInteractableBehaviorSystem,
  readInteractableBehaviorSystem,
} from '../src/canvas/regions/interactableRegionFlags.js';
import {
  normalizeIndependentNode,
  normalizeNodeRuntime,
  normalizeRespawn,
} from '../src/systems/gatheringNodeConfig.js';
import {
  normalizeLibraryTask,
  normalizeStoreTask,
} from '../src/systems/gatheringTaskNormalizer.js';
import { respawnNodeOnce } from '../src/systems/nodeRespawnMath.js';

const HOUR = 3600;
const YEAR = 365 * 24 * HOUR;
const hours = () => HOUR;
const RULES = ['guaranteed', 'chance', 'expression', 'refill'];

/** A pool of `max` at `current`, anchored at 0, respawning by `rule` every hour. */
function pool(rule, { current = 0, max = 5, anchor = 0, ...respawn } = {}) {
  return {
    enabled: true,
    max,
    current,
    respawn: {
      policy: 'overTime',
      gainMode: rule,
      intervalUnit: 'hours',
      intervalAmount: 1,
      lastEvaluatedWorldTime: anchor,
      ...respawn,
    },
  };
}

/** One respawn at `now` that counts every chance and dice roll it asks for. */
function respawnAt(node, now) {
  const asked = { chance: 0, expression: 0 };
  const result = respawnNodeOnce(node, {
    now,
    secondsPerUnit: hours,
    rollChance: () => {
      asked.chance += 1;
      return 1;
    },
    rollExpression: () => {
      asked.expression += 1;
      return 1;
    },
  });
  return { ...result, asked };
}

describe('a pool that adds a fixed number of nodes each interval', () => {
  it('adds N per whole interval and stops at its maximum', () => {
    const counts = [1, 2, 3].map((k) => respawnAt(pool('guaranteed', { gainAmount: 2 }), k * HOUR));
    assert.deepEqual(
      counts.map(({ node }) => node.current),
      [2, 4, 5]
    );
  });

  it('keeps the part of an interval that has not passed', () => {
    const { node } = respawnAt(pool('guaranteed', { gainAmount: 3, max: 20 }), 2.5 * HOUR);
    assert.equal(node.current, 6);
    assert.equal(node.respawn.lastEvaluatedWorldTime, 2 * HOUR);
  });

  it('moves its anchor by every interval, not only the ones it needed', () => {
    const { node } = respawnAt(pool('guaranteed', { gainAmount: 5, current: 2 }), 10 * HOUR);
    assert.equal(node.current, 5);
    assert.equal(node.respawn.lastEvaluatedWorldTime, 10 * HOUR);
  });

  it('fills the pool when N is above its maximum', () => {
    assert.equal(respawnAt(pool('guaranteed', { gainAmount: 9, max: 4 }), HOUR).node.current, 4);
  });

  it('reads an absent amount as 1', () => {
    assert.equal(respawnAt(pool('guaranteed'), 3 * HOUR).node.current, 3);
  });
});

describe('a pool that refills to full', () => {
  it('fills only once a whole interval has passed, and never past its maximum', () => {
    const at = (hoursPassed) => respawnAt(pool('refill', { current: 1 }), hoursPassed * HOUR).node;
    assert.equal(at(0.9).current, 1);
    assert.equal(at(1).current, 5);
    assert.equal(at(7).current, 5);
    assert.equal(at(7).respawn.lastEvaluatedWorldTime, 7 * HOUR);
  });

  it('rolls nothing and leaves the last roll alone', () => {
    const lastRoll = { worldTime: 1, expression: '1d3', rolls: [2] };
    const { node, asked } = respawnAt(pool('refill', { lastRoll }), 3 * HOUR);
    assert.deepEqual(asked, { chance: 0, expression: 0 });
    assert.deepEqual(node.respawn.lastRoll, lastRoll);
    const fixed = respawnAt(pool('guaranteed', { gainAmount: 2, lastRoll }), 3 * HOUR);
    assert.deepEqual(fixed.asked, { chance: 0, expression: 0 });
    assert.deepEqual(fixed.node.respawn.lastRoll, lastRoll);
  });
});

describe('every rule at its edges', () => {
  it('ignores an amount under every other rule, and keeps it stored', () => {
    for (const rule of ['chance', 'expression', 'refill']) {
      const plain = respawnAt(pool(rule, { chance: 1, amountExpression: '1' }), 2 * HOUR).node;
      const amount = { chance: 1, amountExpression: '1', gainAmount: 5 };
      const node = respawnAt(pool(rule, amount), 2 * HOUR).node;
      assert.equal(node.current, plain.current, rule);
      assert.equal(node.respawn.gainAmount, 5, `${rule}: stored`);
      const back = respawnAt(
        { ...node, respawn: { ...node.respawn, gainMode: 'guaranteed' } },
        3 * HOUR
      );
      assert.equal(back.node.current, Math.min(5, node.current + 5), `${rule}: switched back`);
    }
  });

  it('gains nothing for a full pool, one above its maximum or one with no maximum', () => {
    for (const rule of RULES) {
      for (const [current, max] of [
        [5, 5],
        [7, 5],
        [0, 0],
      ]) {
        const { node } = respawnAt(pool(rule, { current, max, gainAmount: 3 }), 4 * HOUR);
        assert.equal(node.current, current, `${rule} ${current}/${max}`);
      }
    }
  });

  it('settles years of world time at once under N and refill', () => {
    const fixed = respawnAt(pool('guaranteed', { gainAmount: 2, max: 9 }), 50 * YEAR).node;
    assert.equal(fixed.current, 9);
    assert.equal(fixed.respawn.lastEvaluatedWorldTime, 50 * YEAR);
    assert.equal(respawnAt(pool('refill', { max: 9 }), 50 * YEAR).node.current, 9);
  });

  it('writes nothing on a rewind and gains nothing on the seeding tick', () => {
    for (const rule of ['guaranteed', 'refill']) {
      const rewound = respawnAt(pool(rule, { gainAmount: 2, anchor: 5 * HOUR }), 2 * HOUR);
      assert.equal(rewound.changed, false, rule);
      const seeded = respawnAt(pool(rule, { gainAmount: 2, anchor: null }), 9 * HOUR);
      assert.equal(seeded.node.current, 0, rule);
      assert.equal(seeded.node.respawn.lastEvaluatedWorldTime, 9 * HOUR, rule);
    }
  });
});

const STORED_RESPAWN = {
  policy: 'overTime',
  gainMode: 'guaranteed',
  intervalUnit: 'days',
  intervalAmount: 1,
};

describe('the stored amount', () => {
  const helpers = {
    img: 'icons/svg/item-bag.svg',
    tagList: () => [],
    conditionIdList: () => [],
    dropRow: (row) => row,
    modifierReferences: () => [],
    clonePlain: (value) => structuredClone(value),
    text: (value, fallback) => (typeof value === 'string' && value.trim()) || fallback,
    itemDrop: (row) => row,
    modifierProvider: () => null,
    plainObjectOrNull: () => null,
    arrayOrEmpty: (value) => (Array.isArray(value) ? value : []),
  };
  /** The respawn each normaliser keeps of a task whose pool carries `respawn`. */
  const kept = (respawn) => {
    const task = { id: 'a', name: 'Mine', nodes: { enabled: true, max: 4, respawn } };
    return {
      store: normalizeStoreTask(task, () => 'x', helpers).nodes.respawn,
      library: normalizeLibraryTask(task, helpers).nodes.respawn,
      runtime: normalizeNodeRuntime({ a: task.nodes }).a.respawn,
    };
  };

  it('is not stored at 1, and an amount of 2 survives every normaliser', () => {
    const one = kept({ ...STORED_RESPAWN, gainAmount: 1 });
    assert.equal(JSON.stringify(one), JSON.stringify(kept(STORED_RESPAWN)));
    for (const [site, respawn] of Object.entries(kept({ ...STORED_RESPAWN, gainAmount: 2 }))) {
      assert.equal(respawn.gainAmount, 2, site);
    }
  });

  it('reads each unreadable amount as 1', () => {
    for (const gainAmount of [0, -1, 1.5, 'x', null, NaN]) {
      const respawn = normalizeRespawn({ ...STORED_RESPAWN, gainAmount });
      assert.equal(Object.hasOwn(respawn, 'gainAmount'), false, String(gainAmount));
    }
    assert.equal(normalizeRespawn({ ...STORED_RESPAWN, gainAmount: 3.9 }).gainAmount, 3);
  });

  it('is dropped from a pool that never regrows', () => {
    const respawn = { policy: 'nonRegenerating', gainMode: 'guaranteed', gainAmount: 4 };
    assert.deepEqual(normalizeRespawn(respawn), { policy: 'nonRegenerating' });
  });

  it('keeps a refill rule', () => {
    assert.equal(normalizeRespawn({ ...STORED_RESPAWN, gainMode: 'refill' }).gainMode, 'refill');
  });
});

describe("a placed interactable's own pool", () => {
  const NEW_RULES = [
    ['an amount of 3', { gainMode: 'guaranteed', gainAmount: 3 }],
    ['a refill', { gainMode: 'refill' }],
  ];
  const node = (rule) => ({
    enabled: true,
    max: 4,
    current: 2,
    respawn: { ...STORED_RESPAWN, ...rule },
  });
  const system = (rule) => ({
    interactableType: 'gatheringTask',
    sourceUuid: 'Compendium.fabricate.tasks.task-1',
    systemId: 'sys',
    taskId: 'task-1',
    taskNodeLink: 'unlinked',
    node: node(rule),
  });
  /** That `respawn` is the one-node-per-interval rule, with no amount. */
  const assertPlain = (respawn, label) => {
    assert.equal(respawn.gainMode, 'guaranteed', label);
    assert.equal(Object.hasOwn(respawn, 'gainAmount'), false, label);
  };

  it('takes neither new rule when built, read, linked, counted or restocked', () => {
    for (const [label, rule] of NEW_RULES) {
      const built = buildInteractableBehaviorSystem(system(rule));
      assertPlain(built.node.respawn, `${label}: built`);
      assertPlain(
        readInteractableBehaviorSystem({ type: 'fabricate.interactable', system: system(rule) })
          .node.respawn,
        `${label}: read`
      );
      const relinked = planSetTaskNodeLink({ ...system(rule), taskNodeLink: 'linked' }, 'unlinked');
      assertPlain(relinked.system.node.respawn, `${label}: linked`);
      const restocked = planRestockScopedNode(system(rule), { current: 4, max: 6 });
      assertPlain(restocked.system.node.respawn, `${label}: restocked`);
      assert.equal(summarizeInteractable(system(rule)).taskNodeLink, 'unlinked', label);
    }
  });

  it('reads a stored refill as one node per interval', () => {
    const independent = normalizeIndependentNode(node({ gainMode: 'refill' }));
    const { node: next } = respawnAt(
      { ...independent, respawn: { ...independent.respawn, lastEvaluatedWorldTime: 0 } },
      HOUR
    );
    assert.equal(next.current, 3, 'one interval adds one node');
  });

  it('keeps a pool that never regrows as it is', () => {
    const bare = { enabled: true, max: 2, current: 2, respawn: { policy: 'nonRegenerating' } };
    assert.deepEqual(normalizeIndependentNode(bare).respawn, { policy: 'nonRegenerating' });
  });
});
