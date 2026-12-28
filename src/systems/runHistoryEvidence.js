import { isSafeFlagKeySegment, markForcedDeletion } from '../config/flags.js';

import {
  hasStackQuantity,
  itemStackQuantityPath,
  readStackQuantity,
  readStoredStackQuantity,
  StackQuantityPathRefusal,
  stackQuantityUpdate,
  updateStackQuantity,
} from './itemStackQuantity.js';
import { getRunLifecycleContract, incrementRunRevision } from './runLifecycleState.js';

const text = (value) => (typeof value === 'string' && value.trim() ? value : null);
const list = (value) => (Array.isArray(value) ? value : []);
const states = new Set(['pending', 'complete', 'uncertain', 'notApplicable']);

/**
 * Executed check metadata is accepted only when it agrees with the result being persisted: the
 * `product` is `sum` or `count`, the `direction` `over` or `under`, snapshot and result name the
 * same, and the result rolled a finite total or, counting, failed on a zero pool.
 */
export function checkResolutionEvidence(source, { executed = false } = {}) {
  const snapshot = source?.resolutionSnapshot;
  const result = source?.lastCheckResult?.data;
  const { product, direction } = snapshot ?? {};
  const rolled =
    Number.isFinite(result?.total) || (product === 'count' && result?.zeroPool === true);
  return executed &&
    snapshot?.kind === 'check' &&
    (product === 'sum' || product === 'count') &&
    (direction === 'over' || direction === 'under') &&
    rolled &&
    result?.product === product &&
    result.direction === direction
    ? { product, direction }
    : {};
}

export function receiptQuantity(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** The roll a rolled amount awarded: `{formula, total}` and nothing more, because
 *  this persists. `total` is the roll as it fell, so it may be negative where `quantity` is 0. */
function rolledRecord(value) {
  const formula = text(value?.formula);
  const total = Number(value?.total);
  return formula && Number.isFinite(total) ? { formula, total } : null;
}

export function itemReceipt(entry = {}) {
  const source = entry && typeof entry === 'object' ? entry : {};
  const receipt = Object.fromEntries(
    ['actorUuid', 'itemUuid', 'name', 'img'].map((key) => [key, text(source[key])])
  );
  const quantity =
    typeof source.quantity === 'string' && source.quantity.trim()
      ? Number(source.quantity)
      : source.quantity;
  receipt.quantity = receiptQuantity(quantity);
  for (const key of ['componentId', 'resultRowId', 'sourceItemUuid']) {
    if (Object.hasOwn(source, key)) receipt[key] = text(source[key]);
  }
  // Omitted rather than nulled for a fixed amount: presence is the mode, as it is on the result.
  const rolled = rolledRecord(source.rolled);
  if (rolled) receipt.rolled = rolled;
  return receipt;
}

const rewardExtras = (entry, keys) =>
  Object.fromEntries(keys.filter((key) => text(entry?.[key])).map((key) => [key, entry[key]]));

/** A step's currency credit, or `null` when malformed; `amount` 0 is an empty award. */
export function currencyCreditRecord(entry) {
  const [resultId, unit, amount] = [text(entry?.resultId), text(entry?.unit), entry?.amount];
  if (!resultId || !unit || !Number.isSafeInteger(amount) || amount < 0) return null;
  const rolled = rolledRecord(entry.rolled);
  return {
    resultId,
    ...rewardExtras(entry, ['alternativeId']),
    unit,
    amount,
    ...(rolled && { rolled }),
    ...rewardExtras(entry, ['label', 'reason', 'unitName']),
  };
}

/** A settled currency spend `{ unit, amount }`: a unit, a positive finite amount and no `resultId`. */
function currencySpendRecord(entry) {
  const [unit, amount] = [text(entry?.unit), entry?.amount];
  if (!unit || text(entry?.resultId)) return null;
  return Number.isFinite(amount) && amount > 0 ? { unit, amount } : null;
}

/** A step's knowledge grant, or `null` when malformed. */
export function knowledgeGrantRecord(entry) {
  const [resultId, recipeId] = [text(entry?.resultId), text(entry?.recipeId)];
  if (!resultId || !recipeId || !['granted', 'alreadyKnown'].includes(entry.outcome)) return null;
  return {
    resultId,
    ...rewardExtras(entry, ['alternativeId']),
    recipeId,
    outcome: entry.outcome,
    ...rewardExtras(entry, ['recipeName']),
  };
}

/** An Iterative stage's Tool as its card names it, `{ componentId, itemUuid, name, img }`. */
function toolUsedRecord(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const label = (key) => (typeof entry[key] === 'string' ? entry[key] : '');
  return {
    componentId: text(entry.componentId),
    itemUuid: text(entry.itemUuid),
    name: label('name'),
    img: label('img'),
  };
}

/** An uncertain effect's confirmed prefix: Items, credits, spends and grants each keep their shape. */
function historyReceipt(entry) {
  if (text(entry?.unit)) {
    return currencyCreditRecord(entry) ?? currencySpendRecord(entry) ?? itemReceipt(entry);
  }
  if (text(entry?.recipeId)) return knowledgeGrantRecord(entry) ?? itemReceipt(entry);
  return itemReceipt(entry);
}

/** A retained receipt list by shape: Item receipts, currency credits and knowledge grants. */
export function splitHistoryReceipts(receipts) {
  const split = { items: [], currencyCredits: [], knowledgeGrants: [] };
  for (const entry of list(receipts)) {
    const credit = currencyCreditRecord(entry);
    const grant = credit ? null : knowledgeGrantRecord(entry);
    if (credit) split.currencyCredits.push(credit);
    else if (grant) split.knowledgeGrants.push(grant);
    else split.items.push(entry);
  }
  return split;
}

/** Map one `_consumeIngredients` entry to the persisted run-record shape, capturing the item's
 * `name`/`img` at consume time — a consumed item is deleted immediately. */
export function mapConsumedIngredientRef({ item, quantity, receipt }) {
  if (receipt) return itemReceipt(receipt);
  return {
    actorUuid: item.parent?.uuid || null,
    itemUuid: item.uuid,
    quantity,
    name: item.name ?? null,
    img: item.img ?? null,
  };
}

export function historyEvidenceFields(source = {}, options = {}) {
  const evidence = {};
  if (
    ['check', 'ingredients', 'none'].includes(source.resolutionSnapshot?.kind) &&
    text(source.resolutionSnapshot.mode)
  ) {
    evidence.resolutionSnapshot = {
      kind: source.resolutionSnapshot.kind,
      mode: source.resolutionSnapshot.mode,
      ...checkResolutionEvidence(source, options),
    };
  }
  for (const [key, record] of [
    ['currencyCredits', currencyCreditRecord],
    ['knowledgeGrants', knowledgeGrantRecord],
    ['toolsUsed', toolUsedRecord],
  ]) {
    if (Array.isArray(source[key]))
      evidence[key] = source[key].map((entry) => record(entry)).filter(Boolean);
  }
  if (source.historySettlement) {
    evidence.historySettlement = Object.fromEntries(
      ['consumption', 'awards']
        .filter((key) => states.has(source.historySettlement[key]))
        .map((key) => [key, source.historySettlement[key]])
    );
  }
  return evidence;
}

const dispositions = new Set(['reconciled', 'abandoned']);
const NOTE_LIMIT = 500;

/** Whether a record's settlement holds `uncertain`, whatever its other field holds. */
export function holdsUncertainSettlement(record) {
  return Object.values(record?.historySettlement ?? {}).includes('uncertain');
}

/** Trimmed, at most 500 UTF-16 units, never ending inside a surrogate pair; `null` when blank. */
function reconciliationNote(value) {
  if (typeof value !== 'string') return null;
  let note = value.trim().slice(0, NOTE_LIMIT);
  if (/[\uD800-\uDBFF]$/.test(note)) note = note.slice(0, -1);
  return note.trimEnd() || null;
}

/**
 * A Native Reconciliation record, or `null` when malformed. A `staged` (crafting) record must name
 * the closed stage's `stepIndex`, since archiving nulls `currentStepIndex`; any other carries none.
 */
export function gmReconciliationRecord(value, { staged = false } = {}) {
  if (!dispositions.has(value?.disposition) || !text(value.userId)) return null;
  const { stepIndex } = value;
  if (staged && !(Number.isSafeInteger(stepIndex) && stepIndex >= 0)) return null;
  const note = reconciliationNote(value.note);
  return {
    disposition: value.disposition,
    userId: value.userId,
    userName: text(value.userName),
    ...(note && { note }),
    ...(staged && { stepIndex }),
  };
}

export function nativeHistoryRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return record;
  const value = structuredClone(record);
  if (Object.hasOwn(value, 'lifecycleVersion')) return value;
  delete value.historySettlement;
  delete value.resolutionSnapshot;
  delete value.gmReconciliation;
  Object.assign(value, historyEvidenceFields(record));
  const reconciliation = gmReconciliationRecord(record.gmReconciliation);
  if (reconciliation) value.gmReconciliation = reconciliation;
  for (const key of ['consumedComponents', 'consumedIngredients', 'createdResults']) {
    if (Array.isArray(record[key])) value[key] = record[key].map(itemReceipt);
  }
  return value;
}

/** The `code` a history write's error carries: a refusal proving nothing changed, or an uncertain one. */
export const HISTORY_EFFECT_CODES = Object.freeze({
  REFUSED: 'HISTORY_EFFECT_REFUSED',
  UNCERTAIN: 'HISTORY_EFFECT_UNCERTAIN',
});

/** An error for an effect whose outcome is uncertain, carrying its receipts for reconciliation. */
export function unconfirmedHistoryError(message, receipts = [], cause = null) {
  const error = new Error(message, { cause });
  error.code = HISTORY_EFFECT_CODES.UNCERTAIN;
  error.receipts = list(receipts).map(historyReceipt);
  return error;
}

/** A Definite Effect Refusal: a consumption Foundry provably did not apply, so nothing is uncertain. */
export function definiteEffectRefusal(message, cause = null) {
  const error = new Error(message, cause ? { cause } : undefined);
  error.code = HISTORY_EFFECT_CODES.REFUSED;
  return error;
}

/** Whether a failure proves nothing changed; the stack-path guard refuses before any write. */
export function isDefiniteEffectRefusal(error) {
  return (
    error?.code === HISTORY_EFFECT_CODES.REFUSED || error?.code === 'STACK_QUANTITY_PATH_REFUSED'
  );
}

/** Whether `doc` is the consumed embedded Item itself: its `id` under the same parent. Another
 *  document answering to the Item's UUID, such as the origin Item it was copied from, is not. */
function sameEmbeddedItem(doc, item) {
  if (!doc || doc.id !== item.id) return false;
  return (
    doc.parent === item.parent ||
    Boolean(item.parent?.uuid && doc.parent?.uuid === item.parent.uuid)
  );
}

/** The live Item by UUID, else from its parent's collection: `null` when the collection lacks it,
 *  `undefined` when neither answers, leaving the returned object's identity as the only evidence.
 *  A `null` from `fromUuidSync` is not absence, since an unresolvable address answers it too. */
function liveItem(item) {
  if (item?.uuid && typeof globalThis.fromUuidSync === 'function') {
    try {
      const resolved = globalThis.fromUuidSync(item.uuid, { strict: false });
      if (sameEmbeddedItem(resolved, item)) return resolved;
    } catch {
      // An unresolvable address falls through to the parent collection.
    }
  }
  const items = item?.parent?.items;
  return typeof items?.get === 'function' ? (items.get(item.id) ?? null) : undefined;
}

/** The written Item's post-write document: a returned other instance of it, else the live
 *  Item, else the planning instance when the write returned it; `undefined` means unknowable. */
function writtenItem(item, result, resolvable, deleted) {
  if (result !== item && result?.uuid === item.uuid && sameEmbeddedItem(result, item))
    return deleted ? null : result;
  if (resolvable) return liveItem(item);
  return result === item ? (deleted ? null : item) : undefined;
}

/**
 * Consume `quantity` from one Item and confirm it from the Item's persisted state, returning the
 * amount consumed. Throws a Definite Effect Refusal when nothing was written (the Item is gone or
 * unreadable before dispatch, or the write left it unchanged), otherwise an uncertain error.
 */
export async function confirmItemConsumption(item, quantity, path = itemStackQuantityPath()) {
  const name = item?.name ?? 'item';
  const live = liveItem(item);
  if (live === null)
    throw definiteEffectRefusal(
      `Could not consume "${name}": it is no longer on the actor. Nothing was changed.`
    );
  const planned = live ?? item;
  const before = sourceItemQuantity(planned, { path });
  if (before === null || receiptQuantity(quantity) === null)
    throw definiteEffectRefusal(
      `Could not consume "${name}": its quantity is unreadable. Nothing was changed.`
    );
  const deleted = quantity >= before;
  // A whole-document delete yields what the plan counted, and plans read capacity with
  // `readStackQuantity`, which refuses a stored-`0` stack.
  const whole = readStackQuantity(planned._source ?? planned, path);
  let result;
  let thrown = null;
  try {
    result = await (deleted
      ? item.delete()
      : updateStackQuantity(item, before - quantity, path, { throwOnRefusal: true }));
  } catch (error) {
    if (error?.code === 'STACK_QUANTITY_PATH_REFUSED') throw error;
    thrown = error;
  }
  const after = writtenItem(item, result, live !== undefined, deleted);
  const now = after ? sourceItemQuantity(after, { path, absentDefault: null }) : null;
  if (!thrown && result != null && after === null && deleted) return whole;
  if (!thrown && after && !deleted && now === before - quantity) return quantity;
  if ((thrown || result == null) && after && sourceItemQuantity(after, { path }) === before) {
    throw definiteEffectRefusal(
      `Could not consume "${name}": the write left the item unchanged (a module veto, ` +
        `permissions, or a stack-quantity path the item's schema discards). Nothing was changed.`,
      thrown
    );
  }
  if (!thrown && after && now !== null && now < before)
    throw unconfirmedHistoryError('Partial consumption decrement', [
      { ...mapConsumedIngredientRef({ item, quantity }), quantity: before - now },
    ]);
  throw unconfirmedHistoryError('Consumption decrement is uncertain', [], thrown);
}

/**
 * Consume an item plan, each Item confirmed from its persisted state by `consumeItem`. A Definite
 * Effect Refusal of the first Item stays definite; after an earlier decrement any failure is
 * uncertain and carries the confirmed receipts. `snapshot`, when given, keeps each Item's JSON.
 * @param {Array<{item: Item, quantity: number, ingredient: object}>} plan
 */
export async function consumeItemPlan(
  plan = [],
  { consumeItem = confirmItemConsumption, snapshot = null } = {}
) {
  const consumedItems = [];
  try {
    for (const { item, quantity, ingredient } of plan) {
      const captured = mapConsumedIngredientRef({ item, quantity });
      const kept = snapshot ? { snapshot: { value: snapshot(item) } } : {};
      const actual = await consumeItem(item, quantity);
      const consumed = { item, quantity: actual, ...(ingredient !== undefined && { ingredient }) };
      Object.defineProperties(consumed, {
        receipt: { value: Object.freeze({ ...captured, quantity: actual }) },
        ...kept,
      });
      consumedItems.push(consumed);
      if (actual !== quantity) throw unconfirmedHistoryError('Partial consumption');
    }
  } catch (error) {
    if (isDefiniteEffectRefusal(error) && consumedItems.length === 0) throw error;
    const failure = unconfirmedHistoryError(
      'Consumption requires reconciliation',
      [...consumedItems.map(mapConsumedIngredientRef), ...(error.receipts ?? [])],
      error
    );
    failure.historyField = 'consumption';
    throw failure;
  }
  return consumedItems;
}

/** A fizzle's settlement once its consumption threw: a Definite Effect Refusal consumed nothing,
 *  and any other failure leaves consumption uncertain with its confirmed prefix. */
export function failedFizzleSettlement(error, consumed) {
  const refused = isDefiniteEffectRefusal(error);
  const receipts = error?.historyField === 'consumption' ? error.receipts : consumed;
  return {
    consumedIngredients: refused ? [] : receipts,
    historySettlement: { consumption: refused ? 'complete' : 'uncertain', awards: 'complete' },
  };
}

export function requireDocumentAcknowledgment(expected, returned) {
  if (!expected || returned !== expected) {
    throw unconfirmedHistoryError('The matching document did not acknowledge its write');
  }
  return returned;
}

/** Prepared data may be recomputed; effect deltas read the persisted source. */
export function sourceItemQuantity(item, { path, absentDefault = 1 } = {}) {
  const source = item?._source ?? item;
  if (!hasStackQuantity(source, path)) return receiptQuantity(absentDefault);
  return receiptQuantity(readStoredStackQuantity(source, { path, absentDefault: null }));
}

/** Return the acknowledged Item while its invocation collector retains the immutable delta. */
export async function writeItemAward({
  actor,
  itemData,
  existing = null,
  quantity,
  path = itemStackQuantityPath(),
  absentDefault = 1,
  receiptCollector = null,
  receiptIdentity = {},
}) {
  if (receiptQuantity(quantity) === null) throw unconfirmedHistoryError('Invalid award quantity');
  if (quantity === 0) return null;
  if (existing) {
    const before = sourceItemQuantity(existing, { path, absentDefault });
    if (before === null) throw unconfirmedHistoryError('Unknown source stack quantity');
    // `throwOnRefusal` keeps the two `null`s apart: the path guard answers `null` WITHOUT
    // calling `update`, which acknowledgement cannot tell from a document that did not answer.
    requireDocumentAcknowledgment(
      existing,
      await updateStackQuantity(existing, before + quantity, path, { throwOnRefusal: true })
    );
    const after = observedQuantity(existing, path);
    if (after === null || after < before) throw unconfirmedHistoryError('Unknown awarded delta');
    receiptCollector?.record(existing, after - before, receiptIdentity);
    if (after - before !== quantity) throw unconfirmedHistoryError('Partial awarded delta');
    return existing;
  }
  if (typeof actor?.createEmbeddedDocuments !== 'function')
    throw unconfirmedHistoryError('Item creation unavailable');
  const requested = sourceItemQuantity(itemData, { path, absentDefault: quantity });
  if (requested === null) throw unconfirmedHistoryError('Invalid creation quantity');
  const created = await actor.createEmbeddedDocuments('Item', [itemData]);
  if (
    !Array.isArray(created) ||
    created.length !== 1 ||
    !created[0]?.uuid?.startsWith(`${actor.uuid}.Item.`) ||
    created[0].parent !== actor
  ) {
    throw unconfirmedHistoryError('Item creation was not acknowledged');
  }
  const item = created[0];
  const actual = sourceItemQuantity(item, { path });
  if (actual === null) throw unconfirmedHistoryError('Unknown created quantity');
  receiptCollector?.record(item, actual, receiptIdentity);
  if (actual !== requested) throw unconfirmedHistoryError('Partial created quantity');
  return item;
}

/** A written Item's stored quantity, `null` when the field is absent: never assumed. */
function observedQuantity(item, path) {
  return sourceItemQuantity(item, { path, absentDefault: null });
}

/**
 * Record a target's confirmed delta: each award at its own quantity when the delta is the whole
 * the awards asked for, else one receipt for the delta actually observed.
 */
function recordTargetDelta(collector, item, delta, target) {
  const [first] = target.awards;
  if (target.awards.length > 1 && delta === target.quantity) {
    for (const award of target.awards) collector?.record(item, award.quantity, award.identity);
  } else {
    collector?.record(item, delta, first.identity);
  }
}

/** Create every new item in one call, matching each result to its target by the assigned `_id`. */
async function createAwardTargets(actor, targets, requested, path, collector) {
  const created = await actor.createEmbeddedDocuments(
    'Item',
    targets.map((target) => target.itemData),
    { keepId: true }
  );
  const documents = Array.isArray(created) ? created : [];
  let failure = null;
  for (const [index, target] of targets.entries()) {
    const item = documents.find((doc) => doc?.id === target.itemData._id);
    if (!item?.uuid?.startsWith(`${actor.uuid}.Item.`) || item.parent !== actor) {
      failure ??= 'Item creation was not acknowledged';
      continue;
    }
    const actual = sourceItemQuantity(item, { path });
    if (actual === null) {
      failure ??= 'Unknown created quantity';
      continue;
    }
    recordTargetDelta(collector, item, actual, target);
    if (actual !== requested[index]) failure ??= 'Partial created quantity';
  }
  if (failure) throw unconfirmedHistoryError(failure);
}

/** Update every existing stack in one call and confirm each from the document's own state. */
async function updateAwardTargets(actor, updates, path, collector) {
  const returned = await actor.updateEmbeddedDocuments(
    'Item',
    updates.map((update) => update.patch)
  );
  const acknowledged = Array.isArray(returned) ? returned : [];
  let failure = null;
  for (const { target, before } of updates) {
    const { existing } = target;
    if (!acknowledged.includes(existing)) {
      failure ??= 'The matching document did not acknowledge its write';
      continue;
    }
    const after = observedQuantity(existing, path);
    if (after === null || after < before) {
      failure ??= 'Unknown awarded delta';
      continue;
    }
    recordTargetDelta(collector, existing, after - before, target);
    if (after - before !== target.quantity) failure ??= 'Partial awarded delta';
  }
  if (failure) throw unconfirmedHistoryError(failure);
}

/**
 * Write a gathering's resolved award targets, `{ existing, itemData, quantity, awards }`, in at most
 * one `createEmbeddedDocuments` and one `updateEmbeddedDocuments` call. Every payload, and so the
 * stack-quantity path check, is settled before the first write, so a refusal is definite and
 * records no receipt. `absentDefault` is what an existing stack without the field counts as.
 * New items carry assigned `_id`s and are created with `keepId`.
 */
export async function writeItemAwards({
  actor,
  targets,
  path = itemStackQuantityPath(),
  absentDefault,
  receiptCollector = null,
}) {
  const fresh = targets.filter((target) => !target.existing);
  const updates = targets
    .filter((target) => target.existing)
    .map((target) => {
      const before = sourceItemQuantity(target.existing, { path, absentDefault });
      if (before === null) throw unconfirmedHistoryError('Unknown source stack quantity');
      const patch = stackQuantityUpdate(target.existing, before + target.quantity, path);
      if (!patch) throw new StackQuantityPathRefusal(path);
      return { target, before, patch: { _id: target.existing.id, ...patch } };
    });
  const requested = fresh.map((target) =>
    sourceItemQuantity(target.itemData, { path, absentDefault: target.quantity })
  );
  if (requested.includes(null)) throw unconfirmedHistoryError('Invalid creation quantity');
  if (fresh.length > 0 && typeof actor?.createEmbeddedDocuments !== 'function')
    throw unconfirmedHistoryError('Item creation unavailable');
  if (updates.length > 0 && typeof actor?.updateEmbeddedDocuments !== 'function')
    throw unconfirmedHistoryError('Item update unavailable');
  if (fresh.length > 0) await createAwardTargets(actor, fresh, requested, path, receiptCollector);
  if (updates.length > 0) await updateAwardTargets(actor, updates, path, receiptCollector);
}

/** One invocation owns its receipts, including repeated awards onto one document. */
export function createItemReceiptCollector() {
  const receipts = [];
  return {
    record(item, quantity, identity = {}) {
      const receipt = itemReceipt({
        actorUuid: item.parent?.uuid,
        itemUuid: item.uuid,
        name: item.name,
        img: item.img,
        ...identity,
        quantity,
      });
      if (receipt.quantity === null || !receipt.itemUuid)
        throw unconfirmedHistoryError('Invalid Item receipt', receipts);
      receipts.push(Object.freeze(receipt));
      return receipt;
    },
    snapshot: () => receipts.map((receipt) => ({ ...receipt })),
    // A path-guard refusal reached no database at all, so with nothing recorded it is a DEFINITE
    // failure rather than the uncertain effect reconciliation exists for.
    failure: (error) =>
      error?.code === 'STACK_QUANTITY_PATH_REFUSED' && receipts.length === 0
        ? error
        : unconfirmedHistoryError('Item effects require reconciliation', receipts, error),
  };
}

/** The returned document array owns an immutable per-invocation snapshot, never its Items. */
export function attachAwardReceipts(items, receipts) {
  Object.defineProperty(items, 'historyReceipts', {
    value: Object.freeze(list(receipts).map((entry) => Object.freeze(itemReceipt(entry)))),
  });
  return items;
}

/** The same carrier for a rolled amount's evidence: the chat poster reads it off the
 *  awarded array rather than a call site relaying it. Holds a live `Roll` and is never persisted. */
export function attachRolledAwards(items, awards) {
  Object.defineProperty(items, 'rolledAwards', { value: Object.freeze(list(awards)) });
  return items;
}

export function awardReceipts(items) {
  if (!Array.isArray(items)) return [];
  if (items.length > 0 && !Array.isArray(items.historyReceipts))
    throw unconfirmedHistoryError('Award receipts are missing');
  return list(items.historyReceipts).map(itemReceipt);
}

/** The award choices `run` has settled, by choice id, on its steps or on the run itself. */
const settledChoiceIds = (run) =>
  (Array.isArray(run?.steps) ? run.steps : [run])
    .flatMap((step) => list(step?.pendingAwardChoices))
    .filter((choice) => choice?.settledAt != null)
    .map((choice) => choice.choiceId);

/** Native settlement is monotonic; a stale pending copy cannot erase settled evidence, and one that
 *  still owes a choice the saved run has settled cannot offer it again. */
export function preserveSettledHistory(current, next) {
  const byId = new Map(list(current).map((run) => [run.id, run]));
  return list(next).map((run) => {
    const saved = byId.get(run.id);
    if (!saved) return run;
    const protectedState = ['consumption', 'awards'].some(
      (key) =>
        ['complete', 'uncertain'].includes(saved.historySettlement?.[key]) &&
        !['complete', 'uncertain'].includes(run.historySettlement?.[key])
    );
    const settled = new Set(settledChoiceIds(run));
    const reopened = settledChoiceIds(saved).some((choiceId) => !settled.has(choiceId));
    return protectedState || reopened ? saved : run;
  });
}

/**
 * One flag update carries history plus child deletions; no active record is removed first.
 * `extraEntries`, update fields such as a session spend, ride that same `actor.update`, and any
 * entry forces the write even when the container is unchanged.
 */
export async function writeAcknowledgedRunContainer(actor, namespace, key, current, next, extra) {
  const extraEntries = extra && Object.keys(extra).length > 0 ? extra : null;
  if (!extraEntries && sameHistoryValue(current, next)) return;
  const payload = structuredClone(next);
  for (const id of Object.keys(current?.active ?? {})) {
    // A dotted id cannot be addressed by a deletion: the update re-splits it on every dot.
    if (!isSafeFlagKeySegment(id)) continue;
    // Marked after the clone, which would destroy a V14 operator; see `markForcedDeletion`.
    if (!Object.hasOwn(payload.active, id)) markForcedDeletion(payload.active, id);
  }
  const written = extraEntries
    ? await actor.update({ [`flags.${namespace}.${key}`]: payload, ...extraEntries })
    : await actor.setFlag(namespace, key, payload);
  requireDocumentAcknowledgment(actor, written);
}

function sameHistoryValue(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  if (Array.isArray(left) && left.length !== right.length) return false;
  const keys = Object.keys(left).filter((key) => left[key] !== undefined);
  return (
    keys.length === Object.keys(right).filter((key) => right[key] !== undefined).length &&
    keys.every((key) => Object.hasOwn(right, key) && sameHistoryValue(left[key], right[key]))
  );
}

/** Restores and persists the settlement and snapshot keys `_beginNativeStage` replaced once the
 *  stage's consumption is refused definitely, deleting those it lacked, so it stays retryable. */
export function nativeStageRestorer(stage, snapshotKeys, persist) {
  const saved = [...snapshotKeys, 'historySettlement'].map((key) => [
    key,
    Object.hasOwn(stage, key),
    structuredClone(stage[key]),
  ]);
  return async () => {
    if (stage.historySettlement?.consumption !== 'pending') return;
    for (const [key, had, value] of saved) {
      if (had) stage[key] = value;
      else delete stage[key];
    }
    await persist();
  };
}

/** Whether a record's settlement holds `pending` or `uncertain`: its native effects were invoked. */
export function hasInvokedNativeEffects(run) {
  return Object.values(run?.historySettlement ?? {}).some((state) =>
    ['pending', 'uncertain'].includes(state)
  );
}

export function assertNativeEffectsUninvoked(run) {
  if (hasInvokedNativeEffects(run)) {
    throw unconfirmedHistoryError('This run has invoked effects and cannot be replayed');
  }
}

/** A confirmed prefix belongs to its still-uncertain effect, never to an applied effect. */
export async function retainUncertainReceipt(
  location,
  effectId,
  receipts,
  { executionOperationId } = {}
) {
  const run = location?.run;
  if (!run || getRunLifecycleContract(run) !== 'current')
    throw unconfirmedHistoryError('A versioned run is required');
  location.assertMutation({ executionOperationId });
  const effect = run.executionJournal?.effects.find((entry) => entry.effectId === effectId);
  if (run.executionJournal?.operationId !== executionOperationId || effect?.phase !== 'applying')
    throw unconfirmedHistoryError('The uncertain effect is not owned by this operation');
  // A count stands for writes an opaque run may not name.
  effect.receipt = Number.isInteger(receipts?.count)
    ? { count: receipts.count, uncertain: true }
    : { confirmed: list(receipts).map(historyReceipt), uncertain: true };
  incrementRunRevision(run);
  return location.persist();
}

/** Links are assigned on the evaluated input, before route selection or row filtering. */
export function linkResultGroups(groups = []) {
  return list(groups).map((group, groupIndex) => ({
    ...group,
    results: list(group.results).map((row, index) => ({
      ...row,
      resultRowId:
        text(row.resultRowId) ?? `${group.id ?? groupIndex}:${row.id ?? 'result'}:${index}`,
    })),
  }));
}
