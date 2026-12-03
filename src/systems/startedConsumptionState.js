/**
 * The JSON snapshots a versioned stage keeps of the Items it spent and the Tools it used, and the
 * plain records they rehydrate to, so a later write can settle the stage without the documents.
 */
import { cloneJson } from '../utils/scalars.js';

import { craftingStepHistoryEvidence } from './craftingStepHistoryEvidence.js';
import { mapConsumedIngredientRef } from './runHistoryEvidence.js';

export function snapshotVersionedItem(item) {
  const data =
    cloneJson(item?.toObject?.()) ??
    cloneJson({
      _id: item?.id ?? null,
      name: item?.name ?? null,
      img: item?.img ?? null,
      type: item?.type ?? null,
      system: item?.system ?? {},
      flags: item?.flags ?? {},
    });
  return {
    actorUuid: item?.parent?.uuid ?? null,
    itemUuid: item?.uuid ?? item?.id ?? null,
    data,
  };
}

export function rehydrateVersionedItem(snapshot = {}) {
  const data = cloneJson(snapshot.data) ?? {};
  return {
    ...data,
    id: data._id ?? snapshot.itemId ?? snapshot.itemUuid ?? null,
    uuid: snapshot.itemUuid ?? data.uuid ?? data._id ?? null,
    name: data.name ?? snapshot.name ?? null,
    img: data.img ?? snapshot.img ?? null,
    parent: snapshot.actorUuid ? { uuid: snapshot.actorUuid } : null,
    toObject: () => cloneJson(data),
  };
}

export function rehydrateVersionedConsumedItem(snapshot) {
  return {
    item: rehydrateVersionedItem(snapshot),
    quantity: Number(snapshot?.quantity) || 0,
    ingredient: cloneJson(snapshot?.ingredient) ?? null,
  };
}

export function snapshotVersionedToolPair({ item, tool }) {
  return {
    item: snapshotVersionedItem(item),
    tool: cloneJson(tool?.toJSON?.() ?? tool) ?? null,
  };
}

export function rehydrateVersionedToolPair(snapshot) {
  return {
    item: rehydrateVersionedItem(snapshot?.item),
    tool: cloneJson(snapshot?.tool) ?? null,
  };
}

/** The resolve-time view of a stage's START consumption: what it spent and the essence context it
 * resolved to. `null` for a stage that has not started. */
export function startedConsumptionState(started) {
  if (!started || typeof started !== 'object') return null;
  return {
    consumedItems: (Array.isArray(started.consumedSnapshots) ? started.consumedSnapshots : []).map(
      rehydrateVersionedConsumedItem
    ),
    // The RESTORE-shaped copy of the same receipt, identical whichever preparation built it, so a
    // refund's plan survives the resume comparison.
    consumedSummary: cloneJson(started.consumedSummary) ?? [],
    resolvedEssences: cloneJson(started.resolvedEssences) ?? {},
    essenceEnabled: cloneJson(started.essenceEnabled) ?? {},
    essenceSpend: craftingStepHistoryEvidence(started).essenceSpend,
    currencySettlement: { settledSpends: cloneJson(started.currencySpends) ?? [] },
  };
}

/** The RESTORE-shaped `consumedSummary` of consumed items: each receipt and its component id. */
export function consumedSummaryRows(consumedItems) {
  return consumedItems.map((consumed) => ({
    ...mapConsumedIngredientRef(consumed),
    componentId:
      consumed.ingredient?.match?.componentId ??
      consumed.ingredient?.componentId ??
      consumed.ingredient?.systemItemId ??
      null,
  }));
}
