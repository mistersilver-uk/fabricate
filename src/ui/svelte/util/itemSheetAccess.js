// The player's way to an Item sheet: resolve the Item the GM allowed, offer it only where Foundry
// would let this user open it, and open it. Foundry still enforces its own permission; nothing
// here raises anyone's.

function permitted(doc, user) {
  const pack = doc?.pack ? globalThis.game?.packs?.get?.(doc.pack) : null;
  const holder = typeof pack?.testUserPermission === 'function' ? pack : doc;
  if (typeof holder?.testUserPermission !== 'function') return false;
  return holder.testUserPermission(user, 'OBSERVER') === true;
}

/** The Item for `uuid` when this user may open its sheet, else `null`; a failed lookup is absence. */
export async function resolveOpenableItem(uuid) {
  if (!uuid || typeof globalThis.fromUuid !== 'function') return null;
  try {
    const doc = await globalThis.fromUuid(uuid);
    // The permission is read first: `sheet` constructs the application on its first read.
    if (!doc || !permitted(doc, globalThis.game?.user) || !doc.sheet) return null;
    return doc;
  } catch {
    return null;
  }
}

/** Render the Item's sheet; both application generations accept `render(true)`. */
export function openItemSheet(doc) {
  doc?.sheet?.render?.(true);
}
