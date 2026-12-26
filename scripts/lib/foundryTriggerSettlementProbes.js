/**
 * GA91: a trigger's extra stamina charge as a terminal settlement writes it, on real Foundry. In
 * the GM's page, a world actor's pool stands at 1 and the terminal `refund` write asks for -3
 * under the key `poolWriteKeyFor` gives that effect, twice, as a live settlement and a recovery
 * replay would. The pool must clamp at 0, move once, and fire one `updateActor` and one
 * `fabricate.gathering.staminaAdjusted` with the signed change. The receipt is not read from a
 * journal: `refundReceipt` maps the change the real service answered, in Node.
 * `foundryPoolKeyProbes.js` runs it with the other Pool Write Key facts.
 */
import { refundReceipt } from '../../src/systems/gatheringFailureSettlement.js';
import { poolWriteKeyFor } from '../../src/systems/gatheringPoolWriteKey.js';

const ASKED = -3;
const STANDING = 1;

/** In page: the signed refund write applied twice on the keyed actor, with both hooks counted. */
export async function probeNegativeRefund({ seeded, standing, asked, key }) {
  const { Hooks, foundry, game } = globalThis;
  const rich = game.fabricate.getGatheringRichStateService();
  const actor = game.actors.get(seeded.actorIds.keyed);
  const systemId = seeded.systemId;
  await rich.staminaService.seedActorStaminaIfNeeded({ actor, systemId });
  await rich.setActorStamina(actor, { systemId, current: standing });
  const updates = [];
  const adjusted = [];
  const updateHook = Hooks.on('updateActor', (document, changed) => {
    const entry = changed?.flags?.fabricate?.gatheringState?.stamina?.[systemId];
    if (document.id === actor.id && entry) updates.push(foundry.utils.deepClone(entry));
  });
  const adjustedHook = Hooks.on('fabricate.gathering.staminaAdjusted', (payload) => {
    if (payload?.actor?.id === actor.id) adjusted.push(foundry.utils.deepClone(payload.stamina));
  });
  try {
    const seq =
      Number(actor.getFlag('fabricate', 'gatheringState')?.stamina?.[systemId]?.poolWriteSeq) || 0;
    const write = { systemId, delta: asked, key, seq };
    const first = await rich.staminaService.applyKeyedChange(actor, write);
    const second = await rich.staminaService.applyKeyedChange(actor, write);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const pool = foundry.utils.deepClone(
      actor.getFlag('fabricate', 'gatheringState').stamina[systemId]
    );
    return { updates, adjusted, changes: [first.change, second.change], pool };
  } finally {
    Hooks.off('updateActor', updateHook);
    Hooks.off('fabricate.gathering.staminaAdjusted', adjustedHook);
  }
}

/** The arguments {@link probeNegativeRefund} runs with in the page. */
export const negativeRefundArgs = (seeded) => ({
  seeded,
  standing: STANDING,
  asked: ASKED,
  key: poolWriteKeyFor('probe-op', 'refund', 'stamina'),
});

/** GA91's verdicts for {@link probeNegativeRefund}'s answer. */
export function negativeRefundAssertions(probe) {
  const moved = -STANDING;
  const receipts = (probe.changes ?? []).map((change) => refundReceipt(change));
  const [hook] = probe.adjusted ?? [];
  return [
    {
      id: 'ga91-negative-refund-clamps-at-zero-and-moves-once',
      passed:
        probe.pool?.current === 0 &&
        probe.updates?.length === 1 &&
        probe.changes?.every((change) => change === moved) === true,
      detail: {
        asked: ASKED,
        pool: probe.pool,
        updates: probe.updates?.length,
        error: probe.error,
      },
    },
    {
      id: 'ga91-service-change-and-hook-are-signed-and-map-to-an-extra-charge',
      passed:
        receipts.length === 2 &&
        receipts.every(
          (receipt) => receipt.refundedAmount === 0 && receipt.extraCharged === STANDING
        ) &&
        probe.adjusted?.length === 1 &&
        hook?.poolWriteChange === moved &&
        hook?.current === 0,
      detail: { receipts, adjusted: probe.adjusted },
    },
  ];
}
