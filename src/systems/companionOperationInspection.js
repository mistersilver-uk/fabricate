/**
 * The stored-intent inspection, `inspect({ record, effectId, subwriteId })`: it judges one subwrite
 * from its stored target, intent and marker on this browser's copy of the target, never from a
 * fresh plan, and writes nothing. It answers `{ status, receipt }`: `landed` with the kind's receipt,
 * `marked` when only this subwrite's marker is on the target, `unproven` for neither, `unavailable`
 * when the check throws or the target does not resolve, and `none` for a kind with no check.
 */
import { sourceCarriesCompanionEffectMarker } from '../config/flags.js';

import { probeComponentAward } from './companionComponentAward.js';
import { normalizeGrantedBy } from './companionContract.js';
import { actorItems, sourceCarries } from './companionEffectSupport.js';
import { probeRecipeKnowledgeGrant } from './companionKnowledgeGrant.js';
import { itemStackQuantityPath } from './itemStackQuantity.js';

const ACTOR_UUID = /^Actor\.([A-Za-z0-9]{16})$/u;
const AWARD_SUBWRITE = /^r(\d+)\.a(\d+)$/u;

const answer = (status, receipt = null) => ({ status, receipt });
const markedOr = (marked) => answer(marked ? 'marked' : 'unproven');

/** `seams.resolveActor(actorId)` is the effect kinds' own world-actor seam. */
export function createCompanionOperationInspection({ resolveActor } = {}) {
  return async function inspect(where) {
    try {
      return await inspectSubwrite(resolveActor, where);
    } catch {
      return answer('unavailable');
    }
  };
}

async function inspectSubwrite(resolveActor, { record, effectId, subwriteId }) {
  const index = record.plan.effects.findIndex((effect) => effect.effectId === effectId);
  const effect = record.plan.effects[index];
  const subwrites = record.effectStates[index]?.evidence?.subwrites ?? [];
  const subwrite = subwrites.find((entry) => entry.subwriteId === subwriteId);
  if (!effect || !subwrite?.intent) return answer('unavailable');
  const inspector = Object.hasOwn(INSPECTORS, effect.kind) ? INSPECTORS[effect.kind] : null;
  const credit = effect.kind === 'currencyCredit';
  if (!inspector || (credit && subwrite.intent.strategy !== 'actorProperty')) return answer('none');
  const actor = storedActor(resolveActor, subwrite.target.actorUuid);
  if (!actor) return answer('unavailable');
  const marker = { operationId: record.operationId, effectId, subwriteId };
  return inspector({ actor, effect, subwrite, marker });
}

/** The world actor whose uuid is exactly the stored one; any other uuid form is not looked up. */
function storedActor(resolveActor, actorUuid) {
  const id = typeof actorUuid === 'string' ? ACTOR_UUID.exec(actorUuid)?.[1] : null;
  if (!id || typeof resolveActor !== 'function') return null;
  const actor = resolveActor(id);
  return actor && actor.isToken !== true && actor.uuid === actorUuid ? actor : null;
}

/** The quantity of the payload entry the subwrite id names. */
function awardQuantity(payload, subwriteId) {
  const [, recipient, position] = AWARD_SUBWRITE.exec(subwriteId) ?? [];
  if (recipient === undefined) return null;
  return payload?.recipients?.[Number(recipient)]?.awards?.[Number(position)]?.quantity ?? null;
}

function inspectAward({ actor, effect, subwrite, marker }) {
  const documents = actorItems(actor);
  const quantity = awardQuantity(effect.payload, subwrite.subwriteId);
  if (!Number.isSafeInteger(quantity)) return answer('unavailable');
  const quantityPath = itemStackQuantityPath();
  const probed = probeComponentAward({
    intent: subwrite.intent,
    marker,
    quantity,
    documents,
    quantityPath,
  });
  if (probed.status === 'applied') return answer('landed', probed.receipt);
  return markedOr(
    documents.some((document) => sourceCarriesCompanionEffectMarker(document, marker))
  );
}

function inspectCredit({ actor, subwrite: { intent }, marker }) {
  if (sourceCarries(actor, marker, intent.postValues)) {
    const { amount, creditedBase } = intent;
    return answer('landed', { credited: amount, creditedBase, observedDelta: null });
  }
  return markedOr(sourceCarriesCompanionEffectMarker(actor, marker));
}

function inspectGrant({ actor, effect, subwrite }) {
  const label = normalizeGrantedBy(effect.payload?.grantedBy);
  if (!label.ok) return answer('unavailable');
  const { recipeId } = subwrite.target;
  const probed = probeRecipeKnowledgeGrant(actor, { recipeId, grantedBy: label.value });
  return probed.status === 'applied' ? answer('landed', probed.receipt) : answer('unproven');
}

const INSPECTORS = Object.freeze({
  componentAward: inspectAward,
  currencyCredit: inspectCredit,
  recipeKnowledgeGrant: inspectGrant,
});
