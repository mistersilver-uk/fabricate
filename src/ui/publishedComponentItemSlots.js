/**
 * The published component seam's `itemSlot` kind: one host element per item of a keyed `data` key,
 * which a companion fills through `handle.slot(key, itemId)`. An element is made when its id first
 * appears while the slot is drawn, kept across every later update that still lists the id while it
 * is, and released, detached and forgotten once the id leaves the list or the slot stops being
 * drawn: the key holds `true` and, where the key states `drawnWhen`, one of those `data` keys is
 * truthy. Plain JS with no Svelte import.
 * The contract is `openspec/specs/ui-extension-points/spec.md` § Published UI Components.
 */

const isDataKey = (entry, name) =>
  typeof name === 'string' && Object.hasOwn(entry.props, name) && entry.props[name].kind === 'data';

/**
 * Registration's refusal of an `itemSlot` key, as a message tail, or `null`: its `items` must name
 * another `data` key of the entry that states `keyedBy`, its `drawnWhen`, when stated, a non-empty
 * array of `data` keys, and only an `itemSlot` key states either.
 */
export function itemSlotFault(entry, key, spec) {
  if (spec.kind !== 'itemSlot') {
    const stated = ['items', 'drawnWhen'].find((member) => spec[member] !== undefined);
    return stated ? `${entry.name} "${key}" states ${stated} on a ${spec.kind}` : null;
  }
  const name = spec.items;
  if (!isDataKey(entry, name) || entry.props[name].keyedBy === undefined) {
    return `${entry.name} "${key}" has an unknown items "${String(name)}"`;
  }
  const flags = spec.drawnWhen;
  const sound =
    flags === undefined ||
    (Array.isArray(flags) && flags.length > 0 && flags.every((flag) => isDataKey(entry, flag)));
  return sound
    ? null
    : `${entry.name} "${key}" has an unknown drawnWhen "${JSON.stringify(flags)}"`;
}

const itemSlotKeys = (entry) =>
  Object.keys(entry.props).filter((key) => entry.props[key].kind === 'itemSlot');

/** The ids `props` lists under the `itemSlot` key's `items`, in order; a non-array lists none. */
function listedIds(entry, spec, props) {
  const items = props[spec.items];
  const member = entry.props[spec.items].keyedBy;
  return Array.isArray(items) ? items.map((item) => item[member]) : [];
}

/** Whether `props` draw the `itemSlot` key: it holds `true`, and one `drawnWhen` key is truthy. */
const isDrawn = (spec, key, props) =>
  props[key] === true && (spec.drawnWhen ?? [key]).some((flag) => props[flag]);

/**
 * Gives each listed id of every drawn `itemSlot` key its element, and releases each element whose
 * id is no longer listed, or every element once the key is not drawn; `release(element)` runs
 * before it detaches.
 */
export function requestItemSlots(entry, record, props, release) {
  for (const key of itemSlotKeys(entry)) {
    const spec = entry.props[key];
    const drawn = isDrawn(spec, key, props);
    const hosts = record.itemSlots.get(key) ?? new Map();
    if (drawn) record.itemSlots.set(key, hosts);
    else record.itemSlots.delete(key);
    const ids = new Set(drawn ? listedIds(entry, spec, props) : []);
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
