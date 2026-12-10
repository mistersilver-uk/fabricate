/**
 * What an Iterative step end's craft card lists (`recipes-and-steps` § Iterative Step Lifecycle):
 * the step end that ends the run lists every stage's start inputs, summed by Item, and every Tool
 * any stage used, once; any other step end lists only its own stage's.
 */
import { arrayOrEmpty } from '../../utils/scalars.js';
import { toolChatEntries } from '../craftChatEntries.js';

const FINALIZE_EFFECT_ID = 'finalize-iterative-step';

/**
 * The key one used Tool counts once by: the component, else the Item, else the entry's display name.
 * `toolChatEntries` keys by the held Item's own name instead, so two Items named alike stay apart
 * there and join here, where the card shows one row per name.
 */
const toolKey = (entry) => entry.componentId || entry.itemUuid || entry.name || null;
const lookKey = (entry) => JSON.stringify([entry.name ?? '', entry.img ?? '']);
const cardQuantity = (quantity) => Number(quantity || 1);

function uniqueTools(entries) {
  const seen = new Set();
  return entries.filter((entry) => {
    const key = toolKey(entry);
    if (key && seen.has(key)) return false;
    if (key) seen.add(key);
    return true;
  });
}

/** A stage's `toolsUsed`: `{ componentId, itemUuid, name, img }` for each Tool it used, once. */
export function stageToolsUsed(toolPairs, system) {
  const entries = arrayOrEmpty(toolPairs).flatMap((pair) =>
    toolChatEntries([pair], system).map((entry) => ({
      componentId: pair.tool?.componentId || null,
      itemUuid: pair.item?.uuid || null,
      ...entry,
    }))
  );
  return uniqueTools(entries);
}

/**
 * Recorded consumption summed by Item, an entry joining the row of the same Item or, failing that,
 * of the same name and image, in order of first appearance.
 */
function summedConsumption(entries) {
  const rows = [];
  const byKey = new Map();
  for (const entry of entries) {
    const keys = [entry.itemUuid && `item:${entry.itemUuid}`, `look:${lookKey(entry)}`];
    let row = keys.map((key) => byKey.get(key)).find(Boolean);
    if (!row) {
      row = { name: entry.name ?? '', img: entry.img ?? '', quantity: 0 };
      rows.push(row);
    }
    row.quantity += cardQuantity(entry.quantity);
    for (const key of keys) if (key && !byKey.has(key)) byKey.set(key, row);
  }
  return rows;
}

/**
 * The `finalize-iterative-step` receipt's `runCard` once `run`, completed at `stepIndex`, has
 * ended: `{ consumed: [{ name, img, quantity }], tools: [toolsUsed entry] }` over its stages, so a
 * re-applied `post-chat` posts the same card.
 */
export function runCardReceipt(run, stepIndex) {
  if (!['succeeded', 'failed'].includes(run?.status)) return {};
  const stages = arrayOrEmpty(run.steps).slice(0, stepIndex + 1);
  const recorded = (field) => stages.flatMap((stage) => arrayOrEmpty(stage?.[field]));
  return {
    runCard: {
      consumed: summedConsumption(recorded('consumedIngredients')),
      tools: uniqueTools(recorded('toolsUsed')),
    },
  };
}

/**
 * The card's `consumedIngredients` and `tools`: the run's from the finalize receipt when it carries
 * them, else the stage's own. A run Tool is handed over as a pair `toolChatEntries` reads back to
 * its recorded name and image, keyed so no two distinct Tools collapse.
 */
export function cardInputs(state, receipts) {
  const runCard = receipts?.[FINALIZE_EFFECT_ID]?.runCard;
  if (!runCard) return { consumedIngredients: state.consumedItems, tools: state.toolPairs };
  // ratchet-exempt(world-scope): not-a-system, the run card's recorded tool entries
  const recordedTools = arrayOrEmpty(runCard.tools);
  return {
    consumedIngredients: arrayOrEmpty(runCard.consumed).map(({ name, img, quantity }) => ({
      item: { name, img },
      quantity,
    })),
    tools: recordedTools.map((entry, index) => ({
      tool: { name: entry.name, img: entry.img },
      item: { uuid: toolKey(entry) ?? `tool-${index}`, name: entry.name, img: entry.img },
    })),
  };
}
