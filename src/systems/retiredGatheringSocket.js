/**
 * Socket actions only an older client still sends. A player's blind start and environment node
 * depletion now run on the active GM under the Journal run claim, so the GM applies neither and
 * warns at most once per sender per window. A tab still on an older version is the only sender.
 */

import { GATHERING_NODE_DEPLETE, createDepletionRateLimiter } from './gatheringNodeSocket.js';

export const GATHERING_BLIND_START = 'gatheringBlindStart';

export const RETIRED_GATHERING_ACTIONS = Object.freeze([
  GATHERING_BLIND_START,
  GATHERING_NODE_DEPLETE,
]);

/** One warning per sender per window, so a stale tab cannot flood the GM's console. */
export const RETIRED_ACTION_WARNING_WINDOW_MS = 60_000;

export function createRetiredActionWarningLimiter({ now } = {}) {
  return createDepletionRateLimiter({
    now,
    limit: 1,
    windowMs: RETIRED_ACTION_WARNING_WINDOW_MS,
  });
}

/**
 * `true` when `payload` names a retired action, which nothing applies; only the active GM warns.
 * `allowWarning` is the per-sender limiter; without it every message warns.
 */
export function routeRetiredGatheringMessage(
  payload,
  { isActiveGM, senderId, allowWarning = null, warn = console.warn } = {}
) {
  const action = payload && typeof payload === 'object' ? payload.action : null;
  if (!RETIRED_GATHERING_ACTIONS.includes(action)) return false;
  if (typeof isActiveGM !== 'function' || isActiveGM() !== true) return true;
  const sender = senderId === undefined || senderId === null ? '' : String(senderId);
  if (typeof allowWarning === 'function' && allowWarning(sender || 'unattested') !== true) {
    return true;
  }
  warn('Fabricate | Ignored a retired gathering request from a client on an older version', {
    action,
    senderId: sender || null,
  });
  return true;
}
