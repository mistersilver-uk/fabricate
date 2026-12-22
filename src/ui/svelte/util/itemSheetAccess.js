// The player's way to an Item sheet: resolve the Item the GM allowed, offer it only where Foundry
// would let this user open it, and open it. Foundry still enforces its own permission; nothing
// here raises anyone's.

/**
 * Whether `user` may open `doc`'s sheet: Observer access, read through a compendium Item's pack,
 * and a sheet to open. The one rule the GM's dialog names players by and the player's button follows.
 * The permission is read first, because `sheet` constructs the application on its first read.
 */
export function mayOpenItemSheet(doc, user) {
  if (!doc || !user) return false;
  const pack = doc.compendium ?? (doc.pack ? globalThis.game?.packs?.get?.(doc.pack) : null);
  const holder = typeof pack?.testUserPermission === 'function' ? pack : doc;
  if (typeof holder?.testUserPermission !== 'function') return false;
  return holder.testUserPermission(user, 'OBSERVER') === true && Boolean(doc.sheet);
}

/** The Item for `uuid` when this user may open its sheet, else `null`; a failed lookup is absence. */
export async function resolveOpenableItem(uuid) {
  if (!uuid || typeof globalThis.fromUuid !== 'function') return null;
  try {
    const doc = await globalThis.fromUuid(uuid);
    return mayOpenItemSheet(doc, globalThis.game?.user) ? doc : null;
  } catch {
    return null;
  }
}

/** Render the Item's sheet; both application generations accept `render(true)`. */
export function openItemSheet(doc) {
  doc?.sheet?.render?.(true);
}
