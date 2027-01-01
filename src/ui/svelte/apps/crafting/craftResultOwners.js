// Which character each craft result belongs to. The store holds one result per recipe for the whole
// session, so a view shows a result only to the character who crafted it. The character is read
// when the craft starts, because the player may switch while it runs.

const owners = new WeakMap();
const running = new Map();

// A craft of `recipeId` by `actorId` has started: its result, once it lands, is that character's.
export function beginCraft(recipeId, actorId) {
  if (recipeId) running.set(recipeId, actorId ?? null);
}

// The craft ended: a result it produced is owned by the starting character. A cancelled or refused
// craft leaves the earlier result in the store, which keeps the owner it has.
export function landCraft(recipeId, results, actorId) {
  running.delete(recipeId);
  for (const result of results) {
    if (result && typeof result === 'object' && !owners.has(result)) {
      owners.set(result, actorId ?? null);
    }
  }
}

// A result nobody recorded (one seeded outside a craft) is shown to every character.
export function resultShownTo(recipeId, result, actorId) {
  if (!result) return false;
  const owner = owners.has(result) ? owners.get(result) : running.get(recipeId);
  return owner === undefined || owner === (actorId ?? null);
}
