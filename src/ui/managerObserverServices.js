/**
 * The manager's answer to "who could open this item's sheet": the players holding Observer access
 * to the Item behind a component or Tool, named for the GM's "What players see" dialog.
 */
import { mayOpenItemSheet } from './svelte/util/itemSheetAccess.js';

// A player is neither a GM nor a user whose role is below Player, which is how a banned user reads.
function isPlayer(user) {
  if (!user || user.isGM === true) return false;
  if (typeof user.hasRole === 'function') return user.hasRole('PLAYER') === true;
  return Number(user.role ?? 0) >= Number(globalThis.CONST?.USER_ROLES?.PLAYER ?? 1);
}

/**
 * The names, one per player who may open the sheet of the document at `uuid`, by the rule the
 * player's button follows: their character's name, or their own where they have no character. A
 * uuid that is blank, unresolved or rejects answers none.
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
    .filter((user) => isPlayer(user) && mayOpenItemSheet(doc, user))
    .map((user) => user.character?.name || user.name);
}
