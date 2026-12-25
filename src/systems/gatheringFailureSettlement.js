/**
 * What a failed gathering attempt still spends, read from the gathering check its run started
 * with: `failureStamina` (`full`, `half` or `none`) and `failureDepletesNode`. The terminal plan
 * returns stamina (`refund`, seam `refundGatheringStamina`) and a node unit taken at start
 * (`nodeRestore`, seam `restoreGatheringNode`), each by a keyed write (`gatheringPoolWriteKey.js`).
 * `failureResultPolicy` decides what a failure produces; these decide what it spends.
 */

import { cloneJson, iterableToArray } from '../utils/scalars.js';

import { versionedEffect } from './gatheringEffectRunner.js';
import { poolWriteKeyFor, poolWriteSeq } from './gatheringPoolWriteKey.js';
import { readState } from './gatheringRichStateInternals.js';

export const FAILURE_STAMINA_CHOICES = Object.freeze(['full', 'half', 'none']);

/** The stored policy fields that are valid; an absent or invalid one stays absent. */
export function failureCostFields(check) {
  const fields = {};
  if (FAILURE_STAMINA_CHOICES.includes(check?.failureStamina)) {
    fields.failureStamina = check.failureStamina;
  }
  if (typeof check?.failureDepletesNode === 'boolean') {
    fields.failureDepletesNode = check.failureDepletesNode;
  }
  return fields;
}

export function failureStaminaPolicy(check) {
  return failureCostFields(check).failureStamina ?? 'full';
}

/** Only an explicit `false` keeps the node on failure. */
export function failureDepletesNode(check) {
  return failureCostFields(check).failureDepletesNode !== false;
}

/** Decision 4: every final `failed` status, whether a roll, an event or a breaking tool ended it. */
export function failurePolicyApplies({ outcome } = {}) {
  return outcome?.status === 'failed';
}

/** Stamina a failed attempt gets back from `charged` under `policy`; `half` keeps the larger half. */
export function failureStaminaRefund(charged, policy) {
  const amount = Math.max(0, Math.round(Number(charged) || 0));
  if (policy === 'none') return amount;
  if (policy === 'half') return amount - Math.ceil(amount / 2);
  return 0;
}

/** The stamina an attempt finally cost: `charged` less `refundedAmount`, else the older `spent`. */
export function netStaminaSpent(stamina) {
  if (!stamina || typeof stamina !== 'object') return null;
  if (stamina.charged === undefined) return stamina.spent ?? null;
  return (Number(stamina.charged) || 0) - (Number(stamina.refundedAmount) || 0);
}

/** A versioned run's applied start economy, `{ planned, receipt }`, or `null`. */
function startEconomy(run) {
  const effect = iterableToArray(run?.executionJournal?.effects).find(
    (entry) => entry?.kind === 'commitGatheringEconomy' && entry.phase === 'applied'
  );
  return effect ? { planned: effect.planned ?? {}, receipt: effect.receipt ?? {} } : null;
}

/**
 * The terminal plan under the failure policy: `{ planned, journal, settlement }`. A failed
 * attempt whose node switch is off takes no node now, and gets back what its start took.
 */
export function planFailureSettlement(richState, planned, context) {
  const none = { planned, journal: planned, settlement: { refund: null, nodeRestore: null } };
  if (!planned || !failurePolicyApplies(context)) return none;
  const check = context.activeRun?.economyEvidence?.runtimeSnapshot?.check ?? null;
  const keepsNode = !failureDepletesNode(check);
  const next = keepsNode && planned.node ? { ...planned, node: null } : planned;
  const start = startEconomy(context.activeRun);
  return {
    planned: next,
    journal: next,
    settlement: {
      refund: planRefund(richState, context.actor, start, failureStaminaPolicy(check)),
      nodeRestore: keepsNode ? planNodeRestore(richState, start) : null,
    },
  };
}

function planRefund(richState, actor, start, policy) {
  const systemId = start?.planned?.stamina?.systemId;
  const amount = failureStaminaRefund(start?.receipt?.stamina?.charged, policy);
  if (!systemId || amount <= 0) return null;
  return { systemId, amount, seq: poolWriteSeq(readState(actor).stamina?.[systemId]) };
}

function planNodeRestore(richState, start) {
  const node = start?.planned?.node;
  const units = Number(start?.receipt?.node?.consumed) || 0;
  if (!node || units <= 0) return null;
  const nodes = richState.nodeService;
  const pool =
    node.scope === 'interactable'
      ? nodes._interactableNode(node.interactableRef)
      : nodes._effectiveEnvironmentNode(
          nodes.environmentStore?.get?.(node.environmentId),
          node.taskId
        );
  return { ...cloneJson(node), units, seq: poolWriteSeq(pool) };
}

/** The `refund` and `nodeRestore` effects of a terminal plan, in that order. */
export function failureSettlementEffects(richState, context) {
  const { actor, state, versionedContext } = context;
  const { refund, nodeRestore } = state.economy?.settlement ?? {};
  const keyFor = (effectId, pool) => poolWriteKeyFor(versionedContext.operationId, effectId, pool);
  const effects = [];
  if (refund) {
    effects.push(
      versionedEffect('refund', 'refundGatheringStamina', refund, async () => {
        const { change } = await richState.staminaService.applyKeyedChange(actor, {
          systemId: refund.systemId,
          delta: refund.amount,
          key: keyFor('refund', 'stamina'),
          seq: refund.seq,
        });
        const stamina = { ...state.richEvidence?.stamina, refundedAmount: change };
        state.richEvidence = { ...state.richEvidence, stamina };
        return { refundedAmount: change };
      })
    );
  }
  if (nodeRestore) {
    effects.push(
      versionedEffect('nodeRestore', 'restoreGatheringNode', nodeRestore, async () => {
        const { node, change } = await richState.nodeService.applyKeyedNodeChange({
          ...nodeRestore,
          delta: nodeRestore.units,
          key: keyFor('nodeRestore', 'node'),
        });
        return { restored: change, remaining: node.current };
      })
    );
  }
  return effects;
}

const PUBLIC_PLANS = Object.freeze({
  commitGatheringEconomy: (planned) => ({ phase: planned?.phase ?? null }),
  refundGatheringStamina: (planned) => ({ amount: Number(planned?.amount) || 0 }),
  restoreGatheringNode: (planned) => ({ units: Number(planned?.units) || 0 }),
});

/** A journal as a player receives it: each pool plan without its pool or write sequence. */
export function publicPoolPlans(journal) {
  if (!journal || typeof journal !== 'object' || !Array.isArray(journal.effects)) return journal;
  const effects = journal.effects.map((effect) => {
    const reduce = PUBLIC_PLANS[effect?.kind];
    return reduce && effect.planned ? { ...effect, planned: reduce(effect.planned) } : effect;
  });
  return { ...journal, effects };
}
