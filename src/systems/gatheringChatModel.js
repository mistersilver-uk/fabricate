/**
 * The gathering result card's model, read from the run the engine holds in memory once the attempt
 * has settled: what it brought back, the events that fired and the tools that broke, and the
 * stamina and nodes it left. Where the place lets the player know, it adds the run's own facts,
 * through `gatheringRunFacts`, the reader the Journal uses: why a failed run failed, its Routed
 * outcome, how many award steps it awarded and what its start used up. Those facts are left out
 * whole when the place is hidden from the player, the task's identity is hidden, or the run started
 * blind, whose check was secret.
 */
import { DEFAULT_GATHERING_EVENT_IMG } from '../gatheringImageDefaults.js';
import { gatheringRunFacts } from '../ui/presenters/gatheringRunFacts.js';

import { iterableToArray, stringOrEmpty, stringOrNull } from './gatheringEngineInternals.js';
import { netStaminaSpent } from './gatheringFailureSettlement.js';
import { gatheringRunCredits } from './gatheringRunCredits.js';
import { receiptQuantity } from './runHistoryEvidence.js';

const BLIND_TASK_LABEL_KEY = 'FABRICATE.Gathering.BlindTaskLabel';
const UNKNOWN_TOOL_LABEL_KEY = 'FABRICATE.App.Gathering.Detail.UnknownTool';
const ITEM_FALLBACK_IMG = 'icons/svg/item-bag.svg';

/** Best-effort synchronous item lookup by UUID, only to recover a display name or image for an
 * unmatched result or tool; null outside Foundry or on error. */
function resolveItemDoc(uuid) {
  if (!uuid || typeof globalThis.fromUuidSync !== 'function') return null;
  try {
    return globalThis.fromUuidSync(uuid) ?? null;
  } catch {
    return null;
  }
}

/** An item record as a card entry: its component's name and art, else its item's, else its own. */
function cardItem(entry, componentId, componentsById) {
  const itemUuid = stringOrNull(entry?.itemUuid);
  const component = componentId ? componentsById.get(componentId) : null;
  const resolvedDoc = component ? null : resolveItemDoc(itemUuid);
  return {
    name:
      stringOrEmpty(component?.name) ||
      stringOrEmpty(resolvedDoc?.name) ||
      stringOrEmpty(entry?.name) ||
      itemUuid ||
      '',
    img:
      stringOrNull(component?.img) ||
      stringOrNull(resolvedDoc?.img) ||
      stringOrNull(entry?.img) ||
      ITEM_FALLBACK_IMG,
    quantity: receiptQuantity(entry?.quantity),
  };
}

/** The gathered items, each named by its award's own component first: a component-sourced award
 * has no uuid before it exists. */
function gatheredItems(createdResults, checkResult, componentsById) {
  const itemsByUuid = new Map();
  for (const item of iterableToArray(checkResult?.items)) {
    const uuid = stringOrNull(item?.itemUuid);
    if (uuid) itemsByUuid.set(uuid, item);
  }
  return iterableToArray(createdResults).map((entry) => {
    const componentId =
      stringOrNull(entry?.componentId) ||
      stringOrNull(itemsByUuid.get(stringOrNull(entry?.itemUuid))?.componentId);
    return cardItem(entry, componentId, componentsById);
  });
}

/** The tools that broke, named by component, else by item, else as an unknown tool. */
function brokenTools(usedTools, componentsById, localize) {
  return iterableToArray(usedTools)
    .filter((entry) => entry?.broken === true)
    .map((entry) => {
      const component = componentsById.get(stringOrNull(entry?.componentId));
      const resolvedDoc = component ? null : resolveItemDoc(stringOrNull(entry?.itemRef?.itemUuid));
      return {
        name:
          stringOrEmpty(component?.name) ||
          stringOrEmpty(resolvedDoc?.name) ||
          localize(UNKNOWN_TOOL_LABEL_KEY),
        img: stringOrNull(component?.img) || stringOrNull(resolvedDoc?.img) || ITEM_FALLBACK_IMG,
      };
    });
}

/** Whether the card must keep the run's facts from the player: a hidden place, a hidden task, a
 * run that started blind, or a check result recorded blind. */
export function keepsChatFacts({ opaqueBlind, identityHidden, startedBlind, checkResult }) {
  return (
    opaqueBlind === true ||
    identityHidden === true ||
    startedBlind === true ||
    checkResult?.blind === true
  );
}

/**
 * The run facts the card adds, or null where they are kept from the player: the failure cause's
 * code and data, the Routed outcome's name, the award steps awarded (Reached and Partial) of all
 * the steps, and what the start used up. Forced event marks never reach it.
 */
function chatFacts(attempt, componentsById) {
  if (keepsChatFacts(attempt)) return null;
  const { run, checkResult, usedTools } = attempt;
  const mapItem = (entry) => cardItem(entry, stringOrNull(entry?.componentId), componentsById);
  const facts = gatheringRunFacts(
    { ...run, checkResult: checkResult ?? run?.checkResult, usedTools },
    { mapItem }
  );
  const awarded = facts.steps.filter(
    (step) => step.state === 'reached' || step.state === 'partial'
  );
  return {
    cause: facts.cause,
    outcome: facts.outcome,
    steps: facts.steps.length > 0 ? { awarded: awarded.length, total: facts.steps.length } : null,
    usedUp: facts.usedUp,
  };
}

/**
 * The plain model `buildGatheringChatContent` renders.
 *
 * @param {object} attempt - The settled attempt, as `_postGatheringChatMessage` receives it.
 * @param {object} deps
 * @param {Map<string, object>} deps.componentsById - The system's components by id.
 * @param {(key: string) => string} deps.localize - Key-only localization.
 */
export function gatheringChatModel(attempt, { componentsById, localize }) {
  const { actor, task, status, run, checkResult, complications = [] } = attempt;
  const identityHidden = attempt.identityHidden === true;
  const node = run?.economyEvidence?.node;
  return {
    status,
    actorName: stringOrEmpty(actor?.name),
    taskName: identityHidden ? localize(BLIND_TASK_LABEL_KEY) : stringOrEmpty(task?.name),
    components: gatheredItems(attempt.createdResults, checkResult, componentsById),
    currency: gatheringRunCredits(run),
    withheld: attempt.opaqueBlind === true,
    events: iterableToArray(checkResult?.events).map((event) => ({
      name: stringOrEmpty(event?.name),
      img: stringOrNull(event?.img) || DEFAULT_GATHERING_EVENT_IMG,
    })),
    brokenTools: brokenTools(attempt.usedTools, componentsById, localize),
    // `position`, the firing's place in the stage list, tells two firings of one apart.
    complications: iterableToArray(complications).map((entry) => ({
      name: stringOrEmpty(entry?.name),
      description: stringOrEmpty(entry?.description),
      severity: stringOrEmpty(entry?.severity),
      componentName: stringOrEmpty(componentsById.get(stringOrNull(entry?.componentId))?.name),
      position: entry?.position ?? null,
    })),
    staminaSpent: netStaminaSpent(run?.economyEvidence?.stamina),
    // A chat message is permanent, so a node count this client only guessed (a depletion relayed
    // to the GM) is omitted. The in-memory run holds unredacted evidence, so a hidden-identity
    // blind card must not publish the drawn task's node count either.
    nodesRemaining:
      identityHidden || node?.authoritative === false ? null : (node?.remaining ?? null),
    facts: chatFacts(attempt, componentsById),
  };
}
