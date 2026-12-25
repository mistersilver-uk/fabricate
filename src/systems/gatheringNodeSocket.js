/**
 * The environment node depletion of an unkeyed commit: `environment.nodeRuntime` lives in the
 * `fabricate.gatheringEnvironments` world setting, which only the active GM writes. Every start
 * runs there under the Journal run claim, so another client has nothing to send and refuses; the
 * old `gatheringNodeDeplete` socket action is retired (`retiredGatheringSocket.js`).
 */

import { trimString } from '../utils/scalars.js';

export const GATHERING_NODE_DEPLETE = 'gatheringNodeDeplete';

/** The default budget of {@link createDepletionRateLimiter}, which other channels share. */
export const DEPLETION_RATE_LIMIT = 30;

/** Rolling window for {@link DEPLETION_RATE_LIMIT}, in milliseconds. */
export const DEPLETION_RATE_WINDOW_MS = 60_000;

/** The normalized payload naming the environment and task, or `null`. */
export function validateGatheringNodeDepletePayload(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (payload.action !== GATHERING_NODE_DEPLETE) return null;
  const environmentId = trimString(payload.environmentId);
  const taskId = trimString(payload.taskId);
  if (!environmentId || !taskId) return null;
  return { action: GATHERING_NODE_DEPLETE, environmentId, taskId };
}

/**
 * The depletion writer: the active GM applies from its own stored state, and any other client
 * calls `onRefused` and writes nothing.
 */
export function createGatheringNodeDepletionWriter({
  isActiveGM,
  onRefused = null,
  applyDeplete,
} = {}) {
  return {
    deplete({ environmentId, taskId } = {}) {
      const payload = validateGatheringNodeDepletePayload({
        action: GATHERING_NODE_DEPLETE,
        environmentId,
        taskId,
      });
      if (!payload) return;
      const target = { environmentId: payload.environmentId, taskId: payload.taskId };
      if (typeof isActiveGM === 'function' && isActiveGM() === true) {
        return applyDeplete?.(target);
      }
      onRefused?.(target);
    },
  };
}

/**
 * A per-sender sliding-window limiter, `true` while a sender may apply one more. In-memory on the
 * active GM and reset by a reconnect: it makes bulk abuse impractical, not impossible.
 */
export function createDepletionRateLimiter({
  now = () => Date.now(),
  limit = DEPLETION_RATE_LIMIT,
  windowMs = DEPLETION_RATE_WINDOW_MS,
} = {}) {
  const hits = new Map();
  return (senderId) => {
    const key = String(senderId ?? '');
    if (!key) return false;
    const at = Number(now());
    const recent = (hits.get(key) ?? []).filter((stamp) => at - stamp < windowMs);
    if (recent.length >= limit) {
      // Keep the trimmed window, or a sustained flood would reset its own budget.
      hits.set(key, recent);
      return false;
    }
    recent.push(at);
    hits.set(key, recent);
    return true;
  };
}
