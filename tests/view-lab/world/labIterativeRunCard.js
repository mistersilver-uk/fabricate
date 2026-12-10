/**
 * The `iterative-run-card` Journal state's run and its craft card: a two-step longsword one Hammer
 * success from its goal, whose two steps recorded overlapping consumption (an Iron bar and Charcoal
 * each) and a Tool each step used (the Hammer) beside one only the second did (the Tongs). The
 * press that ends the run posts the card the step end that ends a run posts, built from those
 * records by the run card's own receipt, through the engine's poster as the iterative port calls it.
 */
import { cardInputs, runCardReceipt } from '../../../src/systems/iterative/iterativeRunCard.js';
import { attachAwardReceipts } from '../../../src/systems/runHistoryEvidence.js';

import { ICON_BASE } from './labContent.js';

export const RUN_CARD_STATE = 'iterative-run-card';

const IRON_BAR = {
  itemUuid: 'Item.iw-iron-bar',
  name: 'Iron bar',
  img: `${ICON_BASE}/commodities/metal/ingot-worn-iron.webp`,
};
const CHARCOAL = {
  itemUuid: 'Item.iw-charcoal',
  name: 'Charcoal',
  img: `${ICON_BASE}/commodities/wood/kindling-stick-brown.webp`,
};
const HAMMER = {
  componentId: null,
  itemUuid: 'Item.iw-tool-hammer',
  name: 'Cross-pein Hammer',
  img: `${ICON_BASE}/tools/smithing/hammer-maul-steel-grey.webp`,
};
const TONGS = {
  componentId: null,
  itemUuid: 'Item.iw-tool-tongs',
  name: 'Bolt Tongs',
  img: `${ICON_BASE}/tools/smithing/tongs-steel-grey.webp`,
};

/** Each step's recorded `consumedIngredients` and `toolsUsed`, by step index. */
const STAGE_RECORDS = Object.freeze([
  {
    consumedIngredients: [
      { ...IRON_BAR, quantity: 1 },
      { ...CHARCOAL, quantity: 2 },
    ],
    toolsUsed: [HAMMER],
  },
  {
    consumedIngredients: [
      { ...IRON_BAR, quantity: 1 },
      { ...CHARCOAL, quantity: 1 },
    ],
    toolsUsed: [HAMMER, TONGS],
  },
]);

/** `run` with each step's recorded consumption and Tools, as its step starts and ends wrote them. */
export function withStageRecords(run) {
  for (const [index, records] of STAGE_RECORDS.entries()) {
    Object.assign(run.steps[index], structuredClone(records));
  }
  return run;
}

/** The step end's created Items, carrying the receipts the card reads its result rows from. */
function createdResults(step, actor) {
  const receipts = (step?.createdResults ?? []).map((row) => ({
    actorUuid: actor?.uuid ?? row.actorUuid,
    itemUuid: `Item.lab-made-${row.componentId}`,
    componentId: row.componentId,
    name: row.name,
    img: row.img,
    quantity: row.quantity,
  }));
  return attachAwardReceipts([], receipts);
}

/**
 * The reply `act` gives, after posting the run's card when `act` ended the run. The recipe is read
 * before `act`, which archives the run's terms once it ends.
 */
export async function endingWithRunCard({ run, actor, act }) {
  const recipe = structuredClone(run.termsSnapshot.recipe);
  const stepIndex = Number(run.currentStepIndex) || 0;
  const result = act();
  const receipt = runCardReceipt(run, stepIndex);
  if (!receipt.runCard) return result;
  const success = run.status === 'succeeded';
  await globalThis.game.fabricate.getCraftingEngine()._postCraftChatMessage({
    success,
    craftingActor: actor,
    recipe,
    ...cardInputs({}, { 'finalize-iterative-step': receipt }),
    createdResults: createdResults(run.steps[stepIndex], actor),
    failureReason: success ? null : 'iterativeFailure',
  });
  return result;
}
