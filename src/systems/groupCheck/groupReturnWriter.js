/**
 * Returns the materials a group check took (`data-models/spec.md` § Group Check Materials). Each
 * receipt row is added to the stack it came from, or re-created with its component identity when
 * that stack is gone, through `writeItemAward`, which reads the persisted quantity, requires the
 * write to be acknowledged and records a receipt for it.
 */
import { stampItemDataRoleIdentity } from '../../config/flags.js';
import { findById, getDefinitionIndex } from '../../utils/definitionIndex.js';
import { setStackQuantity } from '../itemStackQuantity.js';
import {
  confirmItemConsumption,
  createItemReceiptCollector,
  isDefiniteEffectRefusal,
  sourceItemQuantity,
  writeItemAward,
} from '../runHistoryEvidence.js';
import { resolvedComponentsFor } from '../scopedEntityReads.js';

/** The world Actor at `uuid`, or null: anything else the uuid names counts as gone. */
function liveActor(uuid) {
  if (typeof uuid !== 'string' || uuid === '') return null;
  try {
    const found = globalThis.fromUuidSync?.(uuid) ?? null;
    return found?.documentName === 'Actor' ? found : null;
  } catch {
    return null;
  }
}

/** The stack the row was taken from, when it still exists on its source actor. */
const heldStack = (actor, itemUuid) =>
  [...(actor.items ?? [])].find((item) => item?.uuid === itemUuid) ?? null;

/** The item data that re-creates a row: its component's source item, else a stand-in. */
async function restoredItemData(system, row, quantity) {
  const component = findById(getDefinitionIndex(resolvedComponentsFor(system)), row.componentId);
  let source = null;
  if (component?.registeredItemUuid) {
    source = await Promise.resolve(globalThis.fromUuid?.(component.registeredItemUuid)).catch(
      () => null
    );
  }
  const name = component?.name || row.name;
  if (!source && !name) return null;
  const itemData = source?.toObject?.() ?? {
    name,
    img: component?.img || row.img || 'icons/svg/item-bag.svg',
    type: 'loot',
    system: {},
  };
  itemData.system ??= {};
  setStackQuantity(itemData, quantity);
  if (component?.id) stampItemDataRoleIdentity(itemData, system?.id, 'componentId', component.id);
  return itemData;
}

/** Whether a failed write provably changed nothing: refused, or the stack or items unchanged. */
function provablyUnchanged(error, { stack, before, actor, itemCount }) {
  if (isDefiniteEffectRefusal(error)) return true;
  if (stack) return sourceItemQuantity(stack) === before;
  return [...(actor.items ?? [])].length === itemCount;
}

/** Writes one row back. Answers `{ undo }`, `{ missing }`, or throws `{ unchanged }` on a failure. */
async function returnRow({ system, row, receipts }) {
  const quantity = Math.max(0, Math.trunc(Number(row?.quantity) || 0));
  if (quantity <= 0) return {};
  const actor = liveActor(row.actorUuid);
  if (!actor) return { missing: row.actorUuid ?? null };
  const stack = heldStack(actor, row.itemUuid);
  const witness = {
    stack,
    actor,
    before: stack ? sourceItemQuantity(stack) : null,
    itemCount: [...(actor.items ?? [])].length,
  };
  const identity = row.componentId ? { componentId: row.componentId } : {};
  try {
    const itemData = stack ? null : await restoredItemData(system, row, quantity);
    if (!stack && !itemData) throw new Error('A returned material has nothing to re-create from');
    const written = await writeItemAward({
      actor,
      itemData,
      existing: stack,
      quantity,
      receiptCollector: receipts,
      receiptIdentity: identity,
    });
    return {
      undo: stack ? () => confirmItemConsumption(stack, quantity) : () => written.delete(),
    };
  } catch (error) {
    throw Object.assign(
      new Error('A group check material could not be returned', { cause: error }),
      {
        unchanged: provablyUnchanged(error, witness),
      }
    );
  }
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
 * Returns `rows` (consumption receipt rows) in order. Answers `{ ok, returned, missing, failed,
 * uncertain, receipts }`:
 * - a source actor that no longer exists is logged, credited to no one, and named in `missing`;
 * - a failed write undoes the rows already returned, in reverse, and sets `failed`;
 * - `uncertain` says a failed write or its undo may have changed stock.
 */
export async function returnGroupMaterials({ system, rows }) {
  const receipts = createItemReceiptCollector();
  const applied = [];
  const missing = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    let done;
    try {
      done = await returnRow({ system, row, receipts });
    } catch (error) {
      console.error('Fabricate | A group check material could not be returned:', error.cause);
      const clean = await compensate(applied);
      const uncertain = !clean || error.unchanged !== true;
      return { ok: false, returned: 0, missing, failed: true, uncertain, receipts: [] };
    }
    if (Object.hasOwn(done, 'missing')) {
      console.error(
        `Fabricate | A group check material was not returned: its source ${done.missing} is gone.`
      );
      missing.push(done.missing);
    } else if (done.undo) applied.push(done.undo);
  }
  return {
    ok: missing.length === 0,
    returned: applied.length,
    missing,
    failed: false,
    uncertain: false,
    receipts: receipts.snapshot(),
  };
}
