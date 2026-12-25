/** Values a foreign seam may throw, as factories so each use gets a fresh one. */
import { COMPANION_CONSUMER_RECEIPT_MAX } from '../../src/systems/companionEffectSupport.js';

export const THROWN_TEXT_MAX = COMPANION_CONSUMER_RECEIPT_MAX;

export const HOSTILE_THROWS = Object.freeze([
  [
    'a proxy whose get throws',
    () =>
      new Proxy(
        {},
        {
          get() {
            throw new Error('trap');
          },
        }
      ),
  ],
  ['a null-prototype object', () => Object.create(null)],
  ['an object message', () => ({ message: { nested: true } })],
  ['an over-long message', () => new Error('x'.repeat(THROWN_TEXT_MAX + 10))],
  ['a thrown string', () => 'plain'],
  ['an empty message', () => ({ message: '' })],
  ['an ordinary error', () => new Error('socket closed')],
]);

/** Whether `value` is the text a durable operation may hold for a foreign throw. */
export const isThrownText = (value) => typeof value === 'string' && value.length <= THROWN_TEXT_MAX;
