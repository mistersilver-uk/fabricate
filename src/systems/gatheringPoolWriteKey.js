/**
 * The Pool Write Key: a keyed pool write stores `poolWriteSeq`, `poolWriteKey` and
 * `poolWriteChange` in the same update as its value, so a re-read tells whether it landed. Other
 * writers leave the three fields alone, so the sequence moves only when a keyed write lands.
 */

import { cloneJson } from '../utils/scalars.js';

export const POOL_WRITE_FIELDS = Object.freeze(['poolWriteSeq', 'poolWriteKey', 'poolWriteChange']);

/** A pool's keyed-write count; absent or invalid reads as 0. */
export function poolWriteSeq(entry) {
  const seq = Number(entry?.poolWriteSeq);
  return Number.isInteger(seq) && seq > 0 ? seq : 0;
}

/** The three fields as `entry` stores them, for a writer that rebuilds an entry. */
export function storedPoolWriteFields(entry) {
  const fields = {};
  for (const field of POOL_WRITE_FIELDS) {
    if (entry && entry[field] !== undefined) fields[field] = cloneJson(entry[field]);
  }
  return fields;
}

/** The fields a keyed write of `change` under `key` stores beside its value. */
export function keyedPoolWriteFields(entry, key, change) {
  return { poolWriteSeq: poolWriteSeq(entry) + 1, poolWriteKey: key, poolWriteChange: change };
}

/** Whether the keyed write `{ key, seq }` reached `entry`; a missing pool needs recovery. */
export function poolWriteState(entry, { key, seq }) {
  if (!entry || typeof entry !== 'object') return 'recoveryRequired';
  if (entry.poolWriteKey === key) return 'applied';
  return poolWriteSeq(entry) === Number(seq) ? 'pending' : 'recoveryRequired';
}

/** The key of one pool's write inside one effect of one operation. */
export function poolWriteKeyFor(operationId, effectId, pool) {
  return `${operationId}:${effectId}:${pool}`;
}

/** The error a keyed write raises when the pool no longer answers for the plan. */
export function poolWriteRecoveryError(pool) {
  const error = new Error(`The ${pool} pool changed since its write was planned`);
  error.code = 'RECOVERY_REQUIRED';
  return error;
}

/** Run a keyed write; on a rejection, our key in a re-read means it landed, else it rethrows. */
export async function settleKeyedWrite({ write, reread, key }) {
  try {
    return await write();
  } catch (error) {
    const entry = reread();
    if (entry?.poolWriteKey === key) return { entry, change: entry.poolWriteChange, applied: true };
    throw error;
  }
}

/** `after` with each node pool's key fields as `before` stores them, for an unkeyed write. */
export function carryNodePoolWriteFields(before, after) {
  const stored = new Map((before ?? []).map((env) => [env?.id, env?.nodeRuntime ?? {}]));
  return (after ?? []).map((env) => {
    const pools = stored.get(env?.id);
    if (!pools || !env?.nodeRuntime) return env;
    const nodeRuntime = { ...env.nodeRuntime };
    for (const [taskId, node] of Object.entries(nodeRuntime)) {
      const fields = storedPoolWriteFields(pools[taskId]);
      if (node && Object.keys(fields).length > 0) nodeRuntime[taskId] = { ...node, ...fields };
    }
    return { ...env, nodeRuntime };
  });
}
