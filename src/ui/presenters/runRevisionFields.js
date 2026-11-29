/** A run's persisted revision and pause bookkeeping, normalised as every Journal surface reads them. */

/** A revision as a non-negative safe integer, else 0. */
export function normalizeRevision(value) {
  const revision = Number(value);
  return Number.isSafeInteger(revision) && revision >= 0 ? revision : 0;
}

/** `{ pausedAt, remainingSeconds }` with both finite and the remainder never negative, else `null`. */
export function normalizePauseState(value) {
  const pausedAt = Number(value?.pausedAt);
  const remainingSeconds = Number(value?.remainingSeconds);
  if (!Number.isFinite(pausedAt) || !Number.isFinite(remainingSeconds)) return null;
  return { pausedAt, remainingSeconds: Math.max(0, remainingSeconds) };
}
