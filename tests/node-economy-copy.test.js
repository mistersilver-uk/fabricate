/**
 * The Resource nodes card's sentences: the summary of the defaults for a new pool, and the strip
 * that counts the tasks with a pool. Each sentence is read as the key it localizes and its data.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { normalizeNodeDefaults } from '../src/systems/gatheringNodeConfig.js';
import {
  nodeDefaultsSummary,
  nodePoolStrip,
} from '../src/ui/svelte/apps/manager/gathering-settings/nodeEconomyCopy.js';

const COPY = 'FABRICATE.Admin.Manager.Economy.NodesCard';
/** A localizer that answers the key's last part and its data, so a test reads which sentence. */
const text = (key, _fallback, data = {}) => {
  const name = key.slice(COPY.length + 1);
  return Object.keys(data ?? {}).length > 0 ? `${name} ${JSON.stringify(data)}` : name;
};

/** A dice engine that rolls `NdX` and plain numbers, reading a data path as 0 as Foundry does. */
class Roll {
  total = 0;

  constructor(formula) {
    const plain = formula.replaceAll(/\s*\+\s*@[.\w]+/g, '').trim();
    if (!/^(\d*d\d+|\d+)$/.test(plain)) throw new Error(`cannot roll ${formula}`);
  }
  evaluateSync() {
    this.total = 1;
  }
}
before(() => Reflect.set(globalThis, 'Roll', Roll));
after(() => Reflect.deleteProperty(globalThis, 'Roll'));

const over = (rule) => ({ policy: 'overTime', intervalUnit: 'days', intervalAmount: 1, ...rule });
const second = (respawn) => nodeDefaultsSummary(normalizeNodeDefaults({ respawn }), text)[1];

describe('the summary of the defaults for a new pool', () => {
  it('reads every first sentence, singular and plural', () => {
    const first = (pool) => nodeDefaultsSummary(normalizeNodeDefaults(pool), text)[0];
    assert.equal(first({ max: 1, depletionTiming: 'onSuccess' }), 'StartSuccessOne');
    assert.equal(first({ max: 4, depletionTiming: 'onSuccess' }), 'StartSuccess {"count":4}');
    assert.equal(first({ max: 1 }), 'StartAttemptOne');
    assert.equal(first({ max: 3 }), 'StartAttempt {"count":3}');
  });

  it('reads every second sentence, its interval singular and plural', () => {
    const day = 'Interval.days';
    const threeHours = 'Interval.hoursMany {"count":3}';
    const rows = [
      [
        over({ gainMode: 'guaranteed', gainAmount: 1 }),
        `RegainOne {"amount":1,"interval":"${day}"}`,
      ],
      [
        over({ gainMode: 'guaranteed', gainAmount: 2 }),
        `Regain {"count":2,"amount":2,"interval":"${day}"}`,
      ],
      [
        over({ gainMode: 'refill', intervalUnit: 'hours', intervalAmount: 3 }),
        `Refill ${JSON.stringify({ interval: threeHours })}`,
      ],
      [
        over({ gainMode: 'expression', amountExpression: '1d3' }),
        `Dice {"formula":"1d3","interval":"${day}"}`,
      ],
      [over({ gainMode: 'chance', chance: 0.5 }), `Chance {"interval":"${day}"}`],
      [{ policy: 'manual' }, 'Manual'],
      [{ policy: 'nonRegenerating' }, 'Never'],
    ];
    for (const [respawn, sentence] of rows) assert.equal(second(respawn), sentence);
  });

  it('never repeats dice that cannot be rolled or that read character data', () => {
    for (const formula of ['two dice', '1d3 + @abilities.con.mod', '']) {
      const respawn = over({ gainMode: 'expression', amountExpression: formula });
      assert.equal(second(respawn), 'DiceUnreadable {"interval":"Interval.days"}', formula);
    }
  });

  it('reads a stored interval of 0 as the 1 day the defaults hold', () => {
    const respawn = over({ gainMode: 'refill', intervalAmount: 0 });
    assert.equal(second(respawn), 'Refill {"interval":"Interval.days"}');
  });
});

describe('the pool strip', () => {
  const pool = (id, respawn) => ({ id, nodes: { max: 3, respawn } });
  const strip = (tasks, environments) => nodePoolStrip({ tasks, environments }, text);
  const ids = (lines) => lines.map((line) => line.id).join(' ');

  it('says no task has a pool yet', () => {
    assert.deepEqual(strip([{ id: 't' }], []), [{ id: 'none', text: 'NoPools' }]);
  });

  it('says one pool is not empty, and that many are not', () => {
    const one = strip([pool('a', { policy: 'manual' })], [{ nodeRuntime: { a: { current: 2 } } }]);
    assert.deepEqual(
      one.map((line) => line.text),
      ['PoolsOne', 'NoneEmptyOne']
    );
    const two = strip([pool('a', { policy: 'manual' }), pool('b', { policy: 'manual' })], []);
    assert.deepEqual(
      two.map((line) => line.text),
      ['Pools {"count":2}', 'NoneEmpty {"count":2}']
    );
  });

  it('counts a pool with no runtime, or none stored yet, as full', () => {
    // The task's own `current` is an authored seed, not this environment's count.
    const unseeded = { id: 'b', nodes: { max: 3, current: 0, respawn: { policy: 'manual' } } };
    const tasks = [pool('a', { policy: 'manual' }), unseeded];
    const lines = strip(tasks, [{ nodeRuntime: { a: {} } }, { nodeRuntime: { other: {} } }]);
    assert.equal(ids(lines), 'pools none-empty');
  });

  it('names each kind of empty pool, singular and plural', () => {
    const tasks = [
      pool('a', over({ gainMode: 'refill' })),
      pool('b', over({ gainMode: 'refill' })),
      pool('c', { policy: 'manual' }),
      pool('d', { policy: 'nonRegenerating' }),
    ];
    const empty = { current: 0 };
    const lines = strip(tasks, [{ nodeRuntime: { a: empty, b: empty, c: empty, d: empty } }]);
    assert.deepEqual(
      lines.map((line) => line.text),
      ['Pools {"count":4}', 'Refilling {"count":2}', 'RestockOne', 'GoneOne']
    );
    const one = strip(tasks.slice(0, 1), [{ nodeRuntime: { a: empty } }]);
    assert.deepEqual(
      one.map((line) => line.text),
      ['PoolsOne', 'RefillingOne']
    );
    const many = strip(
      [pool('c', { policy: 'manual' }), pool('e', { policy: 'manual' })],
      [{ nodeRuntime: { c: empty, e: empty } }]
    );
    assert.equal(many[1].text, 'Restock {"count":2}');
    const gone = strip(
      [pool('d', { policy: 'nonRegenerating' }), pool('f', { policy: 'nonRegenerating' })],
      [{ nodeRuntime: { d: empty }, id: 'x' }, { nodeRuntime: { f: empty } }]
    );
    assert.equal(gone[1].text, 'Gone {"count":2}');
  });

  it('counts a world-time pool at an interval of 0 with those that need a restock', () => {
    const tasks = [pool('a', over({ gainMode: 'guaranteed', intervalAmount: 0 }))];
    const lines = strip(tasks, [{ nodeRuntime: { a: { current: 0 } } }]);
    assert.equal(ids(lines), 'pools restock');
  });
});
