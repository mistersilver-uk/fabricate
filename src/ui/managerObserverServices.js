/**
 * The manager's answer to "who could open this item's sheet": the players holding Observer access
 * to the Item behind a component or Tool, named for the GM's "What players see" dialog.
 */
const OBSERVER_LEVEL = () => globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OBSERVER ?? 2;

// A player is neither a GM nor a user whose role is below Player, which is how a banned user reads.
function isPlayer(user) {
  if (!user || user.isGM === true) return false;
  if (typeof user.hasRole === 'function') return user.hasRole('PLAYER') === true;
  return Number(user.role ?? 0) >= Number(globalThis.CONST?.USER_ROLES?.PLAYER ?? 1);
}

// A compendium Item is read through its pack's role ownership, any other through the Item itself.
function holdsObserver(doc, user) {
  const pack = doc.compendium;
  if (typeof pack?.getUserLevel === 'function') return pack.getUserLevel(user) >= OBSERVER_LEVEL();
  return doc.testUserPermission?.(user, 'OBSERVER') === true;
}

/**
 * The names, one per player who holds Observer access to the document at `uuid`: their character's
 * name, or their own where they have no character. A uuid that is blank, unresolved or rejects
 * answers none.
 *
 * @param {string} uuid
 * @returns {Promise<string[]>}
 */
export async function findObserverHolders(uuid) {
  const id = String(uuid ?? '').trim();
  if (!id || typeof globalThis.fromUuid !== 'function') return [];
  let doc = null;
  try {
    doc = await globalThis.fromUuid(id);
  } catch {
    return [];
  }
  if (!doc) return [];
  const users = [...(globalThis.game?.users?.contents ?? [])];
  return users
    .filter((user) => isPlayer(user) && holdsObserver(doc, user))
    .map((user) => user.character?.name || user.name);
}

/** The service bag entry the manager composes. */
export const observerServices = () => ({ findObserverHolders });
