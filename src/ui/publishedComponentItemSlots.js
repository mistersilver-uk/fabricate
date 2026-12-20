/**
 * The published component seam's `itemSlot` kind: one host element per item of a keyed `data` key,
 * which a companion fills through `handle.slot(key, itemId)`. An element is made when its id first
 * appears with the key holding `true`, kept across every later update that still lists the id, and
 * released, detached and forgotten, once the id leaves the list. Plain JS with no Svelte import.
 * The contract is `openspec/specs/ui-extension-points/spec.md` § Published UI Components.
 */

/**
 * Registration's refusal of an `itemSlot` key, as a message tail, or `null`: its `items` must name
 * another `data` key of the entry that states `keyedBy`, and only an `itemSlot` key states `items`.
 */
export function itemSlotFault(entry, key, spec) {
  if (spec.kind !== 'itemSlot') {
    return spec.items === undefined
      ? null
      : `${entry.name} "${key}" states items on a ${spec.kind}`;
  }
  const name = spec.items;
  const list = typeof name === 'string' && Object.hasOwn(entry.props, name) && entry.props[name];
  if (list && list.kind === 'data' && list.keyedBy !== undefined) return null;
  return `${entry.name} "${key}" has an unknown items "${String(name)}"`;
}

const itemSlotKeys = (entry) =>
  Object.keys(entry.props).filter((key) => entry.props[key].kind === 'itemSlot');

/** The ids `props` lists under the `itemSlot` key's `items`, in order; a non-array lists none. */
function listedIds(entry, spec, props) {
  const items = props[spec.items];
  const member = entry.props[spec.items].keyedBy;
  return Array.isArray(items) ? items.map((item) => item[member]) : [];
}

/**
 * Gives each listed id of every `itemSlot` key its element, once the key has held `true`, and
 * releases each element whose id is no longer listed; `release(element)` runs before it detaches.
 */
export function requestItemSlots(entry, record, props, release) {
  for (const key of itemSlotKeys(entry)) {
    const spec = entry.props[key];
    const held = record.itemSlots.get(key);
    if (!held && props[key] !== true) continue;
    const hosts = held ?? new Map();
    record.itemSlots.set(key, hosts);
    const ids = new Set(listedIds(entry, spec, props));
    for (const [id, element] of hosts) {
      if (ids.has(id)) continue;
      release(element);
      element.remove();
      hosts.delete(id);
    }
    for (const id of ids) {
      if (hosts.has(id)) continue;
      const element = record.target.ownerDocument.createElement(spec.element ?? 'div');
      element.style.display = 'contents';
      hosts.set(id, element);
    }
  }
}

/** Every item host one mount holds, for the nesting and ownership walks. */
export const itemSlotElements = (record) =>
  [...record.itemSlots.values()].flatMap((hosts) => [...hosts.values()]);

/** The host of `item` under the `itemSlot` key, read by its `keyedBy` member, or `null`. */
export function itemSlotOf(entry, record, key, item) {
  const member = entry.props[entry.props[key].items].keyedBy;
  return record.itemSlots.get(key)?.get(item?.[member]) ?? null;
}

/** What `handle.slot(key, id)` answers for an `itemSlot` key: the id's host, or `null`. */
export const itemSlotById = (record, key, id) => record.itemSlots.get(key)?.get(id) ?? null;

export function detachItemSlots(record) {
  for (const element of itemSlotElements(record)) element.remove();
  record.itemSlots.clear();
}
