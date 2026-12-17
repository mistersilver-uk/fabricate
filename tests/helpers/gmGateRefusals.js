import assert from 'node:assert/strict';

import { PERMISSION_CODES } from '../../src/systems/manager/gmGate.js';

/**
 * Run each GM-only write a non-GM attempts (a thunk returning its promise), assert every one
 * refuses with the GM-permission code, and answer their messages in order, so a caller can show
 * which writers name an action of their own.
 */
export async function gmRefusalMessages(attempts) {
  const messages = [];
  for (const attempt of attempts) {
    await assert.rejects(attempt, (error) => {
      assert.equal(error?.code, PERMISSION_CODES.GM_REQUIRED);
      messages.push(error.message);
      return true;
    });
  }
  return messages;
}

/** Every write refuses at the GM gate, and no two refusals name the same action. */
export async function assertGmRefusalsNameTheirActions(attempts) {
  const messages = await gmRefusalMessages(attempts);
  assert.equal(new Set(messages).size, attempts.length, 'each refusal names its own action');
}
