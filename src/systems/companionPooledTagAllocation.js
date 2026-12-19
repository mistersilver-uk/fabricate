/**
 * The pooled stock plan both pooled members share: component costs drain first, documents one
 * bucket takes withdrawn from the next, and a tag cost then draws only from the quantity left.
 * Tag membership is the recipes-and-steps rule: an item's `flags.fabricate.tags` unioned with its
 * resolved component's `tags`, keyed by the system's `itemTags` ids. Every draw runs in actor
 * order, then item order: arbitrary but deterministic. Foundry-free; nothing awaited or written.
 */

import { getFabricateFlag } from '../config/flags.js';
import { findMatchingComponent } from '../utils/essenceResolver.js';

import { readStackQuantity } from './itemStackQuantity.js';
import { planFirstFitDrain, pooledItemOrder } from './pooledAllocation.js';
import { resolvedComponentsFor } from './scopedEntityReads.js';

/** A system's tag ids, its `itemTags` (or the legacy `tags` alias), strings only. */
export function systemTagIds(system) {
  const tags = Array.isArray(system?.itemTags) ? system.itemTags : system?.tags;
  return Array.isArray(tags) ? tags.filter((tag) => typeof tag === 'string' && tag !== '') : [];
}

/** Whether `item` carries `tagId`, on its own flag or on the component it resolves to. */
export function itemCarriesTag(item, system, tagId) {
  const flagTags = getFabricateFlag(item, 'tags', []);
  if (Array.isArray(flagTags) && flagTags.includes(tagId)) return true;
  const component = findMatchingComponent(item, resolvedComponentsFor(system), system?.id);
  return Array.isArray(component?.tags) && component.tags.includes(tagId);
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

/** One component's matched documents in pooled order, tested by identity against the actors' own. */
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

/** The quantity each drained document keeps once `buckets` are taken, by document. */
export function stockRemainder(buckets) {
  const remainder = new Map();
  for (const bucket of buckets) {
    for (const take of bucket.plan?.takes ?? []) remainder.set(take.item, take.remainingQuantity);
  }
  return remainder;
}

/** What `item` can still give: its remainder once drained, else its whole stack. */
const freeQuantity = (item, remainder) =>
  remainder.has(item) ? remainder.get(item) : readStackQuantity(item);

/** The tag's documents in pooled order that can still give something. */
function tagStock(actors, system, tagId, remainder) {
  return pooledItemOrder(actors).filter(
    (item) => itemCarriesTag(item, system, tagId) && freeQuantity(item, remainder) > 0
  );
}

/** How much of a tag the pool can still give, over `remainder`. */
export function countTagStock(actors, system, tagId, remainder) {
  return tagStock(actors, system, tagId, remainder).reduce(
    (total, item) => total + freeQuantity(item, remainder),
    0
  );
}

/**
 * Plan one tag cost over the free stock, in `planFirstFitDrain`'s shape, and withdraw what it
 * takes from `remainder`, so a later tag cost sees only what this one left.
 */
export function planTagDrain(actors, system, tagId, quantity, remainder) {
  const stock = tagStock(actors, system, tagId, remainder);
  const plan = planFirstFitDrain(stock, quantity, (item) => freeQuantity(item, remainder));
  for (const take of plan.takes) remainder.set(take.item, take.remainingQuantity);
  return plan;
}
