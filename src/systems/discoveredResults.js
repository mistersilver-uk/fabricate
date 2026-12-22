/**
 * Which hidden results each character has made, per recipe and component (`data-models`
 * § Discovered Results Flag): the reader, the record an award writes, and the deletions recipe
 * removal and a knowledge reset make. Recording runs after the Items exist, so it never throws.
 */
import {
  DISCOVERED_RESULTS_FLAG_KEY,
  FABRICATE_FLAG_NAMESPACE,
  forcedDeletionEntry,
  getFabricateFlag,
  isWritableFlagKeySegment,
} from '../config/flags.js';
import { normalizeDisclosure } from '../models/disclosure.js';
import { arrayOrEmpty as list, isPlainObject, stringOrEmpty } from '../utils/scalars.js';

const FLAG_PATH = `flags.${FABRICATE_FLAG_NAMESPACE}.${FABRICATE_FLAG_NAMESPACE}.${DISCOVERED_RESULTS_FLAG_KEY}`;

const loggedUnsafe = new Set();

/** Whether `result` is hidden until made, its disclosure normalized wherever it was read from. */
export function isHiddenResult(result) {
  return normalizeDisclosure(result?.disclosure, { hideable: true })?.hidden === true;
}

/** `actor`'s discoveries as `{ [recipeId]: { [componentId]: entry } }`, `{}` when it has none. */
export function readDiscoveredResults(actor) {
  const map = getFabricateFlag(actor, DISCOVERED_RESULTS_FLAG_KEY, null);
  return isPlainObject(map) ? map : {};
}

/** The recipe ids `actor` holds discoveries under. */
export function discoveredResultRecipeIds(actor) {
  return Object.keys(readDiscoveredResults(actor));
}

function writableKeys(recipeId, componentId) {
  if (isWritableFlagKeySegment(recipeId) && isWritableFlagKeySegment(componentId)) return true;
  const key = `${recipeId}/${componentId}`;
  if (!loggedUnsafe.has(key)) {
    loggedUnsafe.add(key);
    console.warn('Fabricate | A hidden result cannot be recorded under its ids', key);
  }
  return false;
}

/** The hidden, positively awarded results of `awarded` not yet recorded, once per component. */
function newDiscoveries(recipeId, awarded, known) {
  const found = new Map();
  for (const { result, componentId, quantity } of list(awarded)) {
    if (!(Number(quantity) > 0) || !componentId || !isHiddenResult(result)) continue;
    if (Object.hasOwn(known, componentId) || found.has(componentId)) continue;
    if (!writableKeys(recipeId, componentId)) continue;
    const hiddenName = stringOrEmpty(
      normalizeDisclosure(result.disclosure, { hideable: true }).hiddenName
    );
    found.set(componentId, { resultId: stringOrEmpty(result.id), componentId, hiddenName });
  }
  return [...found.values()];
}

/**
 * Record what `awarded` (`[{ result, componentId, quantity }]`) made of `recipe`'s hidden results
 * on `actor`, writing only the new leaves in one update. Answers `[{ resultId, componentId,
 * hiddenName }]` for what it wrote; a failed write is logged and answers `[]`.
 */
export async function recordDiscoveredResults(actor, recipe, awarded, { now = Date.now } = {}) {
  try {
    const recipeId = stringOrEmpty(recipe?.id);
    if (!recipeId || typeof actor?.update !== 'function') return [];
    const known = readDiscoveredResults(actor)[recipeId];
    const discoveries = newDiscoveries(recipeId, awarded, isPlainObject(known) ? known : {});
    if (discoveries.length === 0) return [];
    const discoveredAt = now();
    const update = Object.fromEntries(
      discoveries.map(({ componentId }) => [
        `${FLAG_PATH}.${recipeId}.${componentId}`,
        { discoveredAt },
      ])
    );
    await actor.update(update);
    return discoveries;
  } catch (error) {
    console.error('Fabricate | Recording a discovered result failed', error);
    return [];
  }
}

/**
 * One award's discovery bookkeeping: `begin(result)` before each award call attributes the
 * receipts that call leaves in `receiptCollector` to `result`, so a call that throws part way still
 * counts what it created; `record` writes them once, and `attach` carries the answer on `items`.
 */
export function createDiscoveryTracker(receiptCollector) {
  const marks = [];
  let discoveries = [];
  const awarded = () => {
    const receipts = receiptCollector.snapshot();
    return marks.flatMap(({ result, at }, index) =>
      receipts.slice(at, marks[index + 1]?.at ?? receipts.length).map((receipt) => ({
        result,
        componentId: receipt.componentId,
        quantity: receipt.quantity,
      }))
    );
  };
  return {
    begin(result) {
      marks.push({ result, at: receiptCollector.snapshot().length });
    },
    async record(actor, recipe) {
      discoveries = await recordDiscoveredResults(actor, recipe, awarded());
      return discoveries;
    },
    attach(items) {
      if (Array.isArray(items)) {
        Object.defineProperty(items, 'discoveries', { value: Object.freeze([...discoveries]) });
      }
      return items;
    },
  };
}

/** `value` as a reply's `discoveries`: each entry's ids and stand-in name, malformed ones dropped. */
export function discoveryRecords(value) {
  return list(value)
    .filter((entry) => stringOrEmpty(entry?.resultId) && stringOrEmpty(entry?.componentId))
    .map(({ resultId, componentId, hiddenName }) => ({
      resultId,
      componentId,
      hiddenName: typeof hiddenName === 'string' ? hiddenName : '',
    }));
}

/** The reply fields for `value`'s discoveries: absent when there are none. */
export function discoveryFields(value) {
  const discoveries = discoveryRecords(value);
  return discoveries.length > 0 ? { discoveries } : {};
}

/** A legacy craft reply with its awarded Items' discoveries lifted beside `results`. */
export function withCraftDiscoveries(reply) {
  if (!isPlainObject(reply) || Object.hasOwn(reply, 'discoveries')) return reply;
  return { ...reply, ...discoveryFields(reply.results?.discoveries) };
}

/** The update entries deleting `actor`'s discoveries under each of `recipeIds` it holds. */
export function discoveredResultsDeletions(actor, recipeIds) {
  const held = readDiscoveredResults(actor);
  const entries = [...new Set(list(recipeIds))]
    .filter((id) => Object.hasOwn(held, id) && isWritableFlagKeySegment(id))
    .map((id) => forcedDeletionEntry(FLAG_PATH, id))
    .filter(Boolean);
  return Object.fromEntries(entries);
}

/** Delete `actor`'s discoveries under every recipe id `isStale` answers true for. */
export async function forgetDiscoveredResultsWhere(actor, isStale) {
  const stale = discoveredResultRecipeIds(actor).filter((id) => isStale(id));
  const update = discoveredResultsDeletions(actor, stale);
  if (Object.keys(update).length > 0) await actor.update(update);
}
