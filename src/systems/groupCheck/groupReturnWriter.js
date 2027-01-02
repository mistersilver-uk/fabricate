/**
 * Returns the materials a group check took (`data-models/spec.md` § Group Check Materials). Each
 * receipt row adds to the source's current stack by increment, or re-creates the item with its
 * component identity when the stack is gone; a quantity is never written from memory.
 */
import { readStoredStackQuantity, updateStackQuantity } from '../itemStackQuantity.js';

/** The live document at `uuid`, or null. */
function liveDocument(uuid) {
  if (typeof uuid !== 'string' || uuid === '') return null;
  try {
    return globalThis.fromUuidSync?.(uuid) ?? null;
  } catch {
    return null;
  }
}

/** The stack the row was taken from, when it still exists on its source actor. */
const heldStack = (actor, itemUuid) =>
  [...(actor.items ?? [])].find((item) => item?.uuid === itemUuid) ?? null;

/** Adds `quantity` to whatever `stack` holds now. */
async function addTo(stack, quantity) {
  const now = readStoredStackQuantity(stack, { absentDefault: 1 });
  await updateStackQuantity(stack, now + quantity, undefined, { throwOnRefusal: true });
}

/** Writes one row back; answers how to undo it, or `{ missing }` for a source that is gone. */
async function returnRow(engine, system, row) {
  const quantity = Math.max(0, Math.trunc(Number(row?.quantity) || 0));
  if (quantity <= 0) return {};
  const actor = liveDocument(row.actorUuid);
  if (!actor) return { missing: row.actorUuid ?? null };
  const stack = heldStack(actor, row.itemUuid);
  if (stack) {
    await addTo(stack, quantity);
    return { undo: () => addTo(stack, -quantity) };
  }
  const created = await engine._restoreComponentItem({
    actor,
    system,
    componentId: row.componentId ?? null,
    quantity,
    name: row.name ?? null,
    img: row.img ?? null,
  });
  if (!created) throw new Error('A returned group check material could not be re-created');
  return { undo: () => created.delete() };
}

/** Undoes `applied` in reverse; answers whether every undo succeeded. */
async function compensate(applied) {
  let clean = true;
  for (const undo of applied.toReversed()) {
    try {
      await undo();
    } catch (error) {
      console.error('Fabricate | A group check return could not be compensated:', error);
      clean = false;
    }
  }
  return clean;
}

/**
 * Returns `rows` (consumption receipt rows) in order. Answers `{ ok, returned, missing,
 * compensationFailed }`: a source actor that no longer exists is logged and credited to no one,
 * and a failed write undoes the rows already returned, in reverse.
 */
export async function returnGroupMaterials({ engine, system, rows }) {
  const applied = [];
  const missing = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    let done;
    try {
      done = await returnRow(engine, system, row);
    } catch (error) {
      console.error('Fabricate | A group check material could not be returned:', error);
      const clean = await compensate(applied.map((entry) => entry.undo));
      return { ok: false, returned: 0, missing, compensationFailed: !clean };
    }
    if (Object.hasOwn(done, 'missing')) {
      console.error(
        `Fabricate | A group check material was not returned: its source ${done.missing} is gone.`
      );
      missing.push(done.missing);
    } else if (done.undo) applied.push(done);
  }
  return { ok: missing.length === 0, returned: applied.length, missing, compensationFailed: false };
}
