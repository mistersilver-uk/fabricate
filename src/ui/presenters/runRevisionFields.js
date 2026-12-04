/** A run's persisted pause bookkeeping, normalised as every Journal surface reads it. */

/** `{ pausedAt, remainingSeconds }` with both finite and the remainder never negative, else `null`. */
export function normalizePauseState(value) {
  const pausedAt = Number(value?.pausedAt);
  const remainingSeconds = Number(value?.remainingSeconds);
  if (!Number.isFinite(pausedAt) || !Number.isFinite(remainingSeconds)) return null;
  return { pausedAt, remainingSeconds: Math.max(0, remainingSeconds) };
}
