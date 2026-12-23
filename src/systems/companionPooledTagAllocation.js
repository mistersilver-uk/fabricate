/**
 * The pooled stock plan both pooled members share: component costs drain first, documents one
 * bucket takes withdrawn from the next, and a tag cost then draws only from the quantity left.
 * A stack carries a tag through its own `flags.fabricate.tags` or a tagged component of the system,
 * matched by the published `findComponentItems` (identity, else a case-sensitive name), never
 * the case-insensitive tier, since a tag cost deletes. Every draw runs in actor order, then item
 * order: arbitrary but deterministic. Foundry-free; nothing awaited or written.
 */

import { getFabricateFlag } from '../config/flags.js';

import { readStackQuantity } from './itemStackQuantity.js';
import { planFirstFitDrain, pooledItemOrder } from './pooledAllocation.js';
import { resolvedComponentsFor } from './scopedEntityReads.js';

/** Whether tags are switched off: the system's `enableTags`, or `features.enableTags`, is false. */
const tagsDisabled = (system) =>
  system?.enableTags === false || system?.features?.enableTags === false;

/** A system's tag ids, its `itemTags` (or the legacy `tags` alias); none with tags switched off. */
export function systemTagIds(system) {
  if (tagsDisabled(system)) return [];
  const tags = Array.isArray(system?.itemTags) ? system.itemTags : system?.tags;
  return Array.isArray(tags) ? tags.filter((tag) => typeof tag === 'string' && tag !== '') : [];
}

/** Whether `item`'s own tag flag holds `tagId`. */
function flagCarriesTag(item, tagId) {
  const flagTags = getFabricateFlag(item, 'tags', []);
  return Array.isArray(flagTags) && flagTags.includes(tagId);
}

/**
 * Add `quantity` of one component to its (system, component) bucket, made on first use: two costs
 * naming one component share a bucket, so they never take the same stack twice.
 */
export function joinComponentDemand(buckets, system, component, quantity) {
  const key = JSON.stringify([system?.id, component?.id]);
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { system, component, rows: [], total: 0, plan: null };
    buckets.set(key, bucket);
  }
  bucket.total += quantity;
  return bucket;
}

/** One component's matched documents in pooled order, by identity against the actors' own. */
function matchedPooledOrder(actors, component, system, findComponentItems) {
  const matched = new Set();
  for (const actor of actors) {
    for (const item of findComponentItems?.(actor, component, system) ?? []) {
      if (item) matched.add(item);
    }
  }
  return pooledItemOrder(actors).filter((item) => matched.has(item));
}

/**
 * Plan every bucket's first-fit drain onto `bucket.plan`. A satisfied bucket's documents are
 * withdrawn from later buckets, conservatively: it may refuse what a perfect allocator could pay,
 * but never lets two plans drain one stack.
 */
export function drainComponentBuckets(actors, buckets, findComponentItems) {
  const claimed = new Set();
  for (const bucket of buckets) {
    const candidates = matchedPooledOrder(
      actors,
      bucket.component,
      bucket.system,
      findComponentItems
    ).filter((item) => !claimed.has(item));
    bucket.plan = planFirstFitDrain(candidates, bucket.total);
    if (!bucket.plan.satisfied) continue;
    for (const take of bucket.plan.takes) claimed.add(take.item);
  }
}

/** What each document keeps once the satisfied `buckets` are taken; a short one takes nothing. */
export function stockRemainder(buckets) {
  const remainder = new Map();
  for (const bucket of buckets) {
    if (bucket.plan?.satisfied !== true) continue;
    for (const take of bucket.plan.takes) remainder.set(take.item, take.remainingQuantity);
  }
  return remainder;
}

/** What `item` can still give: its remainder once drained, else its whole stack. */
const freeQuantity = (item, remainder) =>
  remainder.has(item) ? remainder.get(item) : readStackQuantity(item);

/**
 * The tag's documents in pooled order that can still give something. `pool` is `{ actors,
 * findComponentItems, remainder }`; only the system's own components are consulted.
 */
function tagStock({ actors, findComponentItems, remainder }, system, tagId) {
  const tagged = new Set();
  for (const component of resolvedComponentsFor(system)) {
    if (!Array.isArray(component?.tags) || !component.tags.includes(tagId)) continue;
    for (const item of matchedPooledOrder(actors, component, system, findComponentItems)) {
      tagged.add(item);
    }
  }
  return pooledItemOrder(actors).filter(
    (item) => (tagged.has(item) || flagCarriesTag(item, tagId)) && freeQuantity(item, remainder) > 0
  );
}

/** How much of a tag the pool can still give, over `pool.remainder`. */
export function countTagStock(pool, system, tagId) {
  return tagStock(pool, system, tagId).reduce(
    (total, item) => total + freeQuantity(item, pool.remainder),
    0
  );
}

/**
 * Plan one tag cost over the free stock, in `planFirstFitDrain`'s shape. A satisfied plan
 * withdraws what it takes from `pool.remainder`, so a later tag cost sees only what it left.
 */
export function planTagDrain(pool, system, tagId, quantity) {
  const { remainder } = pool;
  const plan = planFirstFitDrain(tagStock(pool, system, tagId), quantity, (item) =>
    freeQuantity(item, remainder)
  );
  if (plan.satisfied) {
    for (const take of plan.takes) remainder.set(take.item, take.remainingQuantity);
  }
  return plan;
}
