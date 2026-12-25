import assert from 'node:assert/strict';
import test from 'node:test';

import { queuePoolWrite } from '../src/systems/gatheringPoolQueue.js';

/** A turn that records when it starts and ends, finishing only once `release` is called. */
function heldTurn(log, name) {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  const turn = async () => {
    log.push(`${name}:start`);
    await held;
    log.push(`${name}:end`);
    return name;
  };
  return { turn, release };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

test('turns on one key run one at a time, in the order they were queued', async () => {
  const log = [];
  const first = heldTurn(log, 'first');
  const second = heldTurn(log, 'second');
  const firstRun = queuePoolWrite('order', first.turn);
  const secondRun = queuePoolWrite('order', second.turn);
  await tick();
  assert.deepEqual(log, ['first:start'], 'the second turn waits for the first to settle');
  first.release();
  second.release();
  assert.deepEqual(await Promise.all([firstRun, secondRun]), ['first', 'second']);
  assert.deepEqual(log, ['first:start', 'first:end', 'second:start', 'second:end']);
});

test('a rejected turn rejects its own caller and does not block the next turn', async () => {
  const failing = queuePoolWrite('reject', async () => {
    throw new RangeError('refused');
  });
  const next = queuePoolWrite('reject', async () => 'ran');
  await assert.rejects(failing, RangeError);
  assert.equal(await next, 'ran');
});

test('turns on different keys do not wait for each other', async () => {
  const log = [];
  const held = heldTurn(log, 'held');
  const heldRun = queuePoolWrite('key-a', held.turn);
  const other = await queuePoolWrite('key-b', async () => 'other');
  assert.equal(other, 'other', 'a held turn on another key does not delay this one');
  held.release();
  await heldRun;
});
