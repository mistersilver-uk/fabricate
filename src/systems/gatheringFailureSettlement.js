/**
 * What a gathering attempt finally spends: the failure policy its run started with
 * (`failureStamina`, `failureDepletesNode`) and its fired trigger effects (`triggerEffects`).
 * The terminal plan settles stamina once (`refund`, seam `refundGatheringStamina`, signed) and
 * returns a node unit taken at start (`nodeRestore`, seam `restoreGatheringNode`), each by a keyed
 * write (`gatheringPoolWriteKey.js`). `failureResultPolicy` decides what a failure produces.
 */

import { cloneJson, iterableToArray } from '../utils/scalars.js';

import { versionedEffect } from './gatheringEffectRunner.js';
import { failureDepletesNode, failureStaminaPolicy } from './gatheringFailureCosts.js';
import { poolWriteKeyFor, poolWriteSeq } from './gatheringPoolWriteKey.js';
import { readState } from './gatheringRichStateInternals.js';

export {
  FAILURE_STAMINA_CHOICES,
  failureCostFields,
  failureDepletesNode,
  failureStaminaPolicy,
} from './gatheringFailureCosts.js';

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

/**
 * What the end of an attempt returns of the `charged` start cost, signed: all of it for a fired
 * refund, else the failure policy's share, less every fired change, never more than `charged`.
 */
export function settledStaminaRefund({ charged, failed, check, effects = {} }) {
  const base = effects.refundAll
    ? charged
    : failureStaminaRefund(failed ? charged : 0, failureStaminaPolicy(check));
  return Math.min(charged, base - (Number(effects.staminaChange) || 0));
}

/** The stamina an attempt finally cost: `charged` less `refundedAmount` plus `extraCharged`. */
export function netStaminaSpent(stamina) {
  if (!stamina || typeof stamina !== 'object') return null;
  if (stamina.charged === undefined) return stamina.spent ?? null;
  const returned = Number(stamina.refundedAmount) || 0;
  return (Number(stamina.charged) || 0) - returned + (Number(stamina.extraCharged) || 0);
}

/**
 * The receipt of a terminal stamina write that moved the pool by the signed `change`; a receipt
 * that charged nothing extra keeps the shape it always had, without `extraCharged`.
 */
export function refundReceipt(change) {
  const moved = Number(change) || 0;
  return { refundedAmount: Math.max(moved, 0), ...(moved < 0 && { extraCharged: -moved }) };
}

/** A versioned run's applied start economy, `{ planned, receipt }`, or `null`. */
function startEconomy(run) {
  const effect = iterableToArray(run?.executionJournal?.effects).find(
    (entry) => entry?.kind === 'commitGatheringEconomy' && entry.phase === 'applied'
  );
  return effect ? { planned: effect.planned ?? {}, receipt: effect.receipt ?? {} } : null;
}

/**
 * The terminal plan: `{ planned, journal, settlement }`. A failed attempt whose node switch is
 * off takes no node now and gets back what its start took, unless a fired trigger uses a node:
 * then the attempt keeps the unit its start took, or takes one now if its start took none, never
 * a second, planned by `context.planNodeTake`. Stamina settles once, by the signed `refund`.
 */
export function planTerminalSettlement(richState, planned, context) {
  const none = { planned, journal: planned, settlement: { refund: null, nodeRestore: null } };
  if (!planned) return none;
  const effects = context.triggerEffects ?? {};
  const failed = failurePolicyApplies(context);
  const check = context.activeRun?.economyEvidence?.runtimeSnapshot?.check ?? null;
  const systemId = context.system?.id || context.environment?.craftingSystemId;
  const start = startEconomy(context.activeRun);
  const usesNode = effects.depletesNode === true && richState.nodesEnabled(systemId);
  const keepsNode = failed && !usesNode && !failureDepletesNode(check);
  let next = keepsNode && planned.node ? { ...planned, node: null } : planned;
  if (usesNode && !next.node && !(Number(start?.receipt?.node?.consumed) > 0)) {
    next = { ...next, node: context.planNodeTake(richState, { ...context, systemId }) };
  }
  const refund = settledStaminaRefund({ charged: chargedAtStart(start), failed, check, effects });
  return {
    planned: next,
    journal: next,
    settlement: {
      refund: planRefund(context.actor, start, refund),
      nodeRestore: keepsNode ? planNodeRestore(richState, start) : null,
    },
  };
}

const chargedAtStart = (start) =>
  Math.max(0, Math.round(Number(start?.receipt?.stamina?.charged) || 0));

/** One signed stamina write of `amount`; null when it moves 0. */
function planRefund(actor, start, amount) {
  const systemId = start?.planned?.stamina?.systemId;
  if (!systemId || amount === 0) return null;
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
export function terminalSettlementEffects(richState, context) {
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
        const receipt = refundReceipt(change);
        const stamina = { ...state.richEvidence?.stamina, ...receipt };
        state.richEvidence = { ...state.richEvidence, stamina };
        return receipt;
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
