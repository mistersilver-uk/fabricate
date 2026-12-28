/**
 * What a finished gathering run's own record says happened, read once for every surface: the
 * Journal projects it as `gatheringFacts`, and the chat card and the in-app summary read the same
 * projection. Pure and host-free; the caller maps items to names and art.
 *
 * - Spent: net stamina from the economy receipts (charged, less refunded, plus extra), and a node
 *   only when one stayed spent. The node a start took is the terminal receipt's `startNode`, or
 *   the closing plan's for a run Fabricate closed; a run recorded before it shows no node.
 * - Used up, tools and the events that fired, each from one place, so nothing counts twice.
 * - Steps: only the run's own award report (`resolutionMeta`): its `steps` in the order spent, else
 *   the ids an older report names, in its own order. A failed check has no report and no steps.
 *   Each reads Reached, Partial, Skipped or Not reached; its name is read live by component.
 * - Cause: a code naming why a failed run failed, never text and never the trigger.
 * - Check: a Routed record's executed check, for its Needed and Margin rows; its outcome's name.
 *
 * The caller decides whether the viewer may see any of it; a player's events lose their forced
 * marks here.
 */
import { plainObjectOrNull, stringOrNull } from '../../systems/gatheringEngineInternals.js';
import { withVisibleForcedMarks } from '../../systems/gatheringEventVisibility.js';
import { netStaminaSpent } from '../../systems/gatheringFailureSettlement.js';
import { eventPolicyFails } from '../../systems/gatheringRules.js';
import { isTerminalRunStatus } from '../../systems/runLifecycleState.js';

import { executedCheckDisplay } from './checkDisplay.js';
import { recordedGatheringMode } from './gatheringRunYield.js';

const list = (value) => (Array.isArray(value) ? value : []);
const count = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

/** The applied effects of a run's journal by kind: its first receipt and plan of each. */
function appliedEffects(run) {
  const byKind = new Map();
  for (const effect of list(run?.executionJournal?.effects)) {
    if (effect?.phase !== 'applied' || byKind.has(effect.kind)) continue;
    byKind.set(effect.kind, { planned: effect.planned ?? null, receipt: effect.receipt ?? null });
  }
  return byKind;
}

/** Whether `run` was closed by Fabricate for a missing reference, which nobody cancelled. */
export function closedByFabricate(intent) {
  return intent?.status === 'cleared' || intent?.reason === 'missingReference';
}

/**
 * `{ stamina, node }`: the net stamina, null where no stamina was recorded, and the nodes that
 * stayed spent, null unless at least one did and every receipt read was authoritative.
 */
function spent(effects) {
  const economy = effects.get('commitGatheringEconomy');
  // A run Fabricate closed commits no economy: its closing plan keeps what its start spent.
  const closing = plainObjectOrNull(effects.get('releaseGatheringReservation')?.planned);
  const receipt =
    plainObjectOrNull(economy?.receipt) ??
    (closing && { stamina: closing.startStamina, startNode: closing.startNode });
  const refund = plainObjectOrNull(effects.get('refundGatheringStamina')?.receipt) ?? {};
  const stamina = plainObjectOrNull(receipt?.stamina);
  const net = stamina ? netStaminaSpent({ ...stamina, ...refund }) : null;
  // A start's receipt is its own; a terminal one keeps its start's node as `startNode`.
  const atStart = economy?.planned?.phase === 'waitingStart';
  const taken = (atStart ? [receipt?.node] : [receipt?.startNode, receipt?.node])
    .map(plainObjectOrNull)
    .filter(Boolean);
  const restored = count(effects.get('restoreGatheringNode')?.receipt?.restored);
  const nodes = taken.reduce((sum, node) => sum + count(node.consumed), 0) - restored;
  const authoritative = taken.every((node) => node.authoritative !== false);
  return {
    stamina: Number.isFinite(net) ? net : null,
    node: nodes > 0 && authoritative ? nodes : null,
  };
}

/** A recorded tool as an item row, broken or not: the receipt, which is what really happened,
 * else the tools the run recorded using. */
function tools(effects, run, mapItem) {
  const receipt = list(effects.get('applyGatheringTools')?.receipt);
  const recorded = receipt.length > 0 ? receipt : list(run?.usedTools);
  return recorded.map((tool) => ({
    ...mapItem({
      name: tool?.name,
      img: tool?.img,
      componentId: tool?.componentId,
      actorUuid: tool?.itemRef?.actorUuid ?? tool?.actorUuid,
      itemUuid: tool?.itemRef?.itemUuid ?? tool?.itemUuid,
      quantity: tool?.itemRef?.quantity ?? tool?.quantity,
    }),
    broken: tool?.broken === true,
  }));
}

/** Each step's state, from the award report: partial, then granted, then met or skipped. */
function stepState(id, meta) {
  if (id === meta?.partialResultId) return 'partial';
  if (list(meta?.awardedResultIds).includes(id)) return 'reached';
  if ([...list(meta?.metResultIds), ...list(meta?.skippedResultIds)].includes(id)) return 'skipped';
  return 'notReached';
}

/**
 * The steps as the run's award report spent them; an older report without `steps` lists the ids
 * it names, its player order first, each named by its start snapshot's step where one is kept.
 */
function recordedSteps(meta, snapshotTask) {
  if (!meta) return [];
  if (Array.isArray(meta.steps)) return meta.steps;
  const named = [
    ...list(meta.resultOrder),
    ...list(meta.awardedResultIds),
    meta.partialResultId,
    meta.haltedResultId,
    ...list(meta.metResultIds),
    ...list(meta.skippedResultIds),
  ].filter((id) => typeof id === 'string');
  const authored = list(snapshotTask?.resultGroups).flatMap((group) => list(group?.results));
  return [...new Set(named)].map((id) => ({
    id,
    componentId: authored.find((result) => result?.id === id)?.componentId ?? null,
  }));
}

const brokeATool = (toolRows) => toolRows.some((tool) => tool.broken);

// What the Journal names of a fired event; the forced marks reach a GM only.
const EVENT_FIELDS = ['id', 'name', 'img', 'description', 'forced', 'forcedBy'];
const firedEvent = (event) =>
  Object.fromEntries(
    EVENT_FIELDS.filter((key) => event?.[key] !== undefined).map((key) => [key, event[key]])
  );

/** Why the failed check failed, by mode; null where the check itself passed. */
function checkCause(mode, result, meta) {
  if (mode === 'progressive') {
    if (meta) return list(meta.awardedResultIds).length === 0 && !meta.voidedBy ? 'noStep' : null;
    return result?.success === false ? 'check' : null;
  }
  if (mode === 'routed') {
    if (result?.success !== false) return null;
    return stringOrNull(result?.data?.outcomeId) ? 'routedOutcome' : 'routedOutside';
  }
  return result?.success === false ? 'check' : null;
}

/**
 * The failure cause, in order: a trigger, the d100 rule, the check, an event, a tool; `generic`
 * when the record names none. `{ code, ...data }`, never text and never the trigger's name.
 */
function failureCause({ mode, result, meta, events, toolRows }) {
  const failedBy = plainObjectOrNull(result?.failedBy);
  if (failedBy?.rule === 'trigger' || result?.data?.forcedOutcome === 'failure') {
    return { code: 'trigger', face: failedBy?.face ?? null };
  }
  if (failedBy) {
    const code = failedBy.rule === 'natural1' ? 'd100Natural1' : 'd100Below';
    return { code, face: failedBy.face ?? null, below: failedBy.below ?? null };
  }
  const check = checkCause(mode, result, meta);
  if (check) return { code: check, outcome: stringOrNull(result?.outcome) };
  if (meta?.voidedBy === 'event' || eventPolicyFails(events, result?.eventPolicy)) {
    return { code: 'event', events: events.map((event) => event.name).filter(Boolean) };
  }
  return brokeATool(toolRows) ? { code: 'tool' } : { code: 'generic' };
}

/** What voided a Progressive award that the total had reached, or null. */
function voidedBy(status, meta, toolRows) {
  if (meta?.voidedBy === 'event') return 'event';
  const awarded = list(meta?.awardedResultIds).length > 0;
  return status === 'failed' && awarded && brokeATool(toolRows) ? 'tool' : null;
}

/**
 * The facts of one finished or cancelled gathering run.
 *
 * @param {object} run the stored run
 * @param {object} options
 * @param {object|null} options.viewer the reader; anyone but a GM gets events without forced marks
 * @param {(entry: object) => object} options.mapItem an item record as a named row
 * @param {object|null} [options.snapshotTask] the task its start snapshot keeps, never the live
 *   one, read only to name the steps of a report recorded before its steps were
 */
export function gatheringRunFacts(run, { viewer = null, mapItem, snapshotTask = null }) {
  const effects = appliedEffects(run);
  const result = withVisibleForcedMarks(plainObjectOrNull(run?.checkResult) ?? {}, viewer);
  const meta = plainObjectOrNull(result?.resolutionMeta);
  const mode = recordedGatheringMode(run);
  const status = stringOrNull(run?.status);
  const toolRows = tools(effects, run, mapItem);
  // A Progressive record can store `events: null`, which reads as none.
  const events = list(result?.events).map(firedEvent);
  const consumed = run?.economyEvidence?.consumed;
  const resolved = status === 'succeeded' || status === 'failed';
  const voided = mode === 'progressive' && resolved ? voidedBy(status, meta, toolRows) : null;
  return {
    spent: spent(effects),
    usedUp: list(consumed?.items).map((item) => mapItem(item)),
    tools: toolRows,
    events,
    cause: status === 'failed' ? failureCause({ mode, result, meta, events, toolRows }) : null,
    voidedBy: voided,
    steps:
      mode === 'progressive' && resolved && !voided
        ? recordedSteps(meta, snapshotTask).map((step) => ({
            ...mapItem({ componentId: step?.componentId }),
            id: stringOrNull(step?.id),
            state: stepState(step?.id, meta),
          }))
        : [],
    // A Routed record states the target its roll needed and its margin, as crafting's does, and
    // the chat card names the outcome it landed on.
    check: mode === 'routed' && resolved ? executedCheckDisplay(result) : null,
    outcome: mode === 'routed' && resolved ? stringOrNull(result?.outcome) : null,
    // The id of that outcome, so the player's ladder marks the tier the roll reached.
    outcomeId: mode === 'routed' && resolved ? stringOrNull(result?.data?.outcomeId) : null,
    // Whether a Simple check passed, by its record alone: an event can still fail a passed check.
    checkPassed:
      (mode === 'simple' || mode === 'straight') && resolved && typeof result?.success === 'boolean'
        ? result.success
        : null,
  };
}

/**
 * The Journal's material and fact fields of one run: salvage's `consumedIngredients`, and for a
 * gathering run its `gatheringFacts`, null unless the run is finished, the viewer is entitled to
 * its history and may see its task (a GM through the blind-run record), and it did not start
 * blind. `builder` maps each item through its own `_mapResult`.
 */
export function historyFactFields(builder, run, runType, { entitled, withheld, context, viewer }) {
  const systemId = stringOrNull(run?.craftingSystemId);
  const mapItem = (entry, resolve = true) => builder._mapResult(entry, systemId, resolve);
  if (runType === 'salvage') {
    const consumed = entitled ? list(run?.consumedComponents) : [];
    return { consumedIngredients: consumed.map((entry) => mapItem(entry, false)) };
  }
  if (runType !== 'gathering') return { consumedIngredients: [] };
  const sees =
    entitled &&
    !withheld &&
    isTerminalRunStatus(run?.status) &&
    run?.checkResult?.blind !== true &&
    !(context?.blind && !context.secret);
  return {
    consumedIngredients: [],
    gatheringFacts: sees
      ? gatheringRunFacts(run, { viewer, mapItem, snapshotTask: context?.snapshot?.task })
      : null,
  };
}
