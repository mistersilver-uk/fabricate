/**
 * A craft's Tool usage and breakage, as the `usedTools` run-record item refs. Under `checkDriven`
 * an immune Tool leaves the forced set as `skippedImmune`, a virtual Tool is recorded as skipped
 * and a forced break carries `authority`, `reason` and `triggerId`; under `toolSpecific` each Tool's
 * own mode decides. An item is used or broken only on a durable-identity match, re-checked here
 * before any `delete()`, and never again once an earlier Tool's breakage removed it.
 */
import { Tool } from '../models/Tool.js';
import {
  applyToolUsageAndBreakage,
  breakageRemovedItem,
  toolItemKey,
} from '../toolBreakageRuntime.js';

const itemRef = (breakItem) => ({
  actorUuid: breakItem?.parent?.uuid || null,
  itemUuid: breakItem?.uuid || null,
  quantity: 1,
});

/** The record of a Tool that took no wear: `virtual` with no item, else `spared`. */
function skippedRecord(tool, item, authority) {
  return {
    actorUuid: item ? (item.parent?.uuid ?? null) : null,
    itemUuid: item ? (item.uuid ?? null) : null,
    quantity: 1,
    componentId: tool.componentId ?? null,
    toolId: tool.id ?? null,
    broken: false,
    authority,
    ...(item ? { spared: true } : { virtual: true }),
  };
}

/** The `{ planned, extra }` breakage decision for one Tool under the authority. */
function breakageDecision(tool, { authority, forceBreak, reason, triggerId, checkId }) {
  const isImmune = tool.checkBreakable === false || tool.breakage?.mode === 'immune';
  if (authority !== 'checkDriven') {
    const forced = !isImmune && forceBreak;
    return { planned: forced ? { mode: 'forced', broken: true, evidence: {} } : undefined };
  }
  if (isImmune) {
    const planned = { mode: 'immune', broken: false, evidence: { authority } };
    return { planned, extra: { authority, skippedImmune: true } };
  }
  const planned = { mode: 'forced', broken: Boolean(forceBreak), evidence: { authority } };
  const extra = forceBreak ? { authority, reason, triggerId, checkId } : { authority };
  return { planned, extra };
}

/**
 * Apply usage and breakage to `toolItems` (`{ tool, item, virtual, breakable }`), in order.
 * `identityMatcher(matchRecipe, tool, item)` re-checks durable identity; without it the
 * selection's `breakable` decides. An item an earlier Tool destroyed or replaced is `spared`.
 */
export async function applyCraftToolBreakage(
  toolItems = [],
  {
    forceBreak = false,
    authority = 'toolSpecific',
    reason = null,
    triggerId = null,
    checkId = null,
    identityMatcher = null,
    matchRecipe = null,
    createReplacement,
  } = {}
) {
  const checkDriven = authority === 'checkDriven';
  const removed = new Set();
  const evidence = [];
  for (const { tool: toolData, item, virtual, breakable: selectedBreakable } of toolItems) {
    const tool = toolData instanceof Tool ? toolData : Tool.fromJSON(toolData);
    const owned = !virtual && item ? item : null;
    const breakable =
      owned &&
      (typeof identityMatcher === 'function'
        ? identityMatcher(matchRecipe, toolData, owned) === true
        : selectedBreakable !== false);
    if (owned && removed.has(toolItemKey(owned))) {
      evidence.push(skippedRecord(tool, owned, authority));
      continue;
    }
    if (!breakable) {
      if (checkDriven) evidence.push(skippedRecord(tool, owned, authority));
      continue;
    }
    const decision = breakageDecision(tool, { authority, forceBreak, reason, triggerId, checkId });
    const entry = await applyToolUsageAndBreakage({
      tool,
      actor: owned.parent ?? null,
      item: owned,
      planned: decision.planned,
      authority,
      buildItemRef: (_actor, breakItem) => itemRef(breakItem),
      createReplacement,
    });
    if (breakageRemovedItem(entry)) removed.add(toolItemKey(owned));
    evidence.push({
      actorUuid: entry.itemRef?.actorUuid ?? null,
      itemUuid: entry.itemRef?.itemUuid ?? null,
      quantity: entry.itemRef?.quantity ?? 1,
      componentId: entry.componentId ?? null,
      toolId: entry.toolId ?? null,
      broken: entry.broken === true,
      ...decision.extra,
    });
  }
  return evidence;
}
