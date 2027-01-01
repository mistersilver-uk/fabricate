// `learnedAtWorld` is an optional scalar beside `learnedAt`, never an entry marker.

const NEWLY_LEARNED_DAYS = 14;
const EARTH_SECONDS_PER_DAY = 86_400;

function currentWorldTime() {
  return globalThis.game?.time?.worldTime;
}

/** `{ learnedAtWorld }` for a finite world time, zero included, else `{}`. */
export function learnedWorldTimeField(worldTime = currentWorldTime()) {
  return typeof worldTime === 'number' && Number.isFinite(worldTime)
    ? { learnedAtWorld: worldTime }
    : {};
}

export function learnedEntry(sourceItemUuid, learnedAt = Date.now()) {
  return { learnedAt, ...learnedWorldTimeField(), sourceItemUuid };
}

/** Learned within the last 14 days; a negative age counts, and no finite learn time never does. */
export function isNewlyLearned({
  learnedAtWorld,
  now,
  secondsPerDay = EARTH_SECONDS_PER_DAY,
} = {}) {
  if (typeof learnedAtWorld !== 'number' || !Number.isFinite(learnedAtWorld)) return false;
  if (typeof now !== 'number' || !Number.isFinite(now)) return false;
  const perDay =
    Number.isFinite(secondsPerDay) && secondsPerDay > 0 ? secondsPerDay : EARTH_SECONDS_PER_DAY;
  return now - learnedAtWorld <= NEWLY_LEARNED_DAYS * perDay;
}
